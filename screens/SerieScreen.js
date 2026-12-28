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
  Alert,
  Dimensions,
  SectionList,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {ErrorMessage} from '../components/ErrorMessage';
import {AlbumGridItem} from '../components/AlbumGridItem';
import {AlbumItem} from '../components/AlbumItem';
import {GridRow} from '../components/CoverGridItem';
import {albumGridDetailCount} from '../components/GridLayout';
import {
  chunkSections,
  useAlbumPresentation,
} from '../hooks/useAlbumPresentation';
import {useCoverPrefetch} from '../hooks/useCoverPrefetch';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {useReturnToItem} from '../hooks/useReturnToItem';
import {
  getBrowsedItems,
  isSerieIncomplete,
  setLastItem,
} from '../components/BrowsedLists';
import {CollapsableSection} from '../components/CollapsableSection';
import {OfflineBanner} from '../components/OfflineBanner';
import {CommonStyles, AlbumItemHeight} from '../styles/CommonStyles';
import {CoverImage} from '../components/CoverImage';
import {ExpandableText} from '../components/ExpandableText';
import {Icon} from '../components/Icon';
import {getMenuTheme} from '../styles/MenuTheme';
import {LoadingIndicator} from '../components/LoadingIndicator';
import {MenuCard, MenuRow, OptionSheet} from '../components/MenuSheet';
import {PagerBar} from '../components/PagerBar';
import {BROWSE_FETCH_DELAY, SwipePager} from '../components/SwipePager';
import {SerieMarkers} from '../components/SerieMarkers';
import {
  SectionHeader,
  SectionHeaderColors,
  SectionHeaderHeight,
} from '../components/SectionHeader';
import {makeSectionListItemLayout} from '../components/SectionListLayout';
import {useUndone} from '../components/UndoToast';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import {openAuthor} from '../api/OpenScreens';
import CollectionManager from '../api/CollectionManager';

// Owned editions of the tome of an album
const ownedEditions = album =>
  CollectionManager.getAlbumEditionsInCollection(album.ID_TOME, album.ID_SERIE);
const someOwnedEdition = (album, test) =>
  Array.from(ownedEditions(album)).some(test);

// Filters of the albums of the serie. An album is owned when one of the
// editions of its tome is owned.
export const SerieAlbumFilters = {
  all: {label: 'Tous les albums', icon: 'filter-off-outline', test: () => true},
  missing: {
    label: 'Manquants',
    icon: 'book-remove-outline',
    empty: 'Vous avez tous les albums de cette série',
    test: album => ownedEditions(album).length === 0,
  },
  owned: {
    label: 'Possédés',
    icon: 'bookshelf',
    empty: "Vous n'avez aucun album de cette série",
    test: album => ownedEditions(album).length > 0,
  },
  wishlist: {
    label: 'Dans ma wishlist',
    shortLabel: 'Wishlist',
    icon: 'heart-outline',
    empty: "Aucun album de cette série n'est dans votre wishlist",
    test: album => CollectionManager.isAlbumInWishlist(album),
  },
  notRead: {
    label: 'Non lus',
    icon: 'book-outline',
    empty: 'Aucun album non lu dans cette série',
    test: album => someOwnedEdition(album, edition => edition.FLG_LU === 'N'),
  },
  lent: {
    label: 'Prêtés',
    icon: 'handshake',
    empty: 'Aucun album prêté dans cette série',
    test: album => someOwnedEdition(album, edition => edition.FLG_PRET === 'O'),
  },
  digital: {
    label: 'Numériques',
    icon: 'devices',
    empty: 'Aucun album numérique dans cette série',
    test: album => someOwnedEdition(album, edition => edition.FLG_NUM === 'O'),
  },
};

// Layout of the list mode (see AlbumItem and Helpers.renderSeparator)
const getItemLayout = makeSectionListItemLayout({
  itemHeight: AlbumItemHeight,
  separatorHeight: 1,
  sectionHeaderHeight: SectionHeaderHeight,
});

// Sheet of a serie. Opened from a list (see openSerie), the previous and next
// series are reached with a swipe or the buttons, as the albums are (see
// AlbumScreen): the back button leaves the sheet.
function SerieScreen({route, navigation}) {
  const {item, listId, listIndex} = route.params;
  const series = getBrowsedItems(listId);
  // The serie opened: its details may have been asked to the server
  const [opened] = useState({item, listIndex});
  if (!series[listIndex]) {
    return <SerieSheet item={item} navigation={navigation} />;
  }
  const getItem = index =>
    index === opened.listIndex ? opened.item : Helpers.toDict(series[index]);
  return (
    <SwipePager
      index={listIndex}
      count={series.length}
      pageKey={index => String(series[index].ID_SERIE)}
      onChange={index => {
        navigation.setParams({item: getItem(index), listIndex: index});
        // The list stays where it is when the serie opened is shown again
        setLastItem(listId, index === opened.listIndex ? null : series[index]);
      }}
      renderPage={(index, change) => (
        <SerieSheet
          item={getItem(index)}
          navigation={navigation}
          active={index === listIndex}
          fetchDelay={index === opened.listIndex ? 0 : BROWSE_FETCH_DELAY}
          pager={
            <PagerBar
              type="serie"
              onHeader={true}
              position={index + 1}
              count={series.length}
              onChange={change}
            />
          }
        />
      )}
    />
  );
}

// 'active' is false for a sheet prepared beside the one shown: it asks nothing
// to the server.
function SerieSheet({item, navigation, active = true, fetchDelay = 0, pager}) {
  const {gridMode, numColumns, itemWidth, listKey, onLayout, getListTuning} =
    useAlbumPresentation();

  const [errortext, setErrortext] = useState('');
  const [loading, setLoading] = useState(!active || fetchDelay > 0);
  const [serie, setSerie] = useState(item);
  const [serieAlbums, setSerieAlbums] = useState([]);
  const [showAllAuthors, setShowAllAuthors] = useState(false);
  const [showExcludedAlbums, setShowExcludedAlbums] = useState(
    global.showExcludedAlbums,
  );
  const [albumFilter, setAlbumFilter] = useState('all');
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [toggleElement, setToggleElement] = useState(Date.now());
  const sectionListRef = useRef();

  // Stable: used by the memoized list rows
  const toggle = useCallback(() => {
    setToggleElement(Date.now());
  }, []);

  useFocusEffect(toggle);
  useUndone(toggle);

  // After a change on the whole serie (e.g. "Je veux tout"): new album objects
  // make every album marker read again its state from the local collection
  const refreshAlbums = useCallback(() => {
    setSerieAlbums(sections =>
      sections.map(section => ({
        ...section,
        data: section.data.map(album => ({...album})),
      })),
    );
  }, []);

  const refreshDataIfNeeded = (force = false) => {
    if (force) {
      console.debug('refresh data serie ' + serie.ID_SERIE);
      fetchData();
    } else {
      toggle();
    }
  };

  // Reached from a list that does not give all the fields (see openSerie)
  const fetchDetails = () => {
    if (global.isConnected && isSerieIncomplete(serie)) {
      APIManager.fetchSerie(serie.ID_SERIE, result => {
        const details = result?.items?.[0];
        if (!result?.error && details) {
          setSerie({...serie, ...details});
        }
      });
    }
  };

  // Fetched once, when the serie is shown
  const fetched = useRef(false);
  const fetchLatest = useLatestCallback(() => {
    fetched.current = true;
    fetchDetails();
    refreshDataIfNeeded(true);
  });

  useEffect(() => {
    if (!active || fetched.current) {
      return;
    }
    if (!fetchDelay) {
      fetchLatest();
      return;
    }
    const timer = setTimeout(fetchLatest, fetchDelay);
    return () => clearTimeout(timer);
  }, [active, fetchDelay, fetchLatest]);

  useEffect(() => {
    // Make sure data is refreshed when login/token changed
    const willFocusSubscription = navigation.addListener('focus', () => {
      AsyncStorage.getItem('showExcludedAlbums')
        .then(value => {
          setShowExcludedAlbums(value != 0);
          toggle();
        })
        .catch(() => {});
    });
    return willFocusSubscription;
  }, [navigation, toggle]);

  const fetchData = () => {
    setSerieAlbums([]);
    if (global.verbose) {
      Helpers.showToast(false, 'Téléchargement de la série...');
    }
    if (global.isConnected) {
      setLoading(true);
      setErrortext('');
      APIManager.fetchSerieAlbums(serie.ID_SERIE, onSerieAlbumsFetched);
    } else {
      onSerieAlbumsFetched({
        items: CollectionManager.getAlbumsInSerie(serie.ID_SERIE),
        error: '',
      });
    }
  };

  const onSerieAlbumsFetched = async result => {
    console.debug('serie albums fetched');

    if (!result.error) {
      const CreateSerieSections = () => {
        return [
          {title: 'Album', data: []},
          {title: 'Intégrale', data: []},
          {title: 'Coffret', data: []},
          {title: 'Edition spéciale', data: []},
        ];
      };
      let newdata = CreateSerieSections();

      // Sort/split albums by type
      for (let i = 0; i < result.items.length; i++) {
        let album = result.items[i];
        const section = CollectionManager.getAlbumType(album);
        //album = CollectionManager.getFirstAlbumEditionOfSerieInCollection(album);
        if (
          newdata[section].data.findIndex(
            it => it.ID_EDITION == album.ID_EDITION,
          ) == -1
        ) {
          newdata[section].data.push(Helpers.toDict(album));
        }
      }

      // Sort albums by ascending tome number
      newdata.forEach(entry => {
        Helpers.sortByAscendingValue(entry.data);
      });

      setSerieAlbums(newdata);

      if (global.isConnected) {
        // Now fetch the exclude status of the albums of the serie
        APIManager.fetchExcludeStatusOfSerieAlbums(serie.ID_SERIE, excluded => {
          if (!excluded.error) {
            // Transform the result array into a dictionary for fast&easy access
            let dict = excluded.items.reduce(
              (a, x) => ({...a, [parseInt(x, 10)]: 1}),
              {},
            );
            // Save all albums in all sections and set their exclude flag
            newdata.forEach(section => {
              section.data.forEach(album => {
                CollectionManager.setAlbumExcludedFlag(
                  album,
                  dict[parseInt(album.ID_TOME, 10)] === 1,
                );
              });
            });
            // The albums are already shown: hides the excluded ones, or marks them
            toggle();
          }
        });
      }
    }

    setErrortext(result.error);
    setLoading(false);
  };

  const onToggleShowExcludedAlbums = () => {
    Helpers.setAndSaveGlobal('showExcludedAlbums', !showExcludedAlbums);
    setShowExcludedAlbums(global.showExcludedAlbums);
  };

  const onShowSerieImage = () => {
    navigation.push('Image', {source: APIManager.getSerieCoverURL(serie)});
  };

  const getAlbums = () => {
    return serieAlbums.map(section => section.data).flat();
  };

  const onShowNumberOfAlbums = () => {
    if (serieAlbums[0] && serieAlbums[0].data.length > 0) {
      const nbAlbums = Math.max(serie.NB_TOME ?? 0, serie.NB_ALBUM);
      const nbOwnTomes = CollectionManager.getNbOfTomesInCollection(
        serie.ID_SERIE,
      );
      const plural = Helpers.plural(nbOfUserAlbums);
      const pluralTomes = Helpers.plural(nbOwnTomes);
      Alert.alert(
        serie.NOM_SERIE,
        `${nbOfUserAlbums} album${plural} possédé${plural} sur un total de ` +
          `${nbAlbums} paru${Helpers.plural(nbAlbums)}.\n` +
          (serie.NB_TOME && nbOwnTomes
            ? `${nbOwnTomes} tome${pluralTomes} possédé${pluralTomes} sur ${serie.NB_TOME}.`
            : ''),
      );
    }
  };

  const getAuthorsLabel = () => {
    let authors = Helpers.getAuthors(getAlbums());
    let len = authors.length;
    if (len === 1 && authors[0].name === 'Collectif') {
      len++;
    }
    return Helpers.pluralize(len, 'Auteur');
  };

  const onPressAuteur = auteur => openAuthor(navigation, auteur);

  // Albums shown, in their order: the album sheet goes from one to the other
  const getShownAlbums = useLatestCallback(() => sectionAlbums);

  const renderAlbum = useCallback(
    // The sections hold only the albums to display (see sections)
    ({item, index}) => (
      <AlbumItem
        navigation={navigation}
        item={Helpers.toDict(
          CollectionManager.getFirstAlbumEditionOfSerieInCollection(item),
        )}
        index={index}
        dontShowSerieScreen={true}
        getSiblings={getShownAlbums}
        showExclude={true}
        refreshCallback={toggle}
      />
    ),
    [navigation, toggle, getShownAlbums],
  );

  const renderGridAlbum = useCallback(
    ({item: row}) => (
      <GridRow
        items={row}
        width={itemWidth}
        renderCell={album => (
          <AlbumGridItem
            navigation={navigation}
            item={Helpers.toDict(
              CollectionManager.getFirstAlbumEditionOfSerieInCollection(album),
            )}
            width={itemWidth}
            dontShowSerieScreen={true}
            getSiblings={getShownAlbums}
            showExclude={true}
            refreshCallback={toggle}
          />
        )}
      />
    ),
    [itemWidth, navigation, toggle, getShownAlbums],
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

  // Sections are only rebuilt when their content may have changed (toggleElement
  // is bumped whenever an album flag changes, e.g. excluded). The hidden
  // excluded albums are filtered beforehand: they must not be counted, nor
  // leave holes in the grid or shift the rows of the list (getItemLayout).
  const sections = useMemo(() => {
    const nonEmpty = serieAlbums.filter(s => s.data.length > 0);
    const filter = SerieAlbumFilters[albumFilter] ?? SerieAlbumFilters.all;
    let visible = nonEmpty
      .map(section => ({
        ...section,
        data: section.data.filter(
          album =>
            Helpers.isValid(album) &&
            (showExcludedAlbums || !CollectionManager.isAlbumExcluded(album)) &&
            filter.test(album),
        ),
      }))
      .filter(section => section.data.length > 0);
    if (visible.length === 0 && nonEmpty.length > 0) {
      // All the albums are hidden: the first header is kept, with the button
      // of the filters that shows them again
      visible = [{...nonEmpty[0], data: []}];
    }
    visible = visible.map((section, index) => ({
      ...section,
      index,
      count: section.data.length,
    }));
    return gridMode ? chunkSections(visible, numColumns) : visible;
    // toggleElement is not read but bumped when an album flag changes: the
    // excluded albums are read from the database
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    serieAlbums,
    gridMode,
    numColumns,
    showExcludedAlbums,
    albumFilter,
    toggleElement,
  ]);

  // Albums of all the sections, in display order (rows in grid mode)
  const sectionAlbums = useMemo(
    () => sections.flatMap(section => section.data).flat(),
    [sections],
  );
  const coverPrefetch = useCoverPrefetch(sectionAlbums, 1, gridMode);
  const onScrollToIndexFailed = useReturnToItem(
    navigation,
    sectionListRef,
    getShownAlbums,
    {sections},
  );

  const nbOfUserAlbums = CollectionManager.getNbOfUserAlbumsInSerie(
    serie.ID_SERIE,
  );

  const renderAuthors = () => {
    const authors = Helpers.getAuthors(getAlbums());
    const nbOfAuthors = authors.length;
    if (!showAllAuthors && nbOfAuthors > 6) {
      return (
        <Text style={[CommonStyles.defaultText, styles.authors]}>
          <Text
            onPress={() => setShowAllAuthors(true)}
            style={CommonStyles.linkText}>
            Collectif
          </Text>
        </Text>
      );
    }
    return nbOfAuthors > 0 ? (
      <Text style={[CommonStyles.defaultText, styles.authors]}>
        {nbOfAuthors > 6 ? (
          <Text
            onPress={() => setShowAllAuthors(false)}
            style={CommonStyles.linkText}>
            Collectif :{' '}
          </Text>
        ) : null}
        {authors.map((auteur, index, array) => {
          if (auteur.name === 'Collectif') {
            return nbOfAuthors === 1 ? (
              <Text key={index * 2} style={CommonStyles.defaultText}>
                {auteur.name}
                {index != array.length - 1 ? ' / ' : ''}
              </Text>
            ) : null;
          }
          return (
            <Text key={index * 2 + 1} style={CommonStyles.defaultText}>
              <Text
                onPress={() => onPressAuteur(auteur)}
                style={
                  global.isConnected
                    ? CommonStyles.linkText
                    : CommonStyles.defaultText
                }>
                {Helpers.reverseAuteurName(auteur.name)}
              </Text>
              {index != array.length - 1 ? ' / ' : ''}
            </Text>
          );
        })}
      </Text>
    ) : null;
  };

  const filter = SerieAlbumFilters[albumFilter] ?? SerieAlbumFilters.all;
  const filtering = albumFilter !== 'all';
  const nbShownAlbums = sectionAlbums.length;

  // Button of the filters, on the header of the first section
  const filterButton = () => (
    <TouchableOpacity
      onPress={() => setShowFilterSheet(true)}
      hitSlop={{top: 8, bottom: 8, left: 10, right: 6}}
      accessibilityRole="button"
      accessibilityLabel={
        'Filtrer les albums' + (filtering ? ' : ' + filter.label : '')
      }
      style={[styles.filterButton, filtering && styles.filterButtonActive]}>
      <Icon
        name={filtering ? filter.icon : 'filter-variant'}
        size={16}
        color={SectionHeaderColors.text}
      />
      <Text style={[styles.filterText, {color: SectionHeaderColors.text}]}>
        {filtering ? filter.shortLabel ?? filter.label : 'Filtrer'}
      </Text>
      {showExcludedAlbums && nbOfUserAlbums > 0 ? (
        <Icon
          name="eye-outline"
          size={14}
          color={SectionHeaderColors.muted}
          style={styles.filterExtraIcon}
        />
      ) : null}
    </TouchableOpacity>
  );

  // Message shown when the filters hide all the albums
  const emptyFilterMessage = () => {
    if (loading || nbShownAlbums > 0 || getAlbums().length === 0) {
      return null;
    }
    const text =
      filter.empty ??
      'Tous les albums de cette série sont ignorés : affichez les albums ignorés pour les voir';
    return (
      <View style={styles.emptyFilter}>
        <Text style={[CommonStyles.defaultText, styles.emptyFilterText]}>
          {text}
        </Text>
        {filtering ? (
          <Text
            onPress={() => setAlbumFilter('all')}
            style={[CommonStyles.linkText, styles.emptyFilterText]}>
            Voir tous les albums
          </Text>
        ) : null}
      </View>
    );
  };

  const theme = getMenuTheme();

  return (
    <View style={CommonStyles.screenStyle}>
      {/* Changes to the collection are not possible offline */}
      <OfflineBanner navigation={navigation} />
      <CollapsableSection
        sectionName="Infos Série"
        icon="information-outline"
        isCollapsed={false}
        style={{marginTop: 0}}
        onCollapse={toggle}
        right={pager}
        noAnimation={true}>
        <View style={styles.infoRow}>
          <TouchableOpacity onPress={onShowSerieImage} style={styles.cover}>
            <CoverImage
              item={serie}
              category={0}
              style={styles.coverImage}
              noResize={false}
            />
          </TouchableOpacity>
          <View style={styles.infoContent}>
            <View style={styles.infoHeader}>
              {/* Rating as a compact pill, like the album header (rating on 10 shown on 5) */}
              {serie.NOTE_SERIE > 0 ? (
                <View
                  style={[styles.ratingPill, {backgroundColor: theme.chip}]}>
                  <Icon
                    name="star"
                    size={14}
                    color={CommonStyles.ratingStarColor.color}
                  />
                  <Text style={[styles.ratingValue, {color: theme.text}]}>
                    {(parseFloat(serie.NOTE_SERIE) / 2).toFixed(1)}
                  </Text>
                  {serie.NB_NOTE_SERIE > 0 ? (
                    <Text style={[styles.ratingCount, {color: theme.muted}]}>
                      ({serie.NB_NOTE_SERIE})
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <View style={{flex: 1}} />
              <TouchableOpacity
                onPress={onShowNumberOfAlbums}
                style={[
                  styles.countPill,
                  {
                    backgroundColor:
                      nbOfUserAlbums > 0 ? theme.successBg : theme.chip,
                  },
                ]}>
                <Icon
                  name="bookshelf"
                  size={14}
                  color={nbOfUserAlbums > 0 ? theme.success : theme.muted}
                />
                <Text
                  style={[
                    styles.countText,
                    {color: nbOfUserAlbums > 0 ? theme.success : theme.text},
                  ]}>
                  {nbOfUserAlbums +
                    ' / ' +
                    Math.max(serie.NB_TOME ?? 0, serie.NB_ALBUM ?? 0)}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.tags}>
              {serie.NOM_GENRE ? (
                <Text
                  style={[
                    styles.tag,
                    {backgroundColor: theme.chip, color: theme.text},
                  ]}>
                  {serie.NOM_GENRE}
                </Text>
              ) : null}
              {serie.ORIGINE ? (
                <Text
                  style={[
                    styles.tag,
                    {backgroundColor: theme.chip, color: theme.text},
                  ]}>
                  {serie.ORIGINE}
                </Text>
              ) : null}
              {serie.LIB_FLG_FINI_SERIE ? (
                <Text
                  style={[
                    styles.tag,
                    {backgroundColor: theme.chip, color: theme.text},
                  ]}>
                  {serie.LIB_FLG_FINI_SERIE}
                  {serie.NB_TOME && serie.LIB_FLG_FINI_SERIE !== 'One Shot'
                    ? ' · ' + Helpers.pluralWord(serie.NB_TOME, 'tome')
                    : ''}
                </Text>
              ) : null}
            </View>

            <View style={styles.infoFooter}>
              <View style={styles.infoFooterText}>
                {Helpers.getAuthors(getAlbums()).length > 0 ? (
                  <Text style={[styles.label, {color: theme.muted}]}>
                    {getAuthorsLabel().toUpperCase()}
                  </Text>
                ) : null}
                {renderAuthors()}
                {global.showBDovoreIds ? (
                  <Text style={[styles.id, {color: theme.muted}]}>
                    ID-BDovore : {serie.ID_SERIE}
                  </Text>
                ) : null}
              </View>
              <SerieMarkers
                // Keeps the serie it is created with
                key={isSerieIncomplete(serie) ? 'incomplete' : 'complete'}
                item={serie}
                reduceMode={true}
                showExclude={true}
                serieAlbums={getAlbums()}
                refreshCallback={refreshAlbums}
              />
            </View>
          </View>
        </View>
        {serie.HISTOIRE_SERIE ? (
          <ExpandableText
            text={Helpers.removeHTMLTags(serie.HISTOIRE_SERIE)}
            maxExpandedHeight={Dimensions.get('window').height * 0.35}
          />
        ) : null}
      </CollapsableSection>
      <ErrorMessage text={errortext} onRetry={fetchData} />
      {loading ? (
        <LoadingIndicator />
      ) : (
        <SectionList
          key={listKey}
          onLayout={onLayout}
          style={{flex: 1, marginTop: 5, marginHorizontal: 1}}
          ref={sectionListRef}
          maxToRenderPerBatch={10}
          // Virtualization is disabled in list mode to avoid an end of list glitch
          // (see e35338b). Grid rows are much taller, rendering all of them at
          // once would load every cover of the serie.
          disableVirtualization={!gridMode}
          windowSize={10}
          {...getListTuning(albumGridDetailCount(false))}
          sections={sections}
          onScrollToIndexFailed={onScrollToIndexFailed}
          {...coverPrefetch}
          keyExtractor={gridMode ? gridKeyExtractor : keyExtractor}
          renderItem={gridMode ? renderGridAlbum : renderAlbum}
          renderSectionHeader={({section: {title, count, index}}) => (
            <SectionHeader
              title={Helpers.pluralize(count, title)}
              icon={SerieSectionIcons[title] ?? 'book-outline'}
              count={count}
              right={index === 0 ? filterButton() : null}
            />
          )}
          extraData={toggleElement}
          stickySectionHeadersEnabled={true}
          ItemSeparatorComponent={
            gridMode ? undefined : Helpers.renderSeparator
          }
          getItemLayout={gridMode ? undefined : getItemLayout}
          ListFooterComponent={emptyFilterMessage()}
        />
      )}
      <OptionSheet
        isVisible={showFilterSheet}
        visibleSetter={setShowFilterSheet}
        title="Filtrer les albums"
        options={Object.entries(SerieAlbumFilters).map(([key, option]) => ({
          key,
          label: option.label,
          icon: option.icon,
        }))}
        selectedKey={albumFilter}
        onSelect={key => {
          setAlbumFilter(key);
          setShowFilterSheet(false);
        }}>
        {nbOfUserAlbums > 0 ? (
          <MenuCard style={styles.excludedCard}>
            <MenuRow
              icon={showExcludedAlbums ? 'eye-outline' : 'eye-off-outline'}
              iconActive={showExcludedAlbums}
              title="Voir les albums ignorés"
              subtitle="Albums que vous avez choisi de ne pas collectionner"
              isLast={true}
              onPress={onToggleShowExcludedAlbums}
              right={
                <Switch
                  value={showExcludedAlbums}
                  onValueChange={onToggleShowExcludedAlbums}
                  accessibilityLabel="Voir les albums ignorés"
                />
              }
            />
          </MenuCard>
        ) : null}
      </OptionSheet>
    </View>
  );
}

// Icons of the album types sections of the serie
const SerieSectionIcons = {
  Album: 'book-open-variant',
  Intégrale: 'book-multiple',
  Coffret: 'package-variant-closed',
  'Edition spéciale': 'star-four-points-outline',
};

const styles = StyleSheet.create({
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  filterButtonActive: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
  },
  filterText: {
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 4,
  },
  filterExtraIcon: {
    marginLeft: 5,
  },
  emptyFilter: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  emptyFilterText: {
    textAlign: 'center',
    marginBottom: 8,
  },
  excludedCard: {
    marginTop: 12,
  },
  infoRow: {
    flexDirection: 'row',
    marginLeft: -10,
    marginRight: -4,
  },
  cover: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  coverImage: {
    height: 140,
  },
  infoContent: {
    flex: 1,
    marginLeft: 12,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 28,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  ratingValue: {
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 4,
  },
  ratingCount: {
    fontSize: 12,
    marginLeft: 4,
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
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginTop: 10,
    marginBottom: 2,
  },
  authors: {
    fontSize: 14,
  },
  infoFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  infoFooterText: {
    flex: 1,
    marginRight: 4,
  },
  id: {
    fontSize: 11,
    marginTop: 6,
  },
});

export default SerieScreen;
