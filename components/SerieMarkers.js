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

import React, {useState} from 'react';
import {Alert, View} from 'react-native';

import {GridColors, GridMarkerButton, GridMarkerPill} from './GridMarkers';
import {MarkerButton} from './MarkerButton';
import {hideUndoToast, notifyUndone, showUndoToast} from './UndoToast';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';
import {useProcessingFlags} from '../hooks/useProcessingFlags';

export function SerieMarkers({
  item,
  serieAlbums,
  style,
  showExclude,
  gridMode = false,
  refreshCallback = () => {},
}) {
  const [isProcessing, setProcessingBit] = useProcessingFlags();
  const [serie] = useState(item);

  const addEverything = () => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    setProcessingBit('addingall', true);
    CollectionManager.addSerieToCollection(serie, serieAlbums, () => {
      refreshCallback();
      setProcessingBit('addingall', false);
    });
  };

  const addAlbums = () => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    setProcessingBit('addingall', true);
    CollectionManager.addSerieAlbumsToCollection(serie, serieAlbums, () => {
      refreshCallback();
      setProcessingBit('addingall', false);
    });
  };

  const onHaveAll = () => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    Alert.alert(
      serie.NOM_SERIE,
      'Que souhaitez-vous ajouter à votre collection ?',
      [
        {
          text: 'Tout',
          onPress: () => addEverything(),
        },
        {
          text: 'Que les albums',
          onPress: () => addAlbums(),
        },
        {
          text: 'Annuler',
          onPress: () => {},
          style: 'cancel',
        },
      ],
      {cancelable: true},
    );
  };

  const wishEverything = () => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    setProcessingBit('wishingall', true);
    CollectionManager.addSerieToWishlist(serie, () => {
      setProcessingBit('wishingall', false);
      refreshCallback();
    });
  };

  const onWantAll = () => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    const nb = albumsToWish.length;
    Alert.alert(
      serie.NOM_SERIE,
      (nb === 1
        ? "Ajouter l'album manquant"
        : 'Ajouter les ' + nb + ' albums manquants') +
        ' à votre wishlist ?\n(hors intégrales, coffrets et éditions spéciales)',
      [
        {
          text: 'Ajouter',
          onPress: () => wishEverything(),
        },
        {
          text: 'Annuler',
          onPress: () => {},
          style: 'cancel',
        },
      ],
      {cancelable: true},
    );
  };

  const setExcluded = (exclude, onDone) => {
    if (!Helpers.checkConnectionToEdit()) {
      return;
    }

    setProcessingBit('excluding', true);
    const callback = result => {
      // The button stops spinning whatever the result, and the serie is only
      // marked as excluded once the server has accepted it
      setProcessingBit('excluding', false);
      if (result.error) {
        Helpers.showToast(
          true,
          'Impossible de modifier la série.',
          result.error,
        );
        return;
      }
      CollectionManager.setSerieExcludeFlag(serie, exclude);
      refreshCallback();
      onDone();
    };
    if (exclude) {
      APIManager.excludeSerie(serie, callback);
    } else {
      APIManager.includeSerie(serie, callback);
    }
  };

  // The list of the missing albums may have been received without this serie: it is
  // fetched again the next time it is shown
  const onIncluded = () => {
    global.collectionManquantsUpdated = false;
    hideUndoToast();
  };

  const onExcludeIt = async () => {
    if (CollectionManager.isSerieExcluded(serie)) {
      setExcluded(false, onIncluded);
      return;
    }
    setExcluded(true, () =>
      showUndoToast({
        icon: 'cancel',
        title: 'Série ignorée',
        subtitle: serie.NOM_SERIE,
        onUndo: () => {
          // Unless its marker was changed meanwhile, or the serie was removed
          // from the local database
          if (
            Helpers.isValid(serie) &&
            CollectionManager.isSerieExcluded(serie)
          ) {
            setExcluded(false, notifyUndone);
          }
        },
      }),
    );
  };

  const nbOfUserAlbums = CollectionManager.getNbOfUserAlbumsInSerie(
    serie.ID_SERIE,
  );
  const isSerieComplete = CollectionManager.isSerieComplete(serie.ID_SERIE);
  const isSerieExcluded = CollectionManager.isSerieExcluded(serie);
  const albumsToWish = CollectionManager.getSerieAlbumsToWish(serieAlbums);

  if (gridMode) {
    // Icon-only marker displayed over the cover
    if (!(nbOfUserAlbums > 0 && showExclude)) {
      return null;
    }
    return (
      <GridMarkerPill>
        <GridMarkerButton
          icon="cancel"
          label="Ignorer"
          color={isSerieExcluded ? GridColors.excluded : GridColors.off}
          checked={isSerieExcluded}
          processing={isProcessing('excluding')}
          onPress={onExcludeIt}
        />
      </GridMarkerPill>
    );
  }

  return (
    <View style={[{flexDirection: 'row'}, style, {marginRight: 3}]}>
      {nbOfUserAlbums === 0 && serieAlbums && serieAlbums.length > 0 ? (
        <MarkerButton
          icon="check"
          checkedIcon="check-bold"
          text={"J'ai tout !"}
          checked={isSerieComplete}
          processing={isProcessing('addingall')}
          onPress={onHaveAll}
        />
      ) : null}

      {albumsToWish.length > 0 || isProcessing('wishingall') ? (
        <MarkerButton
          icon="heart-outline"
          checkedIcon="heart"
          text="Je veux tout !"
          tone="accent"
          processing={isProcessing('wishingall')}
          onPress={onWantAll}
        />
      ) : null}

      {nbOfUserAlbums > 0 && showExclude ? (
        <MarkerButton
          icon="cancel"
          text="Ignorer"
          tone="accent"
          iconStyle={{fontWeight: 'bold'}}
          checked={isSerieExcluded}
          processing={isProcessing('excluding')}
          onPress={onExcludeIt}
        />
      ) : null}
    </View>
  );
}
