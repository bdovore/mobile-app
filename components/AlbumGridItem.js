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

import React, {useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {AlbumMarkers} from './AlbumMarkers';
import {CoverImage} from './CoverImage';
import {Icon} from './Icon';
import {MenuCard, MenuSectionTitle, MenuSheet} from './MenuSheet';
import {getMenuTheme} from '../styles/MenuTheme';
import {
  CoverGridBadge,
  CoverGridItem,
  CoverGridDetail,
  getCoverWidth,
} from './CoverGridItem';
import {GridColors} from './GridMarkers';
import {
  getAlbumEditionDate,
  getAlbumNote,
  getAlbumStatusFlags,
} from './AlbumInfo';
import {openAlbum} from './BrowsedLists';
import {AppToast, showUndoToast} from './UndoToast';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';

// Time for the panel, and its own messages, to be removed from the screen
const PanelRemovalDelay = 100;

export function AlbumGridItem({
  navigation,
  item,
  width,
  showEditionDate = false,
  showExclude = false,
  showOwn = true,
  showMarkers = true,
  dontShowSerieScreen,
  // Function giving the albums to go through from the album sheet
  getSiblings,
  sortInfo = null,
  refreshCallback,
}) {
  const theme = getMenuTheme();
  const [sheetMounted, setSheetMounted] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  // Bumped to resync the cover markers with changes made in the panel.
  const [markersVersion, setMarkersVersion] = useState(0);
  const sheetChanged = useRef(false);
  const sheetOpen = useRef(false);
  const undoFromSheet = useRef(null);

  // Les albums à paraître ont leur date en rouge, comme en mode liste
  const {date: editionDate, upcoming: isUpcoming} = getAlbumEditionDate(item);

  // La note de l'utilisateur prime et apparaît en rouge
  const {note, isUserNote} = getAlbumNote(item);
  const ratingBadge =
    note > 0 ? (
      <CoverGridBadge
        icon="star"
        iconColor={isUserNote ? GridColors.wish : '#ffb020'}
        color="white"
        text={(note / 2).toFixed(1)}
      />
    ) : null;
  // États de l'album dans la collection, à la place des marqueurs (max 3 icônes)
  const statusFlags = showMarkers ? [] : getAlbumStatusFlags(item);
  const statusBadge =
    statusFlags.length > 0 ? (
      <CoverGridBadge>
        {statusFlags.slice(0, 3).map(flag => (
          <Icon
            key={flag.field}
            name={flag.icon}
            size={12}
            color={GridColors.own}
            style={styles.statusIcon}
          />
        ))}
        {statusFlags.length > 3 ? (
          <Text style={styles.statusMore}>+{statusFlags.length - 3}</Text>
        ) : null}
      </CoverGridBadge>
    ) : null;

  const onPress = () =>
    openAlbum(navigation, item, dontShowSerieScreen, getSiblings);

  const openSheet = () => {
    sheetOpen.current = true;
    setSheetMounted(true);
    setSheetVisible(true);
  };

  const onSheetChange = () => {
    setMarkersVersion(v => v + 1);
    if (!sheetOpen.current) {
      // Change undone once the panel is closed
      refreshCallback?.();
      return;
    }
    sheetChanged.current = true;
  };

  // The screen refresh is postponed until the panel is closed, as it may
  // remove this item from the list (e.g. filtered collection).
  // An album ignored in the panel can be brought back with its button, which the
  // message would cover: it is shown once the panel is closed. This item may
  // then be removed from the list.
  const onSheetHidden = () => {
    sheetOpen.current = false;
    const undo = undoFromSheet.current;
    undoFromSheet.current = null;
    if (undo && CollectionManager.isAlbumExcluded(item)) {
      setTimeout(() => showUndoToast(undo), PanelRemovalDelay);
    }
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
        badge={ratingBadge}
        badgeRight={statusBadge}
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
          {item.NUM_TOME > 0 ? (
            <Text style={[styles.tome, {color: theme.text}]}>
              T{item.NUM_TOME}
              {item.NOM_SERIE ? ' · ' : ''}
            </Text>
          ) : null}
          {item.NOM_SERIE}
        </CoverGridDetail>
        {showEditionDate ? (
          <CoverGridDetail
            style={
              isUpcoming ? {color: theme.accent, fontWeight: '600'} : null
            }>
            {editionDate ? (
              <>
                <Icon
                  name={isUpcoming ? 'calendar-clock' : 'calendar-check'}
                  size={14}
                  color={isUpcoming ? theme.accent : theme.muted}
                />{' '}
                {Helpers.convertDate(editionDate)}
              </>
            ) : (
              ' '
            )}
          </CoverGridDetail>
        ) : sortInfo ? (
          // Value of the sort criterion (see getAlbumSortInfo): the line is
          // always there, so that all the cards have the same height
          <CoverGridDetail style={{color: theme.accent, fontWeight: '600'}}>
            <Icon name={sortInfo.icon} size={14} color={theme.accent} />{' '}
            {sortInfo.label || '–'}
          </CoverGridDetail>
        ) : null}
      </CoverGridItem>
      {sheetMounted ? (
        <MenuSheet
          isVisible={sheetVisible}
          visibleSetter={setSheetVisible}
          title={item.TITRE_TOME}
          subtitle={
            item.NOM_SERIE +
            (item.NUM_TOME > 0 ? ` · Tome ${item.NUM_TOME}` : '')
          }
          modalProps={{onModalHide: onSheetHidden}}>
          <MenuCard style={styles.sheetCard}>
            <View style={styles.sheetHeader}>
              <CoverImage item={item} category={1} style={styles.sheetCover} />
              <View style={styles.sheetInfo}>
                {editionDate ? (
                  <View style={styles.sheetDate}>
                    <Icon
                      name={
                        isUpcoming ? 'calendar-clock' : 'calendar-blank-outline'
                      }
                      size={16}
                      color={isUpcoming ? theme.accent : theme.muted}
                    />
                    <Text
                      style={[
                        styles.sheetDateText,
                        isUpcoming
                          ? {color: theme.accent, fontWeight: '600'}
                          : {color: theme.muted},
                      ]}>
                      {isUpcoming ? 'Parution le ' : ''}
                      {Helpers.convertDate(editionDate)}
                    </Text>
                  </View>
                ) : null}
                <Pressable
                  onPress={onOpenAlbum}
                  style={({pressed}) => [
                    styles.sheetButton,
                    {backgroundColor: theme.activeBg},
                    pressed && {opacity: 0.7},
                  ]}>
                  <Text style={[styles.sheetButtonText, {color: theme.accent}]}>
                    Voir la fiche
                  </Text>
                  <Icon name="chevron-right" size={18} color={theme.accent} />
                </Pressable>
              </View>
            </View>
          </MenuCard>
          <MenuSectionTitle title="Ma collection" />
          <MenuCard style={styles.sheetMarkersCard}>
            <AlbumMarkers
              item={item}
              reduceMode={false}
              showOwn={showOwn}
              showExclude={
                showExclude ||
                CollectionManager.getNbOfUserAlbumsInSerie(item.ID_SERIE) > 0
              }
              refreshCallback={onSheetChange}
              showUndo={undo => {
                undoFromSheet.current = undo;
              }}
            />
          </MenuCard>
          {/* The messages of the app are hidden by the panel */}
          <AppToast />
        </MenuSheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  tome: {fontWeight: '700'},
  statusIcon: {marginHorizontal: 1},
  statusMore: {color: 'white', fontSize: 10, fontWeight: '700', marginLeft: 2},
  sheetCard: {marginTop: 12, padding: 12},
  sheetHeader: {flexDirection: 'row', alignItems: 'center'},
  sheetCover: {borderRadius: 6},
  sheetInfo: {flex: 1, marginLeft: 14, justifyContent: 'center'},
  sheetDate: {flexDirection: 'row', alignItems: 'center'},
  sheetDateText: {fontSize: 14, marginLeft: 6},
  sheetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 12,
  },
  sheetButtonText: {fontSize: 14, fontWeight: '600', marginRight: 2},
  sheetMarkersCard: {paddingVertical: 10},
});
