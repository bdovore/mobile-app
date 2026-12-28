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
  FlatList,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {ErrorMessage} from '../components/ErrorMessage';
import {PresentationToggle} from '../components/PresentationToggle';
import {ProgressBar} from '../components/ProgressBar';
import {useAlbumPresentation} from '../hooks/useAlbumPresentation';
import {useCoverPrefetch} from '../hooks/useCoverPrefetch';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {useReturnToItem} from '../hooks/useReturnToItem';
import {AlbumGridItem} from '../components/AlbumGridItem';
import {
  albumGridDetailCount,
  serieGridDetailCount,
  ListSearchHeaderHeight,
} from '../components/GridLayout';
import {AlbumItem} from '../components/AlbumItem';
import {
  bdovored,
  bdovorlightred,
  AlbumItemHeight,
  CommonStyles,
} from '../styles/CommonStyles';
import {IconButton} from '../components/IconButton';
import {OptionSheet} from '../components/MenuSheet';
import {AlbumSortSheet} from '../components/AlbumSortSheet';
import {SerieSortModes, SerieSortSheet} from '../components/SerieSortSheet';
import {useListSort} from '../hooks/useListSort';
import {useSavedListState} from '../hooks/useSavedListState';
import {
  AlbumSortModes,
  getAlbumSortInfo,
  showsAlbumSortValue,
  sortAlbums,
} from '../api/AlbumSort';
import {
  buildListIndex,
  getIndexLetter,
  getLetterAt,
  getYearLabel,
} from '../api/AlphabetIndex';
import {AlphabetIndexWheel} from '../components/AlphabetIndexWheel';
import {SearchField} from '../components/SearchField';
import {SegmentedControl} from '../components/SegmentedControl';
import {OfflineBanner} from '../components/OfflineBanner';
import {Icon} from '../components/Icon';
import {SerieItem} from '../components/SerieItem';
import * as APIManager from '../api/APIManager';
import * as AuthManager from '../api/AuthManager';
import * as Helpers from '../api/Helpers';
import {ScannerParams} from '../routes/ScreenIds';
import CollectionManager from '../api/CollectionManager';

// Sort modes of the albums (see AlbumSortModes), in the order of the menu
const albumSortModes = ['titre', 'serie', 'ajout', 'achat', 'note'];
const defaultAlbumSortMode = 'ajout';

const defaultSerieSortMode = 0;

// Sort modes of the series (see SerieSortModes), in the order of the menu
const serieSortModes = [0, 1, 2, 3, 4];

// Filters of the series and of the albums: label and icon in the menu (the
// album icons are the ones of the album markers)
const serieFilterModes = {
  0: {label: 'Toutes', icon: 'filter-off-outline'},
  1: {label: 'Complètes', icon: 'check-all'},
  2: {label: 'Incomplètes', icon: 'puzzle-outline'},
  3: {label: 'One shot', icon: 'numeric-1-box-outline'},
  4: {label: 'Terminées', icon: 'flag-checkered'},
  5: {label: 'En cours', icon: 'progress-clock'},
  6: {label: 'Interrompues', icon: 'pause-circle-outline'},
};

const filterModes = {
  0: {label: 'Tous', icon: 'filter-off-outline'},
  1: {label: 'Non lus', icon: 'book-outline'},
  2: {label: 'Prêtés', icon: 'handshake'},
  3: {label: 'Numériques', icon: 'devices'},
};

// Minimum number of items of a list to display its alphabetical index
const MinIndexedItems = 50;

// The menu gives the filter modes as strings
const isSameFilter = (mode1, mode2) => String(mode1) === String(mode2);

// Placeholders of the search field, by filter: the name of the collection is
// inserted between 'mes' and the filter ('Rechercher dans mes mangas non lus...')
const albumSearchFilters = {
  1: ' non lus',
  2: ' prêtés',
  3: ' numériques',
};

const serieSearchFilters = {
  1: ' complètes',
  2: ' incomplètes',
  3: ' one shot',
  4: ' terminées',
  5: ' en cours',
  6: ' interrompues',
};

const getSearchPlaceholder = (name, filter = '') =>
  `Rechercher dans mes${name}${filter}...`;

let cachedToken = '';
let loadingSteps = 0;
let loadTime = 0;
let loadedItems = 0;

function CollectionScreen({route, navigation}) {
  const {
    gridMode,
    numColumns,
    itemWidth,
    listKey,
    onLayout,
    togglePresentation,
    getGridItemLayout,
    getListTuning,
  } = useAlbumPresentation();

  const [collectionType, setCollectionType] = useState(0); // 0: Series, 1: Albums
  const [errortext, setErrortext] = useState('');
  const [filteredAlbums, setFilteredAlbums] = useState(null);
  const [filteredSeries, setFilteredSeries] = useState(null);
  // Filters of the albums and of the series (see filterModes and
  // serieFilterModes), restored at the next launch
  const [filterMode, changeFilterMode] = useSavedListState(
    'listFilters',
    'collection.albums',
    0,
    {isValid: mode => mode in filterModes, isSame: isSameFilter},
  );
  const setFilterMode = mode => changeFilterMode(() => mode);
  const [keywords, setKeywords] = useState('');
  const [loading, setLoading] = useState(false);
  const [progressRate, setProgressRate] = useState(0);
  const [scrollPos, setScrollPos] = useState([40, 40]);
  const [serieFilterMode, changeSerieFilterMode] = useSavedListState(
    'listFilters',
    'collection.series',
    0,
    {isValid: mode => mode in serieFilterModes, isSame: isSameFilter},
  );
  const setSerieFilterMode = mode => changeSerieFilterMode(() => mode);
  const [showFilterChooser, setShowFilterChooser] = useState(false);
  const [showSerieFilterChooser, setShowSerieFilterChooser] = useState(false);
  const [serieSortValues, setSerieSortValues] = useState(null); // ID_SERIE => value of the sort criterion
  const [toggleElement, setToggleElement] = useState(0);
  const flatList = useRef();
  // A new sort shows the beginning of the list
  const scrollToTop = () =>
    Helpers.safeScrollToOffset(flatList, {offset: 40, animated: false});
  const albumSort = useListSort(
    'collection.albums',
    albumSortModes,
    defaultAlbumSortMode,
    scrollToTop,
  );
  const serieSort = useListSort(
    'collection.series',
    serieSortModes,
    defaultSerieSortMode,
    scrollToTop,
  );
  const serieSortMode = serieSort.sortMode; // see serieSortModes
  const collectionRequest = useRef(0);
  const stateRefKeywords = useRef();
  stateRefKeywords.current = keywords;

  const collectionGenre = route.params.collectionGenre;

  // Stable: used by the list rows
  const toggle = useCallback(() => {
    setToggleElement(value => value + 1);
  }, []);

  // Stable, and always use the current state: the navigation listener and the
  // collection fetch callbacks outlive the render that created them (with a
  // stale state, the loading guard would let two syncs run at once)
  const refreshLatest = useLatestCallback(() => refreshDataIfNeeded());
  const applyFiltersLatest = useLatestCallback(() => applyFilters());

  const refreshDataIfNeeded = (force = false) => {
    if (
      (force || global.autoSync) &&
      !global.forceOffline &&
      cachedToken !== 'fetching' &&
      (cachedToken != global.token ||
        global.localTimestamp != global.serverTimestamp ||
        !global.collectionFetched)
    ) {
      const savedCachedToken = cachedToken;
      APIManager.onConnected(
        navigation,
        () => {
          cachedToken = 'fetching';
          // An empty local collection is also fetched again: cheap when the
          // collection is really empty, and it recovers from a local database
          // that was reset without the sync state being reset
          if (
            global.localTimestamp != global.serverTimestamp ||
            !global.collectionFetched ||
            (CollectionManager.isCollectionEmpty() &&
              CollectionManager.numberOfWishAlbums() === 0)
          ) {
            fetchData();
          } else {
            cachedToken = global.token;
          }
        },
        () => {
          cachedToken = savedCachedToken;
        },
      );
    }
  };

  // The server collection was changed elsewhere during a sync: another one is
  // done once the first one is over
  const syncDone = useRef(false);
  useEffect(() => {
    if (!loading && syncDone.current) {
      syncDone.current = false;
      if (global.localTimestamp != global.serverTimestamp) {
        refreshLatest();
      }
    }
  }, [loading, refreshLatest]);

  // The server collection changed outside the app (e.g. from the website)
  useEffect(
    () => AuthManager.addCollectionChangeListener(() => refreshLatest()),
    [refreshLatest],
  );

  useEffect(() => {
    // Make sure data is refreshed when login/token changed
    const willFocusSubscription = navigation.addListener('focus', () => {
      refreshLatest();
      applyFiltersLatest();
      toggle();
    });
    return willFocusSubscription;
  }, [navigation, refreshLatest, applyFiltersLatest, toggle]);

  useEffect(() => {
    navigation.setOptions({
      title:
        collectionGenre == 0
          ? 'Ma collection'
          : 'Mes ' + CollectionManager.CollectionGenres[collectionGenre][0],
    });
    applyFiltersLatest();
    setScrollPos([40, 40]);
    Helpers.safeScrollToOffset(flatList, {offset: 40, animated: false});
  }, [collectionGenre, navigation, applyFiltersLatest]);

  useEffect(() => {
    applyFiltersLatest();
  }, [
    applyFiltersLatest,
    collectionType,
    filterMode,
    serieFilterMode,
    albumSort.sortMode,
    albumSort.reversed,
    serieSortMode,
    serieSort.reversed,
    keywords,
    toggleElement,
  ]);

  useEffect(() => {
    setScrollPos([40, 40]);
  }, [listKey]);

  const filterCollection = (collection, mode) => {
    const lowerSearchText = Helpers.lowerCaseNoAccentuatedChars(
      stateRefKeywords.current,
    );

    return collection.filter(item => {
      // Search for keywords if provided
      if (lowerSearchText !== '') {
        // search text in lowercase title without taking accents
        if (
          (mode == 1
            ? !Helpers.lowerCaseNoAccentuatedChars(item.TITRE_TOME).includes(
                lowerSearchText,
              )
            : true) &&
          !Helpers.lowerCaseNoAccentuatedChars(item.NOM_SERIE).includes(
            lowerSearchText,
          )
        ) {
          return false;
        }
      }
      if (mode == 0) {
        // Filter serie according there completeness status and requested filter mode
        const fMode = parseInt(serieFilterMode, 10);
        if (fMode > 0) {
          const isComplete = CollectionManager.isSerieComplete(item.ID_SERIE);
          const flagStatus = item.LIB_FLG_FINI_SERIE;
          switch (fMode) {
            case 1:
              return isComplete;
            case 2:
              return !isComplete;
            case 3:
              return flagStatus === 'One Shot';
            case 4:
              return flagStatus === 'Fini';
            case 5:
              return flagStatus === 'En cours';
            case 6:
              return flagStatus === 'Interrompue';
            default:
              return false;
          }
        }
      } else {
        // For albums, check the status of selected filter modes
        switch (parseInt(filterMode, 10)) {
          case 1:
            return item.FLG_LU === 'N';
          case 2:
            return item.FLG_PRET === 'O';
          case 3:
            return item.FLG_NUM === 'O';
        }
      }
      return true;
    });
  };

  // Values of the serie sort criterion, computed from all the albums: kept
  // while the collection does not change (e.g. while typing a search). A
  // change made from a row or from another screen bumps toggleElement (focus);
  // a download changes the number of albums.
  const serieSortValuesCache = useRef(null);
  const getCachedSerieSortValues = () => {
    const key = [
      serieSortMode,
      toggleElement,
      CollectionManager.numberOfAlbums(),
    ].join('|');
    if (serieSortValuesCache.current?.key !== key) {
      serieSortValuesCache.current = {
        key,
        values: Helpers.getSerieSortValues(
          CollectionManager.getAlbums(),
          serieSortMode,
        ),
      };
    }
    return serieSortValuesCache.current.values;
  };

  const applyFilters = () => {
    if (
      stateRefKeywords.current === '' &&
      collectionGenre == 0 &&
      filterMode == 0
    ) {
      setFilteredAlbums(
        sortAlbums(
          CollectionManager.getAlbums(),
          albumSort.sortMode,
          albumSort.reversed,
        ),
      );
    } else {
      const albums = filterCollection(
        CollectionManager.getAlbums(collectionGenre),
        1,
      );
      setFilteredAlbums(
        sortAlbums(albums, albumSort.sortMode, albumSort.reversed),
      );
    }

    // The series are always sorted: the local database keeps them in their
    // order of insertion (a serie added from the app is at the end)
    const series =
      stateRefKeywords.current === '' &&
      collectionGenre == 0 &&
      serieFilterMode == 0
        ? CollectionManager.getSeries()
        : filterCollection(CollectionManager.getSeries(collectionGenre), 0);
    const sortValues =
      serieSortMode != defaultSerieSortMode ? getCachedSerieSortValues() : null;
    setSerieSortValues(sortValues);
    setFilteredSeries(
      Helpers.sliceSortSeries(
        series,
        serieSortMode,
        sortValues,
        serieSort.reversed,
      ),
    );
  };

  const fetchData = () => {
    if (!loading && global.isConnected) {
      setKeywords('');
      setLoading(true);
      setErrortext('');
      setFilteredSeries(null);
      setFilteredAlbums(null);
      setProgressRate(0);
      setScrollPos([0, 0]);
      loadedItems = 0;
      loadingSteps = 3;
      loadTime = Date.now();
      const requestId = ++collectionRequest.current;
      CollectionManager.fetchCollection(navigation, (result, type) => {
        if (requestId === collectionRequest.current) {
          onFetchCollection(result, type);
        }
      });
      if (global.verbose) {
        Helpers.showToast(false, 'Téléchargement de la collection...');
      }
    }
  };

  const onFetchCollection = (result, type) => {
    setErrortext(result.error);
    if (result.error) {
      // The sync is aborted on error (the local collection is kept)
      loadingSteps = 0;
      cachedToken = null;
      setLoading(false);
      Helpers.showToast(
        true,
        'Erreur lors de la synchronisation de la collection.',
        result.error,
      );
      return;
    }

    if (result.items) {
      loadedItems += parseFloat(result.items.length);
    }

    switch (type) {
      case 0:
        let nbTotalSeries = result.totalItems ?? result.items.length;
        setProgressRate(loadedItems / (nbTotalSeries ?? 1));
        applyFiltersLatest();
        break;
      case 1:
        let nbTotalAlbums = result.totalItems ?? result.items.length;
        setProgressRate(loadedItems / (nbTotalAlbums ?? 1));
        applyFiltersLatest();
        break;
      case 2:
        break;
    }

    if (loadedItems == result.totalItems) {
      loadedItems = 0;
    }
    loadingSteps -= result.done ? 1 : 0;
    setLoading(loadingSteps > 0);
    if (loadingSteps === 0) {
      const millis = Date.now() - loadTime;
      console.debug('Collection loaded in ' + millis / 1000 + ' seconds');
      cachedToken = global.token;
      syncDone.current = true;
      if (global.verbose) {
        Helpers.showToast(
          false,
          'Collection téléchargée en ' +
            Helpers.pluralWord(Math.round(millis / 1000.0), 'seconde'),
        );
      }
    }
  };

  const onPressCollectionType = selectedIndex => {
    setCollectionType(parseInt(selectedIndex, 10));
    Helpers.safeScrollToOffset(flatList, {
      offset: scrollPos[parseInt(selectedIndex, 10)],
      animated: false,
    });
  };

  const onSerieFilterModePress = () => {
    setShowSerieFilterChooser(true);
  };

  const onFilterModePress = () => {
    setShowFilterChooser(true);
  };

  const onSearchChanged = searchText => {
    setKeywords(searchText);
  };

  // Value of the sort criterion displayed on a serie (null when sorted by title)
  const getSerieSortInfo = useCallback(
    serie =>
      serieSortValues
        ? {
            icon: SerieSortModes[serieSortMode]?.icon,
            label: Helpers.getSerieSortLabel(
              serieSortValues,
              serie,
              serieSortMode,
            ),
          }
        : null,
    [serieSortMode, serieSortValues],
  );

  // Albums or series shown, in their order: their sheets go from one to the other
  const getShownItems = useLatestCallback(() => listData);
  useReturnToItem(navigation, flatList, getShownItems, {numColumns});

  const renderItem = useCallback(
    ({item, index}) => {
      if (Helpers.isValid(item)) {
        switch (collectionType) {
          case 0:
            return (
              <SerieItem
                getSiblings={getShownItems}
                navigation={navigation}
                item={Helpers.toDict(item)}
                index={index}
                collectionMode={true}
                sortInfo={getSerieSortInfo(item)}
              />
            );
          case 1:
            return (
              <AlbumItem
                navigation={navigation}
                getSiblings={getShownItems}
                item={Helpers.toDict(item)}
                index={index}
                collectionMode={true}
                sortInfo={getAlbumSortInfo(albumSort.sortMode, item)}
                refreshCallback={toggle}
              />
            );
        }
      }
      return null;
    },
    [
      getShownItems,
      collectionType,
      navigation,
      toggle,
      getSerieSortInfo,
      albumSort.sortMode,
    ],
  );

  const renderGridItem = useCallback(
    ({item, index}) => {
      if (!Helpers.isValid(item)) {
        return null;
      }
      const props = {navigation, item: Helpers.toDict(item)};
      return collectionType === 0 ? (
        <SerieItem
          getSiblings={getShownItems}
          {...props}
          index={index}
          collectionMode={true}
          gridWidth={itemWidth}
          sortInfo={getSerieSortInfo(item)}
        />
      ) : (
        <AlbumGridItem
          {...props}
          getSiblings={getShownItems}
          width={itemWidth}
          showMarkers={false}
          sortInfo={getAlbumSortInfo(albumSort.sortMode, item)}
          refreshCallback={toggle}
        />
      );
    },
    [
      getShownItems,
      collectionType,
      navigation,
      itemWidth,
      toggle,
      getSerieSortInfo,
      albumSort.sortMode,
    ],
  );

  // The value of the album sort criterion takes a detail line
  const gridDetails =
    collectionType === 0
      ? serieGridDetailCount()
      : albumGridDetailCount(showsAlbumSortValue(albumSort.sortMode));
  const gridItemLayout = useMemo(
    () => getGridItemLayout(gridDetails, ListSearchHeaderHeight),
    [getGridItemLayout, gridDetails],
  );

  const listData =
    collectionType === 0
      ? filteredSeries
        ? filteredSeries
        : CollectionManager.getSeries()
      : filteredAlbums
      ? filteredAlbums
      : CollectionManager.getAlbums();
  const coverPrefetch = useCoverPrefetch(listData, collectionType, gridMode);

  const getItemLayout = useCallback(
    (data, index) => ({
      length: AlbumItemHeight,
      offset: 40 + AlbumItemHeight * index,
      index,
    }),
    [],
  );

  // Index of the long lists, without search: label of an item (first letter
  // of its name for the sorts by name, year for the sorts by date, stars for
  // the sorts by rating), null when the sort has no index
  const indexLabelOf = useMemo(() => {
    if (collectionType === 0) {
      const serieMode = SerieSortModes[serieSortMode];
      if (String(serieSortMode) === String(defaultSerieSortMode)) {
        return serie => getIndexLetter(Helpers.titleSortKey(serie.NOM_SERIE));
      }
      if (!serieSortValues || !(serieMode?.alphabetical || serieMode?.byDate)) {
        return null;
      }
      const valueOf = serie =>
        serieSortValues.get(parseInt(serie.ID_SERIE, 10));
      return serieMode.byDate
        ? serie => getYearLabel(valueOf(serie))
        : serie => getIndexLetter(valueOf(serie));
    }
    const albumMode = AlbumSortModes[albumSort.sortMode];
    if (albumMode?.indexKey) {
      return album => getIndexLetter(albumMode.indexKey(album));
    }
    return albumMode?.indexLabel ?? null;
  }, [collectionType, serieSortMode, serieSortValues, albumSort.sortMode]);
  const indexPositions = useMemo(
    () =>
      indexLabelOf && keywords === '' && listData.length >= MinIndexedItems
        ? buildListIndex(listData, item =>
            Helpers.isValid(item) ? indexLabelOf(item) : null,
          )
        : new Map(),
    [indexLabelOf, keywords, listData],
  );
  // A single label would not help to go through the list
  const showIndex = indexPositions.size > 1;
  // What the index wheel goes through, for the screen readers
  const indexWheelLabel =
    collectionType === 0
      ? SerieSortModes[serieSortMode]?.byDate
        ? 'Index des années'
        : 'Index alphabétique'
      : AlbumSortModes[albumSort.sortMode]?.indexKey
      ? 'Index alphabétique'
      : /note|moyenne/.test(albumSort.sortMode)
      ? 'Index des notes'
      : 'Index des années';

  // Letters of the index wheel: the ones with items, in the order of the list
  const indexLetters = useMemo(
    () => [...indexPositions.keys()],
    [indexPositions],
  );
  const indexWheel = useRef(null);
  // Letter of the items at the top of the list for a scroll offset
  const indexLetterAt = useCallback(
    offset => {
      const first = (gridMode ? gridItemLayout : getItemLayout)(null, 0);
      const row = Math.max(
        0,
        Math.floor((offset - first.offset + 1) / first.length),
      );
      return getLetterAt(indexPositions, gridMode ? row * numColumns : row);
    },
    [gridMode, gridItemLayout, getItemLayout, indexPositions, numColumns],
  );
  // Shows the first item of the letter at the top of the list
  const onIndexLetter = letter => {
    const position = indexPositions.get(letter);
    if (position === undefined) {
      return;
    }
    const layout = gridMode
      ? gridItemLayout(null, Math.floor(position / numColumns))
      : getItemLayout(null, position);
    Helpers.safeScrollToOffset(flatList, {
      offset: layout.offset,
      animated: false,
    });
  };

  const keyExtractor = useCallback(
    (item, index) =>
      String(
        Helpers.isValid(item)
          ? collectionType === 0
            ? parseInt(item.ID_SERIE, 10)
            : Helpers.getAlbumUID(item)
          : index,
      ),
    [collectionType],
  );

  const onScrollEvent = event => {
    if (event && event.nativeEvent && event.nativeEvent.contentOffset) {
      const curPos = event.nativeEvent.contentOffset.y;
      indexWheel.current?.onScroll({
        offset: curPos,
        contentHeight: event.nativeEvent.contentSize?.height ?? 0,
        viewHeight: event.nativeEvent.layoutMeasurement?.height ?? 0,
      });
      setScrollPos(pos => {
        pos.splice(collectionType, 1, curPos);
        return pos;
      });
    }
  };

  const refreshControl = (
    <RefreshControl
      colors={[bdovorlightred, global.isDarkMode ? bdovorlightred : bdovored]}
      tintColor={global.isDarkMode ? bdovorlightred : bdovored}
      refreshing={loading}
      onRefresh={fetchData}
    />
  );

  return (
    <View style={CommonStyles.screenStyle}>
      <OfflineBanner navigation={navigation} />

      <View style={CommonStyles.toolbarStyle}>
        <SegmentedControl
          style={{flex: 1}}
          onPress={onPressCollectionType}
          selectedIndex={collectionType}
          segments={[
            Helpers.pluralWord(
              CollectionManager.numberOfSeries(collectionGenre),
              'série',
            ),
            Helpers.pluralWord(
              CollectionManager.numberOfAlbums(collectionGenre),
              'album',
            ),
          ]}
        />
        {CollectionManager.isCollectionEmpty() ? null : collectionType === 0 ? (
          <>
            <IconButton
              icon="sort"
              active={!serieSort.isDefault}
              onPress={() => serieSort.setShowSortSheet(true)}
              accessibilityLabel="Trier les séries"
            />
            <IconButton
              icon="filter-variant"
              active={serieFilterMode != 0}
              onPress={onSerieFilterModePress}
              accessibilityLabel="Filtrer les séries"
            />
          </>
        ) : (
          <>
            <IconButton
              icon="sort"
              active={!albumSort.isDefault}
              onPress={() => albumSort.setShowSortSheet(true)}
              accessibilityLabel="Trier"
            />
            <IconButton
              icon="filter-variant"
              active={filterMode != 0}
              onPress={onFilterModePress}
              accessibilityLabel="Filtrer les albums"
            />
          </>
        )}
        <PresentationToggle gridMode={gridMode} onPress={togglePresentation} />
        {!global.autoSync && global.serverTimestamp != global.localTimestamp ? (
          <IconButton
            icon="refresh"
            onPress={() => refreshDataIfNeeded(true)}
            accessibilityLabel="Synchroniser"
          />
        ) : null}
      </View>
      <ErrorMessage
        text={errortext}
        onRetry={() => refreshDataIfNeeded(true)}
      />
      {loading ? <ProgressBar progress={progressRate} /> : null}
      {!loading && CollectionManager.isCollectionEmpty() ? (
        // Scrollable to allow a manual sync (pull to refresh) when empty
        <ScrollView
          style={{flex: 1}}
          contentContainerStyle={{flexGrow: 1}}
          refreshControl={refreshControl}>
          <View
            style={[
              CommonStyles.screenStyle,
              {flex: 1, flexDirection: 'column'},
            ]}>
            <View style={{flex: 1}} />
            <Text style={[CommonStyles.defaultText, CommonStyles.center]}>
              Aucun album
              {CollectionManager.CollectionGenres[collectionGenre][1]} dans la
              collection.{'\n'}
            </Text>
            <View style={{flexDirection: 'row', alignSelf: 'center'}}>
              <Text
                style={[
                  CommonStyles.defaultText,
                  CommonStyles.center,
                  {textAlign: 'center'},
                ]}>
                <Text style={CommonStyles.defaultText}>
                  Ajoutez vos albums via les onglets{'\n'}
                </Text>
                <Text
                  style={CommonStyles.linkText}
                  onPress={() => navigation.navigate('Actualité')}>
                  Actualité
                </Text>
                <Text style={CommonStyles.defaultText}> et </Text>
                <Text
                  style={CommonStyles.linkText}
                  onPress={() => navigation.navigate('Rechercher')}>
                  Rechercher
                </Text>
                <Text style={CommonStyles.defaultText}>.{'\n'}</Text>
              </Text>
            </View>
            <Text style={[CommonStyles.defaultText, CommonStyles.center]}>
              Le mode ajout automatique du scanner{'\n'}
              de codes-barres vous permet de référencer{'\n'}
              rapidement votre collection.
            </Text>
            <TouchableOpacity
              onPress={() => {
                if (global.isConnected) {
                  navigation.navigate('Rechercher', ScannerParams);
                }
              }}
              title="Search"
              style={{
                marginLeft: 5,
                marginRight: 8,
                marginVertical: 0,
                alignSelf: 'center',
              }}>
              <Icon
                name="barcode-scan"
                size={42}
                color={CommonStyles.iconStyle.color}
              />
            </TouchableOpacity>
            <View style={{flex: 1}} />
          </View>
          <View style={{flex: 1}} />
        </ScrollView>
      ) : (
        <View style={{flex: 1, marginTop: 0}} onLayout={onLayout}>
          {
            <FlatList
              key={`${collectionType}-${listKey}`}
              numColumns={numColumns}
              ref={flatList}
              initialNumToRender={6}
              maxToRenderPerBatch={10}
              windowSize={10}
              {...getListTuning(gridDetails)}
              data={listData}
              {...coverPrefetch}
              keyExtractor={keyExtractor}
              renderItem={gridMode ? renderGridItem : renderItem}
              extraData={toggleElement}
              ItemSeparatorComponent={
                gridMode ? undefined : Helpers.renderSeparator
              }
              getItemLayout={gridMode ? gridItemLayout : getItemLayout}
              // The handle of the index shows the position in the list
              showsVerticalScrollIndicator={!showIndex}
              refreshControl={refreshControl}
              onScroll={onScrollEvent}
              ListHeaderComponent={
                <View
                  style={[
                    CommonStyles.listSearchHeaderStyle,
                    {height: ListSearchHeaderHeight},
                  ]}>
                  <SearchField
                    placeholder={
                      collectionType === 0
                        ? getSearchPlaceholder(
                            CollectionManager.CollectionGenres[
                              collectionGenre
                            ][3],
                            serieSearchFilters[serieFilterMode],
                          )
                        : getSearchPlaceholder(
                            CollectionManager.CollectionGenres[
                              collectionGenre
                            ][2],
                            albumSearchFilters[filterMode],
                          )
                    }
                    onChangeText={onSearchChanged}
                    onClear={() => setKeywords('')}
                    value={keywords}
                  />
                </View>
              }
            />
          }
          {showIndex ? (
            <AlphabetIndexWheel
              ref={indexWheel}
              accessibilityLabel={indexWheelLabel}
              letters={indexLetters}
              letterAt={indexLetterAt}
              onSelect={onIndexLetter}
              top={ListSearchHeaderHeight}
            />
          ) : null}
        </View>
      )}

      {/* Serie filter chooser */}
      <OptionSheet
        isVisible={showSerieFilterChooser}
        visibleSetter={setShowSerieFilterChooser}
        title="Filtrer les séries"
        options={Object.entries(serieFilterModes).map(([mode, filter]) => ({
          key: mode,
          ...filter,
        }))}
        selectedKey={serieFilterMode}
        onSelect={mode => {
          setSerieFilterMode(mode);
          setShowSerieFilterChooser(false);
        }}
      />

      {/* Filter chooser */}
      <OptionSheet
        isVisible={showFilterChooser}
        visibleSetter={setShowFilterChooser}
        title="Filtrer les albums"
        options={Object.entries(filterModes).map(([mode, filter]) => ({
          key: mode,
          ...filter,
        }))}
        selectedKey={filterMode}
        onSelect={mode => {
          setFilterMode(mode);
          setShowFilterChooser(false);
        }}
      />

      {/* Album sort chooser */}
      <AlbumSortSheet modes={albumSortModes} sort={albumSort} />

      {/* Serie sort chooser */}
      <SerieSortSheet modes={serieSortModes} sort={serieSort} />
    </View>
  );
}

export default CollectionScreen;
