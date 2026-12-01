/* Copyright 2021-2025 Joachim Pouderoux, Thomas Cohu & Association BDovore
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

import React, { useEffect, useState } from 'react';
import { LayoutAnimation, ActivityIndicator, Alert, ScrollView, Text, TouchableOpacity, UIManager, View } from 'react-native';

import { CommonStyles } from '../styles/CommonStyles';
import * as APIManager from '../api/APIManager'
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';
import { Icon } from '../components/Icon';
import { getMenuTheme } from '../styles/MenuTheme';
import { GridColors, GridMarkerButton, GridMarkerPill, GridMoreButton, gridPillWidth } from './GridMarkers';


const CustomLayoutSpring = {
  duration: 300,
  create: {
    type: LayoutAnimation.Types.spring,
    property: LayoutAnimation.Properties.scaleXY,
    springDamping: 0.9,
  },
  update: {
    type: LayoutAnimation.Types.spring,
    springDamping: 0.9,
  },
};

const pBits = {
  'own': 1,
  'wish': 2,
  'read': 4,
  'loan': 8,
  'num': 16,
  'gift': 32,
  'dedicace': 64,
  'head': 128,
  'excluded': 256,
};

export function AlbumMarkers({ item, style, reduceMode = true, retractableButtons = true, showExclude, showOwn = true, showExpandButton = true, gridMode = false, availableWidth, onMorePress, refreshCallback = () => { }, expandCallback = (expanded) => { } }) {

  const [album, setAlbum] = useState(item);
  const [initAlbum, setInitAlbum] = useState({});
  const [isDedicace, setIsDedicace] = useState(false);
  const [isExcluded, setIsExcluded] = useState(false);
  const [isGift, setIsGift] = useState(false);
  const [isHeadPrint, setIsHeadPrint] = useState(false);
  const [isLoan, setIsLoan] = useState(false);
  const [isNum, setIsNum] = useState(false);
  const [isOwn, setIsOwn] = useState(false);
  const [isRead, setIsRead] = useState(false);
  const [isWanted, setIsWanted] = useState(false);
  const [processingState, setProcessingState] = useState(0);
  const [showAllMarks, setShowAllMarks] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [touchX, setTouchX] = useState(0);

  const isAlbumInCollection = CollectionManager.isAlbumInCollection(album);

  const setProcessingBit = (flag, value) => {
    if (value) {
      setProcessingState(processingState => processingState | pBits[flag]);
    } else {
      setProcessingState(processingState => processingState & ~pBits[flag]);
    }
  }

  const isProcessing = (flag) => {
    return processingState & pBits[flag];
  }

  const refresh = () => {
    if (!item) { return; }
    //console.debug("REFRESH MARKERS FOR ALBUM: " + item.ID_TOME + " EDITION " + item.ID_EDITION + " SERIE " + item.ID_SERIE);
    let alb = null;
    alb = CollectionManager.getAlbumInWishlist(item);
    if (alb) {
      setShowAllMarks(false);
      setIsOwn(false);
      //console.debug('Album ' + alb.ID_TOME + ' série ' + alb.ID_SERIE + ' edition ' + alb.ID_EDITION + ' found in wishlist with flag: ' + alb.FLG_ACHAT);
    } else {
      alb = CollectionManager.getAlbumInCollection(item);
      if (alb) {
        setShowAllMarks(!reduceMode);
        setIsOwn(true);
        //console.debug('Album ' + alb.ID_TOME + ' série ' + alb.ID_SERIE + ' edition ' + alb.ID_EDITION + ' found in collection');
      }
    }
    if (!alb) {
      alb = item;
      setShowAllMarks(false);
      setIsOwn(false);
      //console.debug('Album ' + alb.ID_TOME + ' série ' + alb.ID_SERIE + ' edition ' + alb.ID_EDITION + ' not found in collection or wishlist');
      CollectionManager.resetAlbumFlags(alb);
    }

    setAlbum(Helpers.toDict(alb));
  }

  useEffect(() => {
    setInitAlbum(item);
    refresh();
  }, [item]);

  useEffect(() => {
    //console.log('album ' + album.ID_TOME + 'refresh');
    setIsDedicace(album.FLG_DEDICACE && album.FLG_DEDICACE == 'O');
    setIsExcluded(CollectionManager.isAlbumExcluded(album));
    setIsGift(album.FLG_CADEAU && album.FLG_CADEAU == 'O');
    setIsHeadPrint(album.FLG_TETE && album.FLG_TETE == 'O');
    setIsLoan(album.FLG_PRET && album.FLG_PRET == 'O');
    setIsNum(album.FLG_NUM && album.FLG_NUM == 'O');
    setIsRead(album.FLG_LU && album.FLG_LU == 'O');
    setIsWanted(album.FLG_ACHAT && album.FLG_ACHAT == 'O');
  }, [album]);

  const onGotIt = async () => {
    if (!Helpers.checkConnection()) { return; }

    if (!isAlbumInCollection) {
      setProcessingBit('own', true);
      // Add album to collection & remove it from the wishlist
      CollectionManager.addAlbumToCollection(album, (result) => {
        if (!result.error) {
          // If album was not collection and has been added
          CollectionManager.setAlbumExcludedFlag(album, false);
          setIsOwn(true);
          setIsWanted(false);
          setShowAllMarks(reduceMode ? false : true);
          refreshCallback();
        }
        setProcessingBit('own', false);
      });
      return;
    }

    const removeCb = () => {
      setProcessingBit('own', true);
      CollectionManager.removeAlbumFromCollection(album, (result) => {
        if (!result.error) {
          CollectionManager.setAlbumExcludedFlag(album, false);
          // Album was in collection and has been removed
          setIsOwn(false);
          setIsWanted(false);
          setShowAllMarks(false);
          refreshCallback();
        }
        setProcessingBit('own', false);
      });
    };

    if (global.confirmDeletion) {
      Alert.alert(
        album.TITRE_TOME,
        "Voulez-vous vraiment retirer cet album de votre collection ?",
        [{
          text: "Oui",
          onPress: () => removeCb()
        }, {
          text: "Annuler",
          onPress: () => { },
          style: "cancel"
        }],
        { cancelable: true });
    }
    else {
      removeCb();
    }
  };

  const onWantIt = async () => {
    if (!Helpers.checkConnection()) { return; }

    // Switch the want it flag
    const wantIt = !(album.FLG_ACHAT == 'O');
    setProcessingBit('wish', true);
    if (wantIt) {
      CollectionManager.addAlbumToWishlist(album, (result) => {
        if (!result.error) {
          CollectionManager.setAlbumExcludedFlag(album, false);
          setIsWanted(wantIt);
          refreshCallback();
        }
        setProcessingBit('wish', false);
      });
    }
    else {
      CollectionManager.removeAlbumFromWishlist(album, (result) => {
        if (!result.error) {
          CollectionManager.setAlbumExcludedFlag(album, false);
          setIsWanted(wantIt);
          refreshCallback();
        }
        setProcessingBit('wish', false);
      });
    }
  };

  const onReadIt = async () => {
    if (!Helpers.checkConnection()) { return; }

    const readIt = !(album.FLG_LU == 'O');
    setProcessingBit('read', true);
    CollectionManager.setAlbumReadFlag(album, readIt, (result) => {
      if (!result.error) {
        setIsRead(readIt);
        refreshCallback();
      }
      setProcessingBit('read', false);
    });
  };

  const onLendIt = async () => {
    if (!Helpers.checkConnection()) { return; }

    const lendIt = !(album.FLG_PRET == 'O');
    setProcessingBit('loan', true);
    CollectionManager.setAlbumLendFlag(album, lendIt, (result) => {
      if (!result.error) {
        setIsLoan(lendIt);
        refreshCallback();
      }
      setProcessingBit('loan', false);
    });
  };

  const onNumEd = async () => {
    if (!Helpers.checkConnection()) { return; }

    const numEd = !(album.FLG_NUM == 'O');
    setProcessingBit('num', true);
    CollectionManager.setAlbumNumEdFlag(album, numEd, (result) => {
      if (!result.error) {
        setIsNum(numEd);
        refreshCallback();
      }
      setProcessingBit('num', false);
    });
  };

  const onGift = async () => {
    if (!Helpers.checkConnection()) { return; }

    const gift = !(album.FLG_CADEAU == 'O');
    setProcessingBit('gift', true);
    CollectionManager.setAlbumGiftFlag(album, gift, (result) => {
      if (!result.error) {
        setIsGift(gift);
        refreshCallback();
      }
      setProcessingBit('gift', false);
    });
  };

  const onDedicace = async () => {
    if (!Helpers.checkConnection()) { return; }

    const dedicace = !(album.FLG_DEDICACE == 'O');
    setProcessingBit('dedicace', true);
    CollectionManager.setAlbumDedicaceFlag(album, dedicace, (result) => {
      if (!result.error) {
        setIsDedicace(dedicace);
        refreshCallback();
      }
      setProcessingBit('dedicace', false);
    });
  };

  const onHeadPrint = async () => {
    if (!Helpers.checkConnection()) { return; }

    const head = !(album.FLG_TETE == 'O');
    setProcessingBit('head', true);
    CollectionManager.setAlbumHeadPrintFlag(album, head, (result) => {
      if (!result.error) {
        setIsHeadPrint(head);
        refreshCallback();
      }
      setProcessingBit('head', false);
    });
  };

  const onExcludeIt = async () => {
    if (!Helpers.checkConnection()) { return; }

    const exclude = !CollectionManager.isAlbumExcluded(album);
    setProcessingBit('excluded', true);
    const callback = (result) => {
      if (!result.error) {
        global.db.write(() => {
          initAlbum.IS_EXCLU = exclude ? 1 : 0;
          album.IS_EXCLU = exclude ? 1 : 0;
        });
        CollectionManager.setAlbumExcludedFlag(album, exclude);
        setIsExcluded(exclude);
        refreshCallback();
        setProcessingBit('excluded', false);
      }
    };
    if (exclude) {
      APIManager.excludeAlbum(album, callback);
    } else {
      APIManager.includeAlbum(album, callback);
    }
  }

  const theme = getMenuTheme();

  const MarkerLoadingIndicator = () => (
    <View style={[CommonStyles.markerStyle]}>
      <View style={[CommonStyles.markerChipStyle, { backgroundColor: theme.chip }]}>
        <ActivityIndicator size="small" color={theme.accent} />
      </View>
      <Text style={CommonStyles.markerTextStyle}>{' '}</Text>
    </View>);

  // Marqueur : pastille arrondie teintée quand l'état est actif, neutre sinon.
  // 'enabledColor' vaut CommonStyles.markWishIconEnabled pour les marqueurs rouges (Je veux, Ignorer).
  const Marker = ({ name, iconEnabled, iconDisabled, iconStyle, text, onPressCb, isCheckedCb = () => { }, enabledColor = CommonStyles.markIconEnabled }) => {
    const checked = isCheckedCb();
    const isRed = enabledColor === CommonStyles.markWishIconEnabled;
    const color = checked ? (isRed ? theme.accent : theme.success) : theme.text;
    return (
      isProcessing(name) ? <MarkerLoadingIndicator /> :
        <TouchableOpacity onPress={onPressCb} title={text} style={CommonStyles.markerStyle}>
          <View style={[CommonStyles.markerChipStyle, {
            backgroundColor: checked ? (isRed ? theme.activeChip : theme.successBg) : theme.chip,
            borderColor: checked ? color : 'transparent',
          }]}>
            <Icon name={checked ? iconEnabled : iconDisabled} size={20} color={color}
              style={checked ? iconStyle : null} />
          </View>
          <Text numberOfLines={1} style={[CommonStyles.markerTextStyle, { color: checked ? color : theme.muted }, checked && { fontWeight: '600' }]}>{text}</Text>
        </TouchableOpacity>);
  }

  const switchExpandMarkers = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (expandCallback) {
      expandCallback(!showMore);
    }
    setShowMore(!showMore);
  }

  if (gridMode) {
    // Icon-only markers displayed over the cover. Secondary markers are available
    // through the "more" button (onMorePress), which opens the full markers panel.
    const isWished = album.FLG_ACHAT == 'O';
    const isExcludedAlbum = CollectionManager.isAlbumExcluded(album);
    const markers = [];
    if (showOwn) {
      markers.push({ name: 'own', label: "J'ai", checked: isAlbumInCollection, onPress: onGotIt,
        icon: isAlbumInCollection ? 'check-bold' : 'check', color: GridColors.own });
    }
    if (!isAlbumInCollection) {
      markers.push({ name: 'wish', label: 'Je veux', checked: isWished, onPress: onWantIt,
        icon: isWished ? 'heart' : 'heart-outline', color: GridColors.wish });
    }
    if (showExclude && !isAlbumInCollection && !CollectionManager.isAlbumInWishlist(album)) {
      markers.push({ name: 'excluded', label: 'Ignorer', checked: isExcludedAlbum, onPress: onExcludeIt,
        icon: 'cancel', color: GridColors.excluded });
    }
    const nbButtons = markers.length + (onMorePress ? 1 : 0);
    const compact = availableWidth > 0 && gridPillWidth(nbButtons) > availableWidth;
    // In compact mode, only show the status of the album as a badge.
    const shownMarkers = compact ? markers.filter(m => m.checked).slice(0, 1) : markers;
    if (shownMarkers.length == 0 && !onMorePress) {
      return null;
    }
    return (
      <GridMarkerPill>
        {shownMarkers.map(m =>
          <GridMarkerButton key={m.name} icon={m.icon} label={m.label}
            color={m.checked ? m.color : GridColors.off}
            processing={!!isProcessing(m.name)}
            onPress={compact ? undefined : m.onPress} />)}
        {onMorePress ? <GridMoreButton onPress={onMorePress} /> : null}
      </GridMarkerPill>);
  }

  return (
    <View style={[{ flexDirection: 'column' }, style]}>
      {(showExpandButton && !reduceMode && isAlbumInCollection) ?
        <TouchableOpacity onLongPress={switchExpandMarkers} onPress={switchExpandMarkers} title='...'
          style={[{ paddingVertical: 8, paddingLeft: 0, width: 25, position: 'absolute', right: retractableButtons ? 0 : 4, zIndex: 3 }]} >
          <Icon name='MaterialIcons/more-vert' size={25}
            color={showMore ? 'lightgrey' : CommonStyles.markIconDisabled.color}
            style={[CommonStyles.markerIconStyle, {
              paddingTop: 3, borderWidth: 0, width: 25
            }]} />
          <Text style={[CommonStyles.markerTextStyle, CommonStyles.markIconDisabled]}>{' '}</Text>
        </TouchableOpacity>
        :
        null}
      <ScrollView horizontal={true} showsHorizontalScrollIndicator={false} style={{ alignSelf: 'center' }} contentContainerStyle={{}} >
        <View style={[{ flexDirection: 'row', justifyContent: 'center' }]}>

          {showOwn && ((isAlbumInCollection || album.FLG_ACHAT) || (!global.retractableButtons || (global.retractableButtons && showMore)) || !reduceMode) ?
            <Marker name='own' iconEnabled='check-bold' iconDisabled='check' text="J'ai" onPressCb={onGotIt}
              isCheckedCb={() => isAlbumInCollection} /> : null}

          {album.FLG_ACHAT == 'O' || (!isAlbumInCollection && (!global.retractableButtons || (global.retractableButtons) || !reduceMode)) ?
            <Marker name='wish' iconEnabled='heart' iconDisabled='heart-outline' text='Je veux' onPressCb={onWantIt}
              isCheckedCb={() => album.FLG_ACHAT == 'O'} enabledColor={CommonStyles.markWishIconEnabled} /> : null}

          {(showExclude && (!global.retractableButtons || !retractableButtons || ((global.retractableButtons && retractableButtons) && (showMore || (!showMore && CollectionManager.isAlbumExcluded(album))))) && !isAlbumInCollection && !CollectionManager.isAlbumInWishlist(album)) ?
            <Marker name='excluded' iconEnabled='cancel' iconDisabled='cancel' iconStyle={{ fontWeight: 'bold' }} text='Ignorer' onPressCb={onExcludeIt}
              isCheckedCb={() => CollectionManager.isAlbumExcluded(album)} enabledColor={CommonStyles.markWishIconEnabled} /> : null}

          {(global.retractableButtons && retractableButtons && showMore) || !reduceMode ?
            <View style={{ flexDirection: 'row' }}>
              {showAllMarks ? <View style={[{ flexDirection: 'row' }]}>
                <Marker name='read' iconEnabled='book' iconDisabled='book-outline' text='Lu' onPressCb={onReadIt}
                  isCheckedCb={() => album.FLG_LU == 'O'} />

                <Marker name='loan' iconEnabled='handshake' iconDisabled='handshake-outline' text='Prêt' onPressCb={onLendIt}
                  isCheckedCb={() => album.FLG_PRET == 'O'} />

                <Marker name='num' iconEnabled='devices' iconDisabled='devices' text='Ed. Num.' onPressCb={onNumEd}
                  isCheckedCb={() => album.FLG_NUM == 'O'} />

              </View> : null}
            </View> : null}
          {(((global.retractableButtons && showMore) || !retractableButtons) && !reduceMode && isAlbumInCollection) ?
            <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
              <Marker name='gift' iconEnabled='gift' iconDisabled='gift-outline' text='Cadeau' onPressCb={onGift}
                isCheckedCb={() => album.FLG_CADEAU == 'O'} />

              <Marker name='dedicace' iconEnabled='Custom/dedicace' iconDisabled='Custom/dedicace' text='Dédicace' onPressCb={onDedicace}
                isCheckedCb={() => album.FLG_DEDICACE == 'O'} />

              <Marker name='head' iconEnabled='FontAwesome/diamond' iconDisabled='FontAwesome/diamond' text='E.O.' onPressCb={onHeadPrint}
                isCheckedCb={() => album.FLG_TETE == 'O'} />
            </View> :
            null}
        </View>
        {(reduceMode && global.retractableButtons && !isAlbumInCollection) ?
          <TouchableOpacity onLongPress={switchExpandMarkers} onPress={switchExpandMarkers} title='...'
            style={[{ paddingVertical: 8, paddingLeft: 0, width: 25 }]} >
            <Icon name='MaterialIcons/more-vert' size={25}
              color={showMore ? 'lightgrey' : CommonStyles.markIconDisabled.color}
              style={[CommonStyles.markerIconStyle, {
                paddingTop: 3, borderWidth: 0, width: 25
              }]} />
            <Text style={[CommonStyles.markerTextStyle, CommonStyles.markIconDisabled]}>{' '}</Text>
          </TouchableOpacity>
          :
          // Réserve la place du bouton "..." des listes ; inutile en mode complet, où les marqueurs sont centrés.
          (reduceMode ? <View style={{ width: 25 }}/> : null)}
        {reduceMode ? <View style={{ width: 2 }}></View> : null}
      </ScrollView>
    </View>);
}
