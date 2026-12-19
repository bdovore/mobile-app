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

import {AlbumImageHeight, AlbumImageWidth} from '../styles/CommonStyles';
import {CoverImage} from './CoverImage';
import {Icon} from './Icon';
import {getMenuTheme, getProgressColor} from '../styles/MenuTheme';
import {
  CoverGridItem,
  CoverGridDetail,
  CoverGridProgress,
} from './CoverGridItem';
import {serieGridDetailCount} from './GridLayout';
import {RatingStars} from './RatingStars';
import {SerieMarkers} from './SerieMarkers';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';

export function SerieItem({
  navigation,
  item,
  index,
  collectionMode,
  showExclude,
  gridWidth,
  sortInfo, // {icon, label}: value of the criterion the list is sorted by
}) {
  const onPressSerie = () => {
    const nbtomes = Math.max(item.NB_TOME, item.NB_ALBUM);

    if (isNaN(nbtomes)) {
      APIManager.fetchSerie(item.ID_SERIE, result =>
        Helpers.openFetchedItem(navigation, 'Serie', result),
      );
    } else {
      navigation.push('Serie', {item: Helpers.toDict(item)});
    }
  };

  const nbUserAlbums = CollectionManager.getNbOfUserAlbumsInSerie(
    item.ID_SERIE,
  );

  if (gridWidth) {
    // Only the available information is displayed (e.g. the status is not provided
    // for the series to complete, nor the missing albums in the search results).
    // The most relevant lines are kept and the card is padded at its bottom, so that
    // all cards keep the same height without an empty line below the title.
    const theme = getMenuTheme();
    const status = item.LIB_FLG_FINI_SERIE
      ? item.LIB_FLG_FINI_SERIE +
        (item.NB_TOME && item.LIB_FLG_FINI_SERIE !== 'One Shot'
          ? ' · ' + Helpers.pluralWord(item.NB_TOME, 'tome')
          : '')
      : null;
    // The value of the sort criterion replaces the status (same card height),
    // and is always kept
    const sortDetail = sortInfo ? (
      <CoverGridDetail style={{color: theme.accent, fontWeight: '600'}}>
        {sortInfo.label || '–'}
      </CoverGridDetail>
    ) : null;
    let details = [
      sortDetail ? null : status ? (
        <CoverGridDetail>{status}</CoverGridDetail>
      ) : null,
      item.NB_ALBUM > 0 ? (
        <CoverGridProgress owned={nbUserAlbums} total={item.NB_ALBUM} />
      ) : (
        <CoverGridDetail>
          {Helpers.pluralWord(nbUserAlbums, 'album')}
        </CoverGridDetail>
      ),
      item.nb_album ? (
        <CoverGridDetail style={{color: theme.accent, fontWeight: '600'}}>
          {Helpers.pluralWord(item.nb_album, 'album') +
            ' ' +
            Helpers.pluralize(item.nb_album, 'manquant')}
        </CoverGridDetail>
      ) : null,
    ].filter(Boolean);
    // The most relevant lines are the last ones
    const room = Math.max(0, serieGridDetailCount() - (sortDetail ? 1 : 0));
    details = details.slice(Math.max(0, details.length - room));
    if (sortDetail) {
      details = [sortDetail, ...details];
    }
    while (details.length < serieGridDetailCount()) {
      details.push(<CoverGridDetail> </CoverGridDetail>);
    }
    return (
      <CoverGridItem
        item={item}
        width={gridWidth}
        category={0}
        title={item.NOM_SERIE}
        onPress={onPressSerie}
        actions={
          showExclude ? (
            <SerieMarkers item={item} gridMode={true} showExclude={true} />
          ) : null
        }>
        {details.map((detail, i) => React.cloneElement(detail, {key: i}))}
      </CoverGridItem>
    );
  }

  const theme = getMenuTheme();
  const nbAlbums = item.NB_ALBUM > 0 ? item.NB_ALBUM : 0;
  const progress = nbAlbums > 0 ? Math.min(1, nbUserAlbums / nbAlbums) : 0;
  const isComplete = nbAlbums > 0 && nbUserAlbums >= nbAlbums;
  // Avec la note, le titre tient sur une ligne pour que la ligne garde la hauteur de la couverture
  const showRating = !collectionMode && !!item.NOTE_SERIE;

  return (
    <TouchableOpacity key={index} onPress={onPressSerie}>
      <View style={{flexDirection: 'row'}}>
        <View style={{width: AlbumImageWidth, alignItems: 'center'}}>
          <CoverImage item={item} category={0} />
        </View>
        <View style={[styles.content, {height: AlbumImageHeight - 16}]}>
          <Text
            style={[styles.title, {color: theme.text}]}
            numberOfLines={showRating ? 1 : 2}
            textBreakStrategy="balanced">
            {item.NOM_SERIE}
          </Text>

          {showRating ? (
            <RatingStars note={item.NOTE_SERIE} style={styles.rating} />
          ) : null}

          <View style={[styles.tags, sortInfo && styles.tagsSingleLine]}>
            {item.LIB_FLG_FINI_SERIE ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.tag,
                  {backgroundColor: theme.chip, color: theme.text},
                ]}>
                {item.LIB_FLG_FINI_SERIE}
                {item.NB_TOME && item.LIB_FLG_FINI_SERIE !== 'One Shot'
                  ? ' · ' + Helpers.pluralWord(item.NB_TOME, 'tome')
                  : ''}
              </Text>
            ) : null}
            {item.nb_album ? (
              <Text
                style={[
                  styles.tag,
                  styles.tagStrong,
                  {backgroundColor: theme.activeBg, color: theme.accent},
                ]}>
                {Helpers.pluralWord(item.nb_album, 'album') +
                  ' ' +
                  Helpers.pluralize(item.nb_album, 'manquant')}
              </Text>
            ) : null}
            {sortInfo && sortInfo.label ? (
              // On the tags line, shrunk if needed: the row keeps its height
              <View
                style={[
                  styles.tag,
                  styles.sortTag,
                  {backgroundColor: theme.activeBg},
                ]}>
                <Icon name={sortInfo.icon} size={12} color={theme.accent} />
                <Text
                  numberOfLines={1}
                  style={[styles.sortTagText, {color: theme.accent}]}>
                  {sortInfo.label}
                </Text>
              </View>
            ) : null}
          </View>

          {nbUserAlbums > 0 && nbAlbums > 0 ? (
            <View
              style={[
                styles.progress,
                showExclude && styles.progressWithMarker,
              ]}>
              <View style={styles.progressLabel}>
                <Icon
                  name="bookshelf"
                  size={14}
                  color={isComplete ? theme.success : theme.muted}
                />
                <Text style={[styles.progressText, {color: theme.muted}]}>
                  <Text
                    style={[
                      styles.progressCount,
                      {color: isComplete ? theme.success : theme.text},
                    ]}>
                    {nbUserAlbums} / {nbAlbums}
                  </Text>{' '}
                  {Helpers.pluralize(nbAlbums, 'album')} dans la base
                </Text>
              </View>
              <View
                style={[styles.progressTrack, {backgroundColor: theme.chip}]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.max(progress * 100, 3)}%`,
                      backgroundColor: getProgressColor(progress),
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}

          {showExclude ? (
            <SerieMarkers
              item={item}
              style={styles.markers}
              reduceMode={true}
              showExclude={showExclude}
            />
          ) : null}
        </View>
      </View>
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
  rating: {
    marginTop: 4,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 8,
  },
  tag: {
    fontSize: 12,
    fontWeight: '500',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagStrong: {
    fontWeight: '700',
  },
  tagsSingleLine: {
    flexWrap: 'nowrap',
  },
  sortTag: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 4,
  },
  sortTagText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  progress: {
    marginTop: 10,
    marginRight: 16,
  },
  progressWithMarker: {
    marginRight: 64, // laisse la place au marqueur Ignorer
  },
  progressLabel: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressText: {
    fontSize: 12,
    marginLeft: 5,
    flexShrink: 1,
  },
  progressCount: {
    fontSize: 13,
    fontWeight: '700',
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    marginTop: 5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  markers: {
    position: 'absolute',
    bottom: -8,
    right: -6,
  },
});
