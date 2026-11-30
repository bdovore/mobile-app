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

import React, {useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {AlbumMarkers} from './AlbumMarkers';
import {BottomSheet} from './BottomSheet';
import {CoverImage} from './CoverImage';
import {Icon} from './Icon';
import {CommonStyles} from '../styles/CommonStyles';
import {CoverGridItem, CoverGridDetail, getCoverWidth} from './CoverGridItem';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';

export function AlbumGridItem({
  navigation,
  item,
  width,
  showEditionDate = false,
  showExclude = false,
  showOwn = true,
  showMarkers = true,
  dontShowSerieScreen,
  refreshCallback,
}) {
  const [sheetMounted, setSheetMounted] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  // Bumped to resync the cover markers with changes made in the panel.
  const [markersVersion, setMarkersVersion] = useState(0);
  const sheetChanged = useRef(false);

  const editionDate = item.DATE_PARUTION_EDITION ?? item.DTE_PARUTION;

  const onPress = () =>
    navigation.push('Album', {item: Helpers.toDict(item), dontShowSerieScreen});

  const openSheet = () => {
    setSheetMounted(true);
    setSheetVisible(true);
  };

  const onSheetChange = () => {
    sheetChanged.current = true;
    setMarkersVersion(v => v + 1);
  };

  // The screen refresh is postponed until the panel is closed, as it may
  // remove this item from the list (e.g. filtered collection).
  const onSheetHidden = () => {
    setSheetMounted(false);
    if (sheetChanged.current) {
      sheetChanged.current = false;
      refreshCallback?.();
    }
  };

  const onOpenAlbum = () => {
    setSheetVisible(false);
    onPress();
  };

  return (
    <>
      <CoverGridItem
        item={item}
        width={width}
        category={1}
        title={item.TITRE_TOME}
        onPress={onPress}
        onLongPress={openSheet}
        actions={
          <AlbumMarkers
            key={markersVersion}
            item={item}
            gridMode={true}
            availableWidth={getCoverWidth(width) - 8}
            showOwn={showMarkers && showOwn}
            showExclude={showMarkers && showExclude}
            onMorePress={openSheet}
            refreshCallback={refreshCallback}
          />
        }>
        <CoverGridDetail>
          {item.NOM_SERIE}
          {item.NUM_TOME > 0 ? ` · Tome ${item.NUM_TOME}` : ''}
        </CoverGridDetail>
        {showEditionDate ? (
          <CoverGridDetail>
            {editionDate ? (
              <>
                <Icon
                  name={
                    editionDate > Helpers.getNowDateString().substring(0, 10)
                      ? 'calendar-clock'
                      : 'calendar-check'
                  }
                  size={14}
                  style={CommonStyles.itemText}
                />{' '}
                {Helpers.convertDate(editionDate)}
              </>
            ) : (
              ' '
            )}
          </CoverGridDetail>
        ) : null}
      </CoverGridItem>
      {sheetMounted ? (
        <BottomSheet
          isVisible={sheetVisible}
          visibleSetter={setSheetVisible}
          containerStyle={CommonStyles.bottomSheetContainerStyle}
          modalProps={{onModalHide: onSheetHidden}}>
          <View style={[CommonStyles.modalViewStyle, styles.sheet]}>
            {Helpers.renderAnchor()}
            <View style={styles.sheetHeader}>
              <CoverImage item={item} category={1} />
              <View style={styles.sheetInfo}>
                <Text
                  style={[CommonStyles.largerText, CommonStyles.itemTitleText]}
                  numberOfLines={2}>
                  {item.TITRE_TOME}
                </Text>
                <Text style={CommonStyles.itemText} numberOfLines={1}>
                  {item.NOM_SERIE}
                  {item.NUM_TOME > 0 ? ` · Tome ${item.NUM_TOME}` : ''}
                </Text>
                {editionDate ? (
                  <Text style={CommonStyles.itemText}>
                    {Helpers.convertDate(editionDate)}
                  </Text>
                ) : null}
                <Text
                  style={[CommonStyles.linkText, styles.link]}
                  onPress={onOpenAlbum}>
                  Voir la fiche de l'album
                </Text>
              </View>
            </View>
            <AlbumMarkers
              item={item}
              style={styles.sheetMarkers}
              reduceMode={false}
              retractableButtons={false}
              showExpandButton={false}
              showOwn={showOwn}
              showExclude={
                showExclude ||
                CollectionManager.getNbOfUserAlbumsInSerie(item.ID_SERIE) > 0
              }
              refreshCallback={onSheetChange}
            />
          </View>
        </BottomSheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  sheet: {flex: 0, paddingTop: 10, paddingBottom: 30, marginBottom: -10},
  sheetHeader: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    paddingHorizontal: 10,
    marginTop: 10,
  },
  sheetInfo: {flex: 1, marginLeft: 5},
  link: {marginTop: 10},
  sheetMarkers: {alignSelf: 'stretch', marginTop: 10},
});
