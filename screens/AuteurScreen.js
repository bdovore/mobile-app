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

import {AlbumGridItem} from '../components/AlbumGridItem';
import {AlbumItem} from '../components/AlbumItem';
import {GridRow} from '../components/CoverGridItem';
import {albumGridDetailCount} from '../components/GridLayout';
import {
  chunkSections,
  sectionItems,
  useAlbumPresentation,
} from '../hooks/useAlbumPresentation';
import {useCoverPrefetch} from '../hooks/useCoverPrefetch';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {OptionSheet} from '../components/MenuSheet';
import {CollapsableSection} from '../components/CollapsableSection';
import {SectionHeader, SectionHeaderButton} from '../components/SectionHeader';
import {CommonStyles} from '../styles/CommonStyles';
import {CoverImage} from '../components/CoverImage';
import {ExpandableText} from '../components/ExpandableText';
import {Icon} from '../components/Icon';
import {getMenuTheme} from '../styles/MenuTheme';
import {LoadingIndicator} from '../components/LoadingIndicator';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';

// Métiers de l'auteur, avec les mêmes icônes que les badges de rôle de la fiche album
const AuthorJobs = [
  {flag: 'FLG_SCENAR', label: 'Scénariste', icon: 'notebook-edit-outline'},
  {flag: 'FLG_DESSIN', label: 'Dessinateur', icon: 'draw'},
  {flag: 'FLG_COLOR', label: 'Coloriste', icon: 'palette-outline'},
];

function AuteurScreen({route, navigation}) {
  const {gridMode, numColumns, itemWidth, listKey, onLayout, getListTuning} =
    useAlbumPresentation();

  const [auteurAlbumsBySeries, setAuteurAlbumsBySeries] = useState([]);
  const [auteurAlbumsByDate, setAuteurAlbumsByDate] = useState([]);
  const [displayMode, setDisplayMode] = useState('date');
  const [descendingDateSort, setDescendingDateSort] = useState(true);
  const [author] = useState(route.params.author);
  const [errortext, setErrortext] = useState('');
  const [loading, setLoading] = useState(false);
  const [nbAlbums, setNbAlbums] = useState(-1);
  const [nbSeries, setNbSeries] = useState(-1);
  const [nbUserAlbums, setNbUserAlbums] = useState(0);
  const [showPresentationModePanel, setShowPresentationModePanel] =
    useState(false);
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

  const setAuthorPresentationMode = mode => {
    if (mode === 'series') {
      setDisplayMode('series');
      return;
    }
    setDisplayMode('date');
    setDescendingDateSort(mode === 'latest');
  };

  const onChangeAuthorPresentationMode = () => {
    setShowPresentationModePanel(true);
  };

  const onPresentationModeSelected = mode => {
    setAuthorPresentationMode(mode);
    setShowPresentationModePanel(false);
  };

  const scrollToTop = () => {
    const sectionList = sectionListRef.current;
    if (!sectionList) {
      return;
    }

    const sections =
      displayMode === 'series'
        ? auteurAlbumsBySeries
        : [
            {
              title: descendingDateSort
                ? 'Dernières parutions'
                : 'Premières parutions',
              id: -1,
              data: displayedAlbumsByDate,
            },
          ];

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

  useEffect(() => {
    const timer = setTimeout(scrollToTopLatest, 0);
    return () => clearTimeout(timer);
  }, [displayMode, descendingDateSort, scrollToTopLatest]);

  const refreshDataIfNeeded = async () => {
    if (nbAlbums < 0) {
      console.debug('refresh author data');
      fetchData();
    }
  };

  const fetchData = () => {
    setLoading(true);
    setAuteurAlbumsBySeries([]);
    setAuteurAlbumsByDate([]);
    setNbSeries(-1);
    setNbAlbums(-1);
    setErrortext('');
    if (global.verbose) {
      Helpers.showToast(false, 'Téléchargement de la fiche auteur...');
    }
    APIManager.fetchAlbum(onAuteurAlbumsFetched, {id_auteur: author.ID_AUTEUR});
  };

  const publicationDateToTimestamp = album => {
    const publicationDate = Helpers.getDateParutionAlbum(album);
    if (!publicationDate) {
      return 0;
    }

    const parts = publicationDate.split('/').map(value => parseInt(value, 10));
    if (parts.length === 3) {
      const [day, month, year] = parts;
      return Date.UTC(year, month - 1, day);
    }
    if (parts.length === 2) {
      const [month, year] = parts;
      return Date.UTC(year, month - 1, 1);
    }
    if (parts.length === 1) {
      return Date.UTC(parts[0], 0, 1);
    }

    return 0;
  };

  const onAuteurAlbumsFetched = async result => {
    console.debug('author albums fetched');

    // Sort the albums by serie by putting them in a dictionnary of series
    let data = result.items;
    let albums = {};
    data.forEach(album => {
      var key = album.NOM_SERIE;
      if (key in albums) {
        albums[key].data.push(album);
      } else {
        albums[key] = {
          title: album.NOM_SERIE,
          id: album.ID_SERIE,
          data: [album],
        };
      }
    });

    // Sort the series dictionnary by name
    const sortObjectByKeys = o => {
      return Object.keys(o)
        .sort()
        .reduce((r, k) => {
          r[k] = o[k];
          return r;
        }, {});
    };
    albums = sortObjectByKeys(albums);

    // Sort each series by tome number
    const albumsArray = Object.values(albums);
    albumsArray.forEach(album => {
      Helpers.sortByAscendingValue(album.data, 'NUM_TOME');
    });

    CollectionManager.refreshAlbumSeries(albumsArray);

    const albumsByDate = data.slice().sort((album1, album2) => {
      return (
        publicationDateToTimestamp(album2) - publicationDateToTimestamp(album1)
      );
    });

    setNbUserAlbums(
      CollectionManager.getNbOfUserAlbumsByAuthor(author.ID_AUTEUR),
    );

    setAuteurAlbumsBySeries(albumsArray);
    setAuteurAlbumsByDate(albumsByDate);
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

  const renderAlbum = useCallback(
    ({item, index}) =>
      Helpers.isValid(item) && (
        <AlbumItem
          navigation={navigation}
          item={Helpers.toDict(item)}
          index={index}
          dontShowSerieScreen={false}
          showEditionDate={true}
          refreshCallback={toggle}
        />
      ),
    [navigation, toggle],
  );

  const renderGridAlbum = useCallback(
    ({item: row}) => (
      <GridRow
        items={row}
        width={itemWidth}
        renderCell={album => (
          <AlbumGridItem
            navigation={navigation}
            item={Helpers.toDict(album)}
            width={itemWidth}
            showEditionDate={true}
            refreshCallback={toggle}
          />
        )}
      />
    ),
    [itemWidth, navigation, toggle],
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
  const displayedAlbumsByDate = descendingDateSort
    ? auteurAlbumsByDate
    : auteurAlbumsByDate.slice().reverse();

  const sections = useMemo(() => {
    const albumsByDate = descendingDateSort
      ? auteurAlbumsByDate
      : auteurAlbumsByDate.slice().reverse();
    const baseSections =
      displayMode === 'series'
        ? auteurAlbumsBySeries
        : [
            {
              title: descendingDateSort
                ? "Par date (récent d'abord)"
                : "Par date (ancien d'abord)",
              id: -1,
              data: albumsByDate,
            },
          ];
    return gridMode
      ? chunkSections(
          baseSections.map(section => ({
            ...section,
            data: section.data.filter(album => Helpers.isValid(album)),
          })),
          numColumns,
        )
      : baseSections;
  }, [
    displayMode,
    descendingDateSort,
    auteurAlbumsBySeries,
    auteurAlbumsByDate,
    gridMode,
    numColumns,
  ]);

  // Albums of all the sections, in display order (rows in grid mode)
  const sectionAlbums = useMemo(
    () => sections.flatMap(section => section.data).flat(),
    [sections],
  );
  const coverPrefetch = useCoverPrefetch(sectionAlbums, 1, gridMode);

  const selectedPresentationMode =
    displayMode === 'series'
      ? 'series'
      : descendingDateSort
      ? 'latest'
      : 'oldest';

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
      {errortext ? (
        <Text style={CommonStyles.errorTextStyle}>{errortext}</Text>
      ) : null}
      <SectionList
        key={listKey}
        onLayout={onLayout}
        ref={sectionListRef}
        style={{flex: 1, marginHorizontal: 1}}
        maxToRenderPerBatch={10}
        windowSize={10}
        // Virtualization is disabled in list mode to avoid an end of list glitch
        // (see e35338b). Grid rows are much taller, rendering all of them at
        // once would load every cover of the author.
        disableVirtualization={!gridMode}
        {...getListTuning(albumGridDetailCount(true))}
        sections={sections}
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
          return displayMode === 'series' ? (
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
            // En tri par date, tout le bandeau ouvre aussi le choix du tri
            <SectionHeader
              title={section.title}
              icon={
                descendingDateSort
                  ? 'sort-calendar-descending'
                  : 'sort-calendar-ascending'
              }
              right={sortButton}
              onPress={onChangeAuthorPresentationMode}
            />
          );
        }}
        stickySectionHeadersEnabled={true}
        ItemSeparatorComponent={gridMode ? undefined : Helpers.renderSeparator}
        extraData={toggleElement}
      />

      <OptionSheet
        isVisible={showPresentationModePanel}
        visibleSetter={setShowPresentationModePanel}
        title="Tri des albums"
        options={[
          {
            key: 'latest',
            label: "Par date (récent d'abord)",
            icon: 'sort-calendar-descending',
          },
          {
            key: 'oldest',
            label: "Par date (ancien d'abord)",
            icon: 'sort-calendar-ascending',
          },
          {
            key: 'series',
            label: 'Par série (A-Z)',
            icon: 'sort-alphabetical-ascending',
          },
        ]}
        selectedKey={selectedPresentationMode}
        onSelect={onPresentationModeSelected}
      />
    </View>
  );
}

const styles = StyleSheet.create({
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
