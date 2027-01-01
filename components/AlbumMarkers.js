/* Copyright 2021-2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
 *
 * Redistribution and use in source and binary forms, with or without modification,
 * are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software without
 *    specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
 * ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import React, {useEffect, useRef, useState} from 'react';
import {Alert, ScrollView, View} from 'react-native';

import {CommonStyles} from '../styles/CommonStyles';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';
import {useProcessingFlags} from '../hooks/useProcessingFlags';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {MarkerButton} from './MarkerButton';
import {StatusButton} from './StatusButton';
import {hideUndoToast, notifyUndone, showUndoToast} from './UndoToast';
import {
  GridColors,
  GridMarkerButton,
  GridMarkerPill,
  GridMoreButton,
  gridPillWidth,
} from './GridMarkers';

export function AlbumMarkers({
  item,
  style,
  reduceMode = true,
  showExclude,
  showOwn = true,
  gridMode = false,
  // Album sheet: 'status' for the buttons "J'ai", "Je veux" and
  // "Ignorer", 'copy' for the markers of the copy owned. All by default
  part,
  availableWidth,
  onMorePress,
  refreshCallback = () => {},
  // Proposes to undo "Ignorer"
  showUndo = showUndoToast,
}) {
  const [album, setAlbum] = useState(item);
  const [initAlbum, setInitAlbum] = useState({});
  const [isProcessing, setProcessingBit] = useProcessingFlags();
  const [showAllMarks, setShowAllMarks] = useState(false);

  const isAlbumInCollection = CollectionManager.isAlbumInCollection(album);

  // Stable, and uses the current props (the effect below runs once per album)
  const refresh = useLatestCallback(() => {
    if (!item) {
      return;
    }
    let alb = null;
    alb = CollectionManager.getAlbumInWishlist(item);
    if (alb) {
      setShowAllMarks(false);
    } else {
      alb = CollectionManager.getAlbumInCollection(item);
      if (alb) {
        setShowAllMarks(!reduceMode);
      }
    }
    if (!alb) {
      alb = item;
      setShowAllMarks(false);
      CollectionManager.resetAlbumFlags(alb);
    }

    setAlbum(Helpers.toDict(alb));
  });

  // Widths of the row of markers and of its place: it only scrolls if it is
  // too long, or it would keep for itself the swipe changing the album
  const rowWidths = useRef({content: 0, place: 0});
  const [isRowTooLong, setIsRowTooLong] = useState(false);
  const onRowMeasured = widths => {
    Object.assign(rowWidths.current, widths);
    const {content, place} = rowWidths.current;
    setIsRowTooLong(place > 0 && content > place + 1);
  };

  useEffect(() => {
    setInitAlbum(item);
    refresh();
  }, [item, refresh]);

  const onGotIt = async () => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    if (!isAlbumInCollection) {
      setProcessingBit('own', true);
      // Add album to collection & remove it from the wishlist
      CollectionManager.addAlbumToCollection(album, result => {
        if (!result.error) {
          // If album was not collection and has been added
          CollectionManager.setAlbumExcludedFlag(album, false);
          setShowAllMarks(reduceMode ? false : true);
          refreshCallback();
        }
        setProcessingBit('own', false);
      });
      return;
    }

    const removeCb = () => {
      setProcessingBit('own', true);
      CollectionManager.removeAlbumFromCollection(album, result => {
        if (!result.error) {
          CollectionManager.setAlbumExcludedFlag(album, false);
          // Album was in collection and has been removed
          setShowAllMarks(false);
          refreshCallback();
        }
        setProcessingBit('own', false);
      });
    };

    if (global.confirmDeletion) {
      Alert.alert(
        album.TITRE_TOME,
        'Voulez-vous vraiment retirer cet album de votre collection ?',
        [
          {
            text: 'Oui',
            onPress: () => removeCb(),
          },
          {
            text: 'Annuler',
            onPress: () => {},
            style: 'cancel',
          },
        ],
        {cancelable: true},
      );
    } else {
      removeCb();
    }
  };

  const onWantIt = async () => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    // Switch the want it flag
    const wantIt = !(album.FLG_ACHAT === 'O');
    setProcessingBit('wish', true);
    if (wantIt) {
      CollectionManager.addAlbumToWishlist(album, result => {
        if (!result.error) {
          CollectionManager.setAlbumExcludedFlag(album, false);
          refreshCallback();
        }
        setProcessingBit('wish', false);
      });
    } else {
      CollectionManager.removeAlbumFromWishlist(album, result => {
        if (!result.error) {
          CollectionManager.setAlbumExcludedFlag(album, false);
          refreshCallback();
        }
        setProcessingBit('wish', false);
      });
    }
  };

  // Switch a flag of the album in the collection (marker named 'name', shown
  // as 'label'); the user is told when it could not be saved
  const toggleFlag = (name, field, setter, label) => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    setProcessingBit(name, true);
    setter.call(CollectionManager, album, album[field] !== 'O', result => {
      if (result.error) {
        Helpers.showToast(
          true,
          `« ${label} » n'a pas pu être enregistré`,
          result.error,
          2500,
        );
      } else {
        refreshCallback();
      }
      setProcessingBit(name, false);
    });
  };

  const onReadIt = () =>
    toggleFlag('read', 'FLG_LU', CollectionManager.setAlbumReadFlag, 'Lu');
  const onLendIt = () =>
    toggleFlag('loan', 'FLG_PRET', CollectionManager.setAlbumLendFlag, 'Prêt');
  const onNumEd = () =>
    toggleFlag(
      'num',
      'FLG_NUM',
      CollectionManager.setAlbumNumEdFlag,
      'Ed. Num.',
    );
  const onGift = () =>
    toggleFlag(
      'gift',
      'FLG_CADEAU',
      CollectionManager.setAlbumGiftFlag,
      'Cadeau',
    );
  const onDedicace = () =>
    toggleFlag(
      'dedicace',
      'FLG_DEDICACE',
      CollectionManager.setAlbumDedicaceFlag,
      'Dédicace',
    );
  const onHeadPrint = () =>
    toggleFlag(
      'head',
      'FLG_TETE',
      CollectionManager.setAlbumHeadPrintFlag,
      'E.O.',
    );

  const setExcluded = (exclude, onDone) => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    setProcessingBit('excluded', true);
    const callback = result => {
      // The button stops spinning whatever the result
      setProcessingBit('excluded', false);
      if (result.error) {
        Helpers.showToast(
          true,
          "Impossible de modifier l'album.",
          result.error,
        );
        return;
      }
      global.db.write(() => {
        initAlbum.IS_EXCLU = exclude ? 1 : 0;
        album.IS_EXCLU = exclude ? 1 : 0;
      });
      CollectionManager.setAlbumExcludedFlag(album, exclude);
      refreshCallback();
      onDone();
    };
    if (exclude) {
      APIManager.excludeAlbum(album, callback);
    } else {
      APIManager.includeAlbum(album, callback);
    }
  };

  // The list of the missing albums may have been received without this one: it is
  // fetched again the next time it is shown
  const onIncluded = () => {
    global.collectionManquantsUpdated = false;
    hideUndoToast();
  };

  // The server cannot bring back a single album of an ignored serie
  const includeSerie = () => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }
    setProcessingBit('excluded', true);
    const serie = {ID_SERIE: album.ID_SERIE};
    APIManager.includeSerie(serie, result => {
      setProcessingBit('excluded', false);
      if (result.error) {
        Helpers.showToast(
          true,
          'Impossible de modifier la série.',
          result.error,
        );
        return;
      }
      CollectionManager.setSerieExcludeFlag(serie, false);
      refreshCallback();
      onIncluded();
      notifyUndone();
    });
  };

  const onExcludeIt = async () => {
    if (CollectionManager.isExcludedBySerie(album)) {
      Alert.alert(
        album.NOM_SERIE ?? album.TITRE_TOME,
        'Toute la série est ignorée. Ne plus ignorer la série ?',
        [
          {text: 'Ne plus ignorer', onPress: includeSerie},
          {text: 'Annuler', onPress: () => {}, style: 'cancel'},
        ],
        {cancelable: true},
      );
      return;
    }
    if (CollectionManager.isAlbumExcluded(album)) {
      setExcluded(false, onIncluded);
      return;
    }
    setExcluded(true, () =>
      showUndo({
        icon: 'cancel',
        title: 'Album ignoré',
        subtitle: album.TITRE_TOME,
        onUndo: () => {
          // Unless its marker was changed meanwhile
          if (CollectionManager.isAlbumExcluded(album)) {
            setExcluded(false, notifyUndone);
          }
        },
      }),
    );
  };

  // 'enabledColor' vaut CommonStyles.markWishIconEnabled pour les marqueurs rouges (Je veux, Ignorer).
  const renderMarker = ({
    name,
    iconEnabled,
    iconDisabled,
    iconStyle,
    text,
    onPressCb,
    isCheckedCb = () => {},
    enabledColor = CommonStyles.markIconEnabled,
    primary,
  }) => {
    const Button = part === 'status' ? StatusButton : MarkerButton;
    return (
      <Button
        key={name}
        primary={primary}
        icon={iconDisabled}
        checkedIcon={iconEnabled}
        text={text}
        checked={!!isCheckedCb()}
        tone={
          enabledColor === CommonStyles.markWishIconEnabled
            ? 'accent'
            : 'success'
        }
        processing={isProcessing(name)}
        onPress={onPressCb}
        iconStyle={iconStyle}
      />
    );
  };

  if (gridMode) {
    // Icon-only markers displayed over the cover. Secondary markers are available
    // through the "more" button (onMorePress), which opens the full markers panel.
    const isWished = album.FLG_ACHAT === 'O';
    const isExcludedAlbum = CollectionManager.isAlbumExcluded(album);
    const markers = [];
    if (showOwn) {
      markers.push({
        name: 'own',
        label: "J'ai",
        checked: isAlbumInCollection,
        onPress: onGotIt,
        icon: isAlbumInCollection ? 'check-bold' : 'check',
        color: GridColors.own,
      });
    }
    if (!isAlbumInCollection) {
      markers.push({
        name: 'wish',
        label: 'Je veux',
        checked: isWished,
        onPress: onWantIt,
        icon: isWished ? 'heart' : 'heart-outline',
        color: GridColors.wish,
      });
    }
    if (
      showExclude &&
      !isAlbumInCollection &&
      !CollectionManager.isAlbumInWishlist(album)
    ) {
      markers.push({
        name: 'excluded',
        label: 'Ignorer',
        checked: isExcludedAlbum,
        onPress: onExcludeIt,
        icon: 'cancel',
        color: GridColors.excluded,
      });
    }
    const nbButtons = markers.length + (onMorePress ? 1 : 0);
    const compact =
      availableWidth > 0 && gridPillWidth(nbButtons) > availableWidth;
    // In compact mode, only show the status of the album as a badge.
    const shownMarkers = compact
      ? markers.filter(m => m.checked).slice(0, 1)
      : markers;
    if (shownMarkers.length === 0 && !onMorePress) {
      return null;
    }
    return (
      <GridMarkerPill>
        {shownMarkers.map(m => (
          <GridMarkerButton
            key={m.name}
            icon={m.icon}
            label={m.label}
            color={m.checked ? m.color : GridColors.off}
            checked={m.checked}
            processing={isProcessing(m.name)}
            onPress={compact ? undefined : m.onPress}
          />
        ))}
        {onMorePress ? <GridMoreButton onPress={onMorePress} /> : null}
      </GridMarkerPill>
    );
  }

  const statusMarkers = (
    <>
      {showOwn
        ? renderMarker({
            name: 'own',
            iconEnabled: 'check-bold',
            iconDisabled: part === 'status' ? 'plus' : 'check',
            primary: true,
            text: "J'ai",
            onPressCb: onGotIt,
            isCheckedCb: () => isAlbumInCollection,
          })
        : null}

      {album.FLG_ACHAT === 'O' || !isAlbumInCollection
        ? renderMarker({
            name: 'wish',
            iconEnabled: 'heart',
            iconDisabled: 'heart-outline',
            text: 'Je veux',
            onPressCb: onWantIt,
            isCheckedCb: () => album.FLG_ACHAT === 'O',
            enabledColor: CommonStyles.markWishIconEnabled,
          })
        : null}

      {showExclude &&
      !isAlbumInCollection &&
      !CollectionManager.isAlbumInWishlist(album)
        ? renderMarker({
            name: 'excluded',
            iconEnabled: 'cancel',
            iconDisabled: 'cancel',
            iconStyle: {fontWeight: 'bold'},
            text: 'Ignorer',
            onPressCb: onExcludeIt,
            isCheckedCb: () => CollectionManager.isAlbumExcluded(album),
            enabledColor: CommonStyles.markWishIconEnabled,
          })
        : null}
    </>
  );

  if (part === 'status') {
    return (
      <View style={[{flexDirection: 'row', gap: 8}, style]}>
        {statusMarkers}
      </View>
    );
  }

  return (
    <View style={[{flexDirection: 'column'}, style]}>
      <ScrollView
        horizontal={true}
        testID="markers-row"
        scrollEnabled={isRowTooLong}
        onContentSizeChange={content => onRowMeasured({content})}
        onLayout={event =>
          onRowMeasured({place: event.nativeEvent.layout.width})
        }
        showsHorizontalScrollIndicator={false}
        style={{alignSelf: 'center'}}
        contentContainerStyle={{}}>
        <View style={[{flexDirection: 'row', justifyContent: 'center'}]}>
          {part !== 'copy' ? statusMarkers : null}

          {!reduceMode ? (
            <View style={{flexDirection: 'row'}}>
              {showAllMarks ? (
                <View style={[{flexDirection: 'row'}]}>
                  {renderMarker({
                    name: 'read',
                    iconEnabled: 'book',
                    iconDisabled: 'book-outline',
                    text: 'Lu',
                    onPressCb: onReadIt,
                    isCheckedCb: () => album.FLG_LU === 'O',
                  })}

                  {renderMarker({
                    name: 'loan',
                    iconEnabled: 'handshake',
                    iconDisabled: 'handshake-outline',
                    text: 'Prêt',
                    onPressCb: onLendIt,
                    isCheckedCb: () => album.FLG_PRET === 'O',
                  })}

                  {renderMarker({
                    name: 'num',
                    iconEnabled: 'devices',
                    iconDisabled: 'devices',
                    text: 'Ed. Num.',
                    onPressCb: onNumEd,
                    isCheckedCb: () => album.FLG_NUM === 'O',
                  })}
                </View>
              ) : null}
            </View>
          ) : null}
          {!reduceMode && isAlbumInCollection ? (
            <View style={{flexDirection: 'row', justifyContent: 'center'}}>
              {renderMarker({
                name: 'gift',
                iconEnabled: 'gift',
                iconDisabled: 'gift-outline',
                text: 'Cadeau',
                onPressCb: onGift,
                isCheckedCb: () => album.FLG_CADEAU === 'O',
              })}

              {renderMarker({
                name: 'dedicace',
                iconEnabled: 'Custom/dedicace',
                iconDisabled: 'Custom/dedicace',
                text: 'Dédicace',
                onPressCb: onDedicace,
                isCheckedCb: () => album.FLG_DEDICACE === 'O',
              })}

              {renderMarker({
                name: 'head',
                iconEnabled: 'diamond-stone',
                iconDisabled: 'diamond-stone',
                text: 'E.O.',
                onPressCb: onHeadPrint,
                isCheckedCb: () => album.FLG_TETE === 'O',
              })}
            </View>
          ) : null}
        </View>
        {reduceMode ? <View style={{width: 2}} /> : null}
      </ScrollView>
    </View>
  );
}
