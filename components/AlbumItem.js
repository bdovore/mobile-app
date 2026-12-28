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

import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';

import {AlbumMarkers} from './AlbumMarkers';
import {
  CommonStyles,
  AlbumImageHeight,
  AlbumImageWidth,
} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';
import {CoverImage} from './CoverImage';
import {Icon} from './Icon';
import {
  getAlbumEditionDate,
  getAlbumNote,
  getAlbumStatusFlags,
} from './AlbumInfo';
import {openAlbum} from './BrowsedLists';
import * as Helpers from '../api/Helpers';

export function AlbumItem({
  navigation,
  item,
  index,
  collectionMode,
  dontShowSerieScreen,
  // Function giving the albums to go through from the album sheet
  getSiblings,
  showEditionDate = false,
  showExclude,
  showOwn = true,
  sortInfo = null,
  refreshCallback,
}) {
  const onPressAlbum = () =>
    openAlbum(navigation, item, dontShowSerieScreen, getSiblings);

  const theme = getMenuTheme();
  const {note, isUserNote} = getAlbumNote(item);

  const {date: albumDate, upcoming} = getAlbumEditionDate(item);
  const showDate = !!albumDate && (upcoming || showEditionDate);

  // Value of the sort criterion (see getAlbumSortInfo), unless the publication
  // date is already displayed
  const renderSortInfo = () =>
    sortInfo?.label && !(sortInfo.isPublicationDate && showDate) ? (
      <View
        style={[styles.pill, {backgroundColor: theme.activeBg}]}
        accessible
        accessibilityLabel={sortInfo.label}>
        <Icon name={sortInfo.icon} size={14} color={theme.accent} />
        <Text style={[styles.pillText, {color: theme.accent}]}>
          {sortInfo.label}
        </Text>
      </View>
    ) : null;

  const renderDate = () => {
    if (!showDate) {
      return null;
    }
    return (
      <View
        style={[
          styles.pill,
          {backgroundColor: upcoming ? theme.activeBg : theme.chip},
        ]}>
        <Icon
          name={upcoming ? 'calendar-clock' : 'calendar-check'}
          size={14}
          color={upcoming ? theme.accent : theme.muted}
        />
        <Text
          style={[
            styles.pillText,
            {color: upcoming ? theme.accent : theme.text},
          ]}>
          {upcoming ? 'Parution le ' : ''}
          {Helpers.convertDate(albumDate)}
        </Text>
      </View>
    );
  };

  // États de l'album dans la collection (affichés à la place des marqueurs)
  const statusFlags = collectionMode ? getAlbumStatusFlags(item) : [];
  const serieName =
    dontShowSerieScreen || !item.NOM_SERIE ? null : item.NOM_SERIE;

  return (
    <TouchableOpacity
      key={index}
      onPress={onPressAlbum}
      style={{flexDirection: 'row'}}>
      <View style={{width: AlbumImageWidth, alignItems: 'center'}}>
        <CoverImage item={item} category={1} />
      </View>
      <View style={[styles.content, {height: AlbumImageHeight - 16}]}>
        <Text
          style={[styles.title, {color: theme.text}]}
          numberOfLines={2}
          textBreakStrategy="balanced">
          {item.TITRE_TOME}
        </Text>
        {serieName ? (
          <Text style={[styles.serie, {color: theme.muted}]} numberOfLines={1}>
            {serieName}
          </Text>
        ) : null}

        <View style={[styles.tags, !collectionMode && styles.tagsWithMarkers]}>
          {item.NUM_TOME > 0 ? (
            <Text
              style={[
                styles.tag,
                {backgroundColor: theme.chip, color: theme.text},
              ]}>
              Tome {item.NUM_TOME}
            </Text>
          ) : null}
          {note > 0 ? (
            <View
              style={[
                styles.pill,
                {backgroundColor: isUserNote ? theme.activeBg : theme.chip},
              ]}>
              <Icon
                name="star"
                size={14}
                color={
                  isUserNote ? theme.accent : CommonStyles.ratingStarColor.color
                }
              />
              <Text
                style={[
                  styles.pillText,
                  {color: isUserNote ? theme.accent : theme.text},
                ]}>
                {(note / 2).toFixed(1)}
              </Text>
            </View>
          ) : null}
          {statusFlags.map(flag => (
            <View
              key={flag.field}
              style={[styles.statusChip, {backgroundColor: theme.successBg}]}
              accessible
              accessibilityLabel={flag.label}>
              <Icon name={flag.icon} size={14} color={theme.success} />
            </View>
          ))}
        </View>

        <View style={styles.spacer} />
        <View style={styles.bottomPills}>
          {renderSortInfo()}
          {renderDate()}
        </View>
      </View>
      {collectionMode ? null : (
        <AlbumMarkers
          item={item}
          style={[CommonStyles.markerAlbumItemStyle]}
          showOwn={showOwn}
          reduceMode={true}
          showExclude={
            showExclude /*&& CollectionManager.getNbOfUserAlbumsInSerie(item.ID_SERIE) > 0 ? true : false*/
          }
          refreshCallback={refreshCallback}
        />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    overflow: 'hidden',
    marginLeft: 12,
    marginRight: 10,
    marginVertical: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  serie: {
    fontSize: 13,
    marginTop: 2,
  },
  bottomPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  tagsWithMarkers: {
    marginRight: 8,
  },
  tag: {
    fontSize: 12,
    fontWeight: '600',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  statusChip: {
    width: 24,
    height: 22,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spacer: {
    flex: 1,
  },
});
