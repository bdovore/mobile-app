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

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Dimensions,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {ErrorMessage} from '../components/ErrorMessage';
import {AlbumGridItem} from '../components/AlbumGridItem';
import {AlbumItem} from '../components/AlbumItem';
import {GridRow} from '../components/CoverGridItem';
import {
  albumGridDetailCount,
  getGridItemHeight,
} from '../components/GridLayout';
import {
  chunkSections,
  sectionItems,
  useAlbumPresentation,
} from '../hooks/useAlbumPresentation';
import {useCoverPrefetch} from '../hooks/useCoverPrefetch';
import {useIndexWheel} from '../hooks/useIndexWheel';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {useReturnToItem} from '../hooks/useReturnToItem';
import {AlbumSortSheet} from '../components/AlbumSortSheet';
import {AlbumSortModes, getAlbumIndex, sortAlbums} from '../api/AlbumSort';
import {useListSort} from '../hooks/useListSort';
import {CollapsableSection} from '../components/CollapsableSection';
import {
  SectionHeader,
  SectionHeaderButton,
  SectionHeaderHeight,
} from '../components/SectionHeader';
import {makeSectionListItemLayout} from '../components/SectionListLayout';
import {
  AlbumImageHeight,
  CommonStyles,
  SeparatorHeight,
} from '../styles/CommonStyles';
import {CoverImage} from '../components/CoverImage';
import {ExpandableText} from '../components/ExpandableText';
import {Icon} from '../components/Icon';
import {getMenuTheme} from '../styles/MenuTheme';
import {LoadingIndicator} from '../components/LoadingIndicator';
import {useUndone} from '../components/UndoToast';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';

// Métiers de l'auteur, avec les mêmes icônes que les badges de rôle de la fiche album
const AuthorJobs = [
  {flag: 'FLG_SCENAR', label: 'Scénariste', icon: 'notebook-edit-outline'},
  {flag: 'FLG_DESSIN', label: 'Dessinateur', icon: 'draw'},
  {flag: 'FLG_COLOR', label: 'Coloriste', icon: 'palette-outline'},
];

// Sort modes of the albums of the author (see AlbumSortModes), in the order of
// the menu. By series, the albums are grouped in a section for each series.
const auteurSortModes = ['titre', 'serie', 'parution'];

const getListItemLayout = makeSectionListItemLayout({
  itemHeight: AlbumImageHeight,
  separatorHeight: SeparatorHeight,
  sectionHeaderHeight: SectionHeaderHeight,
});

function AuteurScreen({route, navigation}) {
  const {
    gridMode,
    numColumns,
    itemWidth,
    fontScale,
    listKey,
    onLayout,
    getListTuning,
  } = useAlbumPresentation();

  const [auteurAlbumsBySeries, setAuteurAlbumsBySeries] = useState([]);
  const albumSort = useListSort('auteur', auteurSortModes, 'parution');
  const [author] = useState(route.params.author);
  const [errortext, setErrortext] = useState('');
  const [loading, setLoading] = useState(false);
  const [nbAlbums, setNbAlbums] = useState(-1);
  const [nbSeries, setNbSeries] = useState(-1);
  const [nbUserAlbums, setNbUserAlbums] = useState(0);
  const [toggleElement, setToggleElement] = useState(Date.now());
  const sectionListRef = useRef();

  // Stable, and refreshes the data from the current state: used by the focus
  // listener and the memoized list rows
  const toggle = useLatestCallback(() => {
    setToggleElement(Date.now());
    refreshData();
  });
  const refreshLatest = useLatestCallback(() => refreshDataIfNeeded());
  const scrollToTopLatest = useLatestCallback(() => scrollToTop());

  const bySeries = albumSort.sortMode === 'serie';
  const onChangeAuthorPresentationMode = () => {
    albumSort.setShowSortSheet(true);
  };

  const scrollToTop = () => {
    const sectionList = sectionListRef.current;
    if (!sectionList) {
      return;
    }

    // Called after the render: the sections of the current sort are known
    const firstSection = sections.length > 0 ? sections[0] : null;
    const hasItem =
      firstSection &&
      Array.isArray(firstSection.data) &&
      firstSection.data.length > 0;

    if (hasItem && typeof sectionList.scrollToLocation === 'function') {
      sectionList.scrollToLocation({
        sectionIndex: 0,
        itemIndex: 0,
        viewOffset: 0,
        animated: false,
      });
      return;
    }

    Helpers.safeScrollToOffset(sectionListRef, {offset: 0, animated: false});
  };

  useEffect(() => {
    refreshLatest();
    // Make sure data is refreshed when login/token changed
    const willFocusSubscription = navigation.addListener('focus', toggle);
    return willFocusSubscription;
  }, [navigation, refreshLatest, toggle]);

  useUndone(toggle);

  useEffect(() => {
    const timer = setTimeout(scrollToTopLatest, 0);
    return () => clearTimeout(timer);
  }, [albumSort.sortMode, albumSort.reversed, scrollToTopLatest]);

  const refreshDataIfNeeded = async () => {
    if (nbAlbums < 0) {
      console.debug('refresh author data');
      fetchData();
    }
  };

  const fetchData = () => {
    setLoading(true);
    setAuteurAlbumsBySeries([]);
    setNbSeries(-1);
    setNbAlbums(-1);
    setErrortext('');
    if (global.verbose) {
      Helpers.showToast(false, 'Téléchargement de la fiche auteur...');
    }
    APIManager.fetchAlbum(onAuteurAlbumsFetched, {id_auteur: author.ID_AUTEUR});
  };

  const onAuteurAlbumsFetched = async result => {
    console.debug('author albums fetched');

    // Sort the albums by serie by putting them in a dictionnary of series
    // (by id: two series may have the same name)
    let data = result.items;
    let albums = new Map();
    data.forEach(album => {
      const key = album.ID_SERIE;
      if (albums.has(key)) {
        albums.get(key).data.push(album);
      } else {
        albums.set(key, {
          title: album.NOM_SERIE,
          id: album.ID_SERIE,
          data: [album],
        });
      }
    });

    // Sort the series by name, regardless of case, accents and article
    const albumsArray = [...albums.values()].sort((serie1, serie2) =>
      Helpers.compareTitles(serie1.title, serie2.title),
    );

    // Sort each series by tome number
    albumsArray.forEach(album => {
      Helpers.sortByAscendingValue(album.data, 'NUM_TOME');
    });

    CollectionManager.refreshAlbumSeries(albumsArray);

    setNbUserAlbums(
      CollectionManager.getNbOfUserAlbumsByAuthor(author.ID_AUTEUR),
    );

    setAuteurAlbumsBySeries(albumsArray);
    setNbSeries(albumsArray.length);
    setNbAlbums(result.totalItems);
    setErrortext(result.error);
    setLoading(false);
  };

  // Show the edition owned of each album (e.g. after an edition was added in
  // the album screen). Made from the current state: also called by the focus
  // listener, created at the first render.
  const refreshData = () => {
    setAuteurAlbumsBySeries(sections => {
      const refreshed = sections.map(section => ({
        ...section,
        data: section.data.slice(),
      }));
      CollectionManager.refreshAlbumSeries(refreshed);
      return refreshed;
    });
    setNbUserAlbums(
      CollectionManager.getNbOfUserAlbumsByAuthor(author.ID_AUTEUR),
    );
  };

  // Albums shown, in their order: the album sheet goes from one to the other
  const getShownAlbums = useLatestCallback(() => sectionAlbums);

  const renderAlbum = useCallback(
    ({item, index}) =>
      Helpers.isValid(item) && (
        <AlbumItem
          navigation={navigation}
          getSiblings={getShownAlbums}
          item={Helpers.toDict(item)}
          index={index}
          dontShowSerieScreen={false}
          showEditionDate={true}
          refreshCallback={toggle}
        />
      ),
    [getShownAlbums, navigation, toggle],
  );

  const renderGridAlbum = useCallback(
    ({item: row}) => (
      <GridRow
        items={row}
        width={itemWidth}
        renderCell={album => (
          <AlbumGridItem
            navigation={navigation}
            getSiblings={getShownAlbums}
            item={Helpers.toDict(album)}
            width={itemWidth}
            showEditionDate={true}
            refreshCallback={toggle}
          />
        )}
      />
    ),
    [getShownAlbums, itemWidth, navigation, toggle],
  );

  const keyExtractor = useCallback(
    (item, index) =>
      String(Helpers.isValid(item) ? Helpers.getAlbumUID(item) : index),
    [],
  );

  // Also called with a section (not a row) for the visible section headers
  const gridKeyExtractor = useCallback(
    (row, index) =>
      (Array.isArray(row) &&
        row.map(album => Helpers.getAlbumUID(album)).join('-')) ||
      String(index),
    [],
  );

  const onPressAuthorImage = () =>
    navigation.push('Image', {source: APIManager.getAuteurCoverURL(author)});

  const onPressSerie = id => {
    APIManager.fetchSerie(id, result =>
      Helpers.openFetchedItem(navigation, 'Serie', result),
    );
  };

  const name =
    author.PRENOM && author.NOM ? author.PRENOM + ' ' + author.NOM : '';
  const {sortMode, reversed} = albumSort;
  const sections = useMemo(() => {
    // By series: a section for each series (only the series are reversed, the
    // volumes stay in ascending order). Otherwise: a single section, named
    // after the order.
    const order = AlbumSortModes[sortMode].orders[reversed ? 1 : 0];
    const baseSections =
      sortMode === 'serie'
        ? reversed
          ? auteurAlbumsBySeries.slice().reverse()
          : auteurAlbumsBySeries
        : [
            {
              title: order.label,
              icon: order.icon,
              id: -1,
              data: sortAlbums(
                auteurAlbumsBySeries.flatMap(section => section.data),
                sortMode,
                reversed,
              ),
            },
          ];
    // Without holes: the rows have the height told by getItemLayout
    const validSections = baseSections.map(section => ({
      ...section,
      data: section.data.filter(album => Helpers.isValid(album)),
    }));
    return gridMode ? chunkSections(validSections, numColumns) : validSections;
  }, [sortMode, reversed, auteurAlbumsBySeries, gridMode, numColumns]);

  // Albums of all the sections, in display order (rows in grid mode)
  const sectionAlbums = useMemo(
    () => sections.flatMap(section => section.data).flat(),
    [sections],
  );
  const coverPrefetch = useCoverPrefetch(sectionAlbums, 1, gridMode);
  useReturnToItem(navigation, sectionListRef, getShownAlbums, {sections});

  const getItemLayout = useMemo(
    () =>
      gridMode
        ? makeSectionListItemLayout({
            itemHeight: getGridItemHeight(
              itemWidth,
              albumGridDetailCount(true),
              fontScale,
            ),
            sectionHeaderHeight: SectionHeaderHeight,
          })
        : getListItemLayout,
    [fontScale, gridMode, itemWidth],
  );
  const buildIndex = useCallback(
    albums => getAlbumIndex(albums, sortMode, reversed),
    [sortMode, reversed],
  );
  const {indexWheel, onScroll} = useIndexWheel({
    listRef: sectionListRef,
    items: sectionAlbums,
    sections,
    buildIndex,
    getItemLayout,
  });

  const theme = getMenuTheme();

  return (
    <View style={CommonStyles.screenStyle}>
      <CollapsableSection
        sectionName="Infos Auteur"
        icon="account-outline"
        isCollapsed={false}
        style={{marginTop: 0, marginBottom: 5}}
        noAnimation={true}>
        <View style={styles.infoRow}>
          <TouchableOpacity onPress={onPressAuthorImage} style={styles.photo}>
            <CoverImage
              item={author}
              category={2}
              style={styles.photoImage}
              noResize={false}
            />
          </TouchableOpacity>
          <View style={styles.infoContent}>
            <View style={styles.infoHeader}>
              <Text
                style={[styles.name, {color: theme.text}]}
                numberOfLines={2}>
                {Helpers.reverseAuteurName(author.PSEUDO)}
              </Text>
              <View
                style={[
                  styles.countPill,
                  {
                    backgroundColor:
                      nbUserAlbums > 0 ? theme.successBg : theme.chip,
                  },
                ]}>
                <Icon
                  name="bookshelf"
                  size={14}
                  color={nbUserAlbums > 0 ? theme.success : theme.muted}
                />
                <Text
                  style={[
                    styles.countText,
                    {color: nbUserAlbums > 0 ? theme.success : theme.text},
                  ]}>
                  {nbUserAlbums}
                  {' / '}
                  {nbAlbums < 0 ? '?' : nbAlbums}
                </Text>
              </View>
            </View>
            {name != Helpers.reverseAuteurName(author.PSEUDO) && name !== '' ? (
              <Text
                style={[styles.realName, {color: theme.muted}]}
                numberOfLines={1}>
                {name}
              </Text>
            ) : null}

            <View style={styles.tags}>
              {AuthorJobs.filter(job => author[job.flag] == 1).map(job => (
                <View
                  key={job.flag}
                  style={[styles.jobTag, {backgroundColor: theme.activeBg}]}>
                  <Icon name={job.icon} size={13} color={theme.accent} />
                  <Text style={[styles.jobTagText, {color: theme.accent}]}>
                    {job.label}
                  </Text>
                </View>
              ))}
              {author.NATIONALITE ? (
                <Text
                  style={[
                    styles.tag,
                    {backgroundColor: theme.chip, color: theme.text},
                  ]}>
                  {Helpers.capitalizedWords(author.NATIONALITE)}
                </Text>
              ) : null}
              {author.DTE_NAIS || author.DTE_DECES ? (
                <Text
                  style={[
                    styles.tag,
                    {backgroundColor: theme.chip, color: theme.text},
                  ]}>
                  {author.DTE_NAIS
                    ? Helpers.dateToString(author.DTE_NAIS)
                    : '?'}{' '}
                  –{' '}
                  {author.DTE_DECES
                    ? Helpers.dateToString(author.DTE_DECES)
                    : '?'}
                </Text>
              ) : null}
            </View>

            {nbSeries > 0 ? (
              <View style={styles.stats}>
                <Icon
                  name="book-multiple-outline"
                  size={15}
                  color={theme.muted}
                />
                <Text style={[styles.statsText, {color: theme.text}]}>
                  {Helpers.pluralWord(nbAlbums, 'album')} ·{' '}
                  {Helpers.pluralWord(nbSeries, 'série')}
                </Text>
              </View>
            ) : null}
            {global.showBDovoreIds ? (
              <Text style={[styles.id, {color: theme.muted}]}>
                ID-BDovore : {author.ID_AUTEUR}
              </Text>
            ) : null}
          </View>
        </View>

        {author.COMMENT ? (
          <ExpandableText
            text={Helpers.removeHTMLTags(author.COMMENT)}
            maxExpandedHeight={Dimensions.get('window').height * 0.3}
          />
        ) : null}
      </CollapsableSection>

      {loading ? <LoadingIndicator /> : null}
      <ErrorMessage text={errortext} onRetry={fetchData} />
      <View style={styles.list}>
        <SectionList
          // A new list with or without the series: the header of the first section
          // would otherwise still leave the top at the place of the former second one
          key={`${listKey}-${bySeries ? 'series' : 'albums'}`}
          onLayout={onLayout}
          ref={sectionListRef}
          style={{flex: 1, marginHorizontal: 1}}
          maxToRenderPerBatch={10}
          windowSize={10}
          // The rows have a known height: the list can go to any of them (index
          // wheel) without drawing the ones before, up to 2000 for some authors
          {...getListTuning(albumGridDetailCount(true))}
          sections={sections}
          getItemLayout={getItemLayout}
          onScroll={onScroll}
          scrollEventThrottle={16}
          {...coverPrefetch}
          keyExtractor={gridMode ? gridKeyExtractor : keyExtractor}
          renderItem={gridMode ? renderGridAlbum : renderAlbum}
          renderSectionHeader={({section}) => {
            // Le bouton de tri est posé sur le bandeau de la première section
            const sortButton =
              section === sections[0] ? (
                <SectionHeaderButton
                  icon="sort"
                  onPress={onChangeAuthorPresentationMode}
                  accessibilityLabel="Tri des albums"
                />
              ) : null;
            return bySeries ? (
              <SectionHeader
                title={section.title}
                icon="book-open-variant"
                count={sectionItems(section).length}
                navigable
                right={sortButton}
                onPress={() => {
                  onPressSerie(sectionItems(section)[0].ID_SERIE);
                }}
              />
            ) : (
              // Hors tri par série, tout le bandeau ouvre aussi le choix du tri
              <SectionHeader
                title={section.title}
                icon={section.icon}
                right={sortButton}
                onPress={onChangeAuthorPresentationMode}
              />
            );
          }}
          stickySectionHeadersEnabled={true}
          ItemSeparatorComponent={
            gridMode ? undefined : Helpers.renderSeparator
          }
          extraData={toggleElement}
        />
        {indexWheel}
      </View>

      <AlbumSortSheet
        modes={auteurSortModes}
        sort={albumSort}
        title="Tri des albums"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  infoRow: {
    flexDirection: 'row',
    marginLeft: -10,
    marginRight: -4,
  },
  photo: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  photoImage: {
    height: 125,
  },
  infoContent: {
    flex: 1,
    marginLeft: 12,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  name: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    marginRight: 8,
  },
  realName: {
    fontSize: 13,
    marginTop: 1,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countText: {
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 5,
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
  jobTag: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  jobTagText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  statsText: {
    fontSize: 14,
    marginLeft: 6,
  },
  id: {
    fontSize: 11,
    marginTop: 4,
  },
});

export default AuteurScreen;
