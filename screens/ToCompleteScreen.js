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
import {FlatList, RefreshControl, Text, View} from 'react-native';
import * as Progress from 'react-native-progress';

import {ErrorMessage} from '../components/ErrorMessage';
import {AlbumGridItem} from '../components/AlbumGridItem';
import {
  albumGridDetailCount,
  serieGridDetailCount,
  ListSearchHeaderHeight,
} from '../components/GridLayout';
import {PresentationToggle} from '../components/PresentationToggle';
import {IconButton} from '../components/IconButton';
import {SearchField} from '../components/SearchField';
import {SegmentedControl} from '../components/SegmentedControl';
import {OfflineMessage} from '../components/OfflineMessage';
import {useAlbumPresentation} from '../hooks/useAlbumPresentation';
import {useCoverPrefetch} from '../hooks/useCoverPrefetch';
import {useConnectivity} from '../hooks/useConnectivity';
import {useRetryLater} from '../hooks/useRetryLater';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {AlbumItem} from '../components/AlbumItem';
import {
  bdovored,
  bdovorlightred,
  AlbumItemHeight,
  CommonStyles,
} from '../styles/CommonStyles';

import {SerieItem} from '../components/SerieItem';
import {AlbumSortSheet} from '../components/AlbumSortSheet';
import {SerieSortModes, SerieSortSheet} from '../components/SerieSortSheet';
import {useListSort} from '../hooks/useListSort';
import {
  getAlbumSortInfo,
  showsAlbumSortValue,
  sortAlbums,
} from '../api/AlbumSort';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';
import SettingsManager from '../api/SettingsManager';

let loadedAlbums = 0;
let loadedSeries = 0;
let albums = [];
let series = [];

// Sort modes of the missing albums (see AlbumSortModes), in the order of the
// menu. The server sends them by descending publication date.
const missingSortModes = ['titre', 'serie', 'parution', 'moyenne'];

// Sort modes of the series to complete (see SerieSortModes), in the order of
// the menu. The server sends them by title. The other criteria are taken from
// the local collection, which has albums of all these series.
const incompleteSortModes = [0, 1, 2, 3, 5, 4];
const defaultSerieSortMode = 0;

function ToCompleteScreen({route, navigation}) {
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
  const [filteredAlbums, setFilteredAlbums] = useState([]);
  const [filteredSeries, setFilteredSeries] = useState([]);
  const [keywords, setKeywords] = useState('');
  const [loading, setLoading] = useState(false);
  const [progressRate, setProgressRate] = useState(0);
  const [scrollPos, setScrollPos] = useState([0, 0]);
  // A new sort shows the beginning of the list (scrollToTop is defined below)
  const albumSort = useListSort(
    'tocomplete.albums',
    missingSortModes,
    'parution',
    () => scrollToTop(),
  );
  const serieSort = useListSort(
    'tocomplete.series',
    incompleteSortModes,
    defaultSerieSortMode,
    () => scrollToTop(),
  );
  const serieSortMode = serieSort.sortMode;
  const serieSortReversed = serieSort.reversed;
  const flatList = useRef();

  useEffect(() => {
    setScrollPos([0, 0]);
  }, [listKey]);

  // Token for which the missing albums were fetched ('fetching' meanwhile)
  const fetchedToken = useRef('');
  // Identifies the last fetch: the results of a fetch superseded by a new one
  // (refresh, reconnection) are ignored, so that they are not added twice
  const fetchRequest = useRef(0);
  // Error of the series of the current fetch: the albums are fetched next,
  // and their success must not hide it
  const seriesError = useRef('');

  const {isConnected} = useConnectivity();
  const wasConnected = useRef(isConnected);

  const collectionGenre = route.params.collectionGenre;

  const refreshDataIfNeeded = (force = false) => {
    if (CollectionManager.isCollectionEmpty()) {
      albums = [];
      series = [];
    }

    if (
      (global.autoSync || force) &&
      fetchedToken.current !== 'fetching' &&
      !global.forceOffline &&
      (fetchedToken.current != global.token ||
        !global.collectionManquantsUpdated)
    ) {
      const savedToken = fetchedToken.current;
      fetchedToken.current = 'fetching';
      APIManager.onConnected(
        navigation,
        () => {
          fetchData();
        },
        () => {
          fetchedToken.current = savedToken;
        },
      );
    }

    applyAlbumsFilters();
    applySeriesFilters();
  };

  // Stable, and always use the current state: the effects and listeners
  // below are created once
  const applyFiltersLatest = useLatestCallback(() => {
    applyAlbumsFilters();
    applySeriesFilters();
  });
  const refreshLatest = useLatestCallback(() => refreshDataIfNeeded());
  const fetchLatest = useLatestCallback(() => fetchData());

  useEffect(() => {
    navigation.setOptions({
      title:
        'Albums manquants' +
        (collectionGenre > 0
          ? ' - ' + CollectionManager.CollectionGenres[collectionGenre][0]
          : ''),
    });

    applyFiltersLatest();
  }, [collectionGenre, navigation, applyFiltersLatest]);

  const applyAlbumsFilters = () => {
    const genre = CollectionManager.CollectionGenres[collectionGenre][0];
    setFilteredAlbums(
      albums.filter(
        album =>
          !CollectionManager.isAlbumExcluded(album) &&
          (collectionGenre == 0
            ? true
            : album.ORIGINE == genre ||
              (album.NOM_GENRE ? album.NOM_GENRE.startsWith(genre) : false)),
      ),
    );
  };

  const applySeriesFilters = () => {
    const genre = CollectionManager.CollectionGenres[collectionGenre][0];
    setFilteredSeries(
      series.filter(
        serie =>
          serie.IS_EXCLU != 1 &&
          (collectionGenre == 0
            ? true
            : serie.ORIGINE == genre ||
              (serie.NOM_GENRE ? serie.NOM_GENRE.startsWith(genre) : false)),
      ),
    );
  };

  useEffect(() => {
    // Make sure data is refreshed when login/token changed
    const willFocusSubscription = navigation.addListener(
      'focus',
      refreshLatest,
    );
    return () => {
      willFocusSubscription();
    };
  }, [navigation, refreshLatest]);

  // Fetch the missing albums as soon as the connection is back
  useEffect(() => {
    if (isConnected && !wasConnected.current) {
      fetchLatest();
    }
    wasConnected.current = isConnected;
  }, [isConnected, fetchLatest]);

  const retryFetchLater = useRetryLater(() => fetchData());
  const fetchData = () => {
    if (global.isConnected) {
      if (global.verbose) {
        Helpers.showToast(
          false,
          'Téléchargement des albums/séries manquants...',
        );
      }
      global.collectionManquantsUpdated = true;
      fetchedToken.current = 'fetching';
      setLoading(true);
      setProgressRate(0);
      setErrortext('');
      setScrollPos([0, 0]);
      fetchSeries(++fetchRequest.current);
    } else if (series.length === 0 && albums.length === 0) {
      if (global.verbose) {
        Helpers.showToast(false, 'Will try to fetch tocomplete again in 2sec.');
      }
      retryFetchLater();
    }
  };

  // Only the results of the current fetch are taken into account
  const ifCurrent = (requestId, callback) => result => {
    if (requestId === fetchRequest.current) {
      callback(result, requestId);
    }
  };

  const fetchSeries = requestId => {
    seriesError.current = '';
    series = [];
    loadedSeries = 0;
    APIManager.fetchSeriesManquants(
      {navigation: navigation},
      ifCurrent(requestId, onSeriesFetched),
    )
      .then()
      .catch(error => console.debug(error));
  };

  const onSeriesFetched = async (result, requestId) => {
    console.debug('series ' + (result.done ? 'done' : 'in progress'));
    console.debug(result.items.length + ' series to complete fetched');
    series.push(...result.items);
    if (result.error) {
      seriesError.current = result.error;
    }
    setErrortext(result.error);
    loadedSeries += result.items.length;

    applySeriesFilters();

    setProgressRate(
      parseFloat(loadedSeries) / parseFloat(result.totalItems ?? 1),
    );

    if (result.done) {
      fetchAlbums(requestId);
    }
  };

  const fetchAlbums = requestId => {
    albums = [];
    loadedAlbums = 0;
    APIManager.fetchAlbumsManquants(
      {navigation: navigation},
      ifCurrent(requestId, onAlbumsFetched),
    )
      .then()
      .catch(error => console.debug(error));
  };

  const onAlbumsFetched = async result => {
    console.debug('albums ' + (result.done ? 'done' : 'in progress'));
    console.debug(result.items.length + ' albums fetched so far');
    albums.push(...result.items);
    const error = result.error || seriesError.current;
    setErrortext(error);
    loadedAlbums += result.items.length;

    applyAlbumsFilters();

    setProgressRate(
      parseFloat(loadedAlbums) / parseFloat(result.totalItems ?? 1),
    );

    if (result.done) {
      setLoading(false);
      // On error, the fetch will be done again next time
      fetchedToken.current = error ? '' : global.token;
      if (error) {
        global.collectionManquantsUpdated = false;
      }
    }
  };

  const onPressCollectionType = selectedIndex => {
    setCollectionType(parseInt(selectedIndex, 10));
    if (scrollPos[parseInt(selectedIndex, 10)]) {
      Helpers.safeScrollToOffset(flatList, {
        offset: scrollPos[parseInt(selectedIndex, 10)],
        animated: false,
      });
    }
  };

  const onSearchChanged = searchText => {
    setKeywords(searchText);
  };

  const scrollToTop = (offset = 40) => {
    Helpers.safeScrollToOffset(flatList, {offset, animated: false});
  };

  const onScrollEvent = event => {
    if (event && event.nativeEvent && event.nativeEvent.contentOffset) {
      const curPos = event.nativeEvent.contentOffset.y;
      setScrollPos(pos => {
        pos.splice(collectionType, 1, curPos);
        return pos;
      });
    }
  };

  // Sorted series, and values of the sort criterion (null when sorted by title)
  const {sortedSeries, serieSortValues} = useMemo(() => {
    const values =
      serieSortMode != defaultSerieSortMode
        ? Helpers.getSerieSortValues(
            CollectionManager.getAlbums(),
            serieSortMode,
            filteredSeries,
          )
        : null;
    return {
      serieSortValues: values,
      sortedSeries: Helpers.sliceSortSeries(
        filteredSeries,
        serieSortMode,
        values,
        serieSortReversed,
      ),
    };
  }, [filteredSeries, serieSortMode, serieSortReversed]);

  // Value of the sort criterion displayed on a serie: none when sorted by title,
  // nor by number of missing albums (already displayed)
  const getSerieSortInfo = useCallback(
    serie =>
      serieSortValues && !Helpers.SerieSortCriteria[serieSortMode]?.fromSerie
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

  const renderItem = useCallback(
    ({item, index}) => {
      if (Helpers.isValid(item)) {
        switch (collectionType) {
          case 0:
            return (
              <SerieItem
                navigation={navigation}
                item={Helpers.toDict(item)}
                index={index}
                showExclude={true}
                gridWidth={gridMode ? itemWidth : undefined}
                sortInfo={getSerieSortInfo(item)}
              />
            );
          case 1:
            return gridMode ? (
              <AlbumGridItem
                navigation={navigation}
                item={Helpers.toDict(item)}
                width={itemWidth}
                showExclude={true}
                sortInfo={getAlbumSortInfo(albumSort.sortMode, item)}
              />
            ) : (
              <AlbumItem
                navigation={navigation}
                item={Helpers.toDict(item)}
                index={index}
                showExclude={true}
                sortInfo={getAlbumSortInfo(albumSort.sortMode, item)}
              />
            );
        }
      }
      return null;
    },
    [
      collectionType,
      gridMode,
      itemWidth,
      navigation,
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

  const sortedAlbums = useMemo(
    () => sortAlbums(filteredAlbums, albumSort.sortMode, albumSort.reversed),
    [filteredAlbums, albumSort.sortMode, albumSort.reversed],
  );
  const listData =
    collectionType === 0
      ? Helpers.filterSeriesWithSearchKeywords(sortedSeries, keywords)
      : Helpers.filterAlbumsWithSearchKeywords(sortedAlbums, keywords);
  const coverPrefetch = useCoverPrefetch(listData, collectionType, gridMode);

  const keyExtractor = useCallback(
    (item, index) =>
      String(
        Helpers.isValid(item)
          ? collectionType === 0
            ? item.ID_SERIE
            : Helpers.getAlbumUID(item)
          : index,
      ),
    [collectionType],
  );

  const getItemLayout = useCallback(
    (data, index) => ({
      length: AlbumItemHeight,
      offset: 40 + AlbumItemHeight * index,
      index,
    }),
    [],
  );

  return (
    <View style={CommonStyles.screenStyle} onLayout={onLayout}>
      <View style={CommonStyles.toolbarStyle}>
        <SegmentedControl
          style={{flex: 1}}
          onPress={onPressCollectionType}
          selectedIndex={collectionType}
          segments={[
            Helpers.pluralWord(
              isConnected ? filteredSeries.length : 0,
              'série',
            ),
            Helpers.pluralWord(
              isConnected ? filteredAlbums.length : 0,
              'album',
            ),
          ]}
        />
        {!isConnected ? null : collectionType === 0 ? (
          <IconButton
            icon="sort"
            active={!serieSort.isDefault}
            onPress={() => serieSort.setShowSortSheet(true)}
            accessibilityLabel="Trier les séries"
          />
        ) : (
          <IconButton
            icon="sort"
            active={!albumSort.isDefault}
            onPress={() => albumSort.setShowSortSheet(true)}
            accessibilityLabel="Trier"
          />
        )}
        <PresentationToggle gridMode={gridMode} onPress={togglePresentation} />
        {!global.autoSync &&
        (!global.collectionManquantsUpdated || albums.length === 0) ? (
          <IconButton
            icon="refresh"
            onPress={() => refreshDataIfNeeded(true)}
            accessibilityLabel="Synchroniser"
          />
        ) : null}
      </View>
      <View style={{marginLeft: 1}}>
        {loading ? (
          <Progress.Bar
            animated={false}
            progress={progressRate}
            width={null}
            color={CommonStyles.progressBarStyle.color}
            style={CommonStyles.progressBarStyle}
          />
        ) : null}
        <ErrorMessage
          text={errortext}
          onRetry={() => refreshDataIfNeeded(true)}
          style={{marginTop: 0, marginBottom: 5}}
        />
      </View>
      {isConnected ? (
        !loading && CollectionManager.isCollectionEmpty() ? (
          <View
            style={[
              CommonStyles.screenStyle,
              {alignItems: 'center', height: '50%', flexDirection: 'column'},
            ]}>
            <View style={{flex: 1}} />
            <Text style={CommonStyles.defaultText}>
              Aucun album
              {CollectionManager.CollectionGenres[collectionGenre][1]} dans la
              collection.{'\n'}
            </Text>
            <Text style={CommonStyles.defaultText}>
              Ajoutez vos albums via les onglets Actualité, Recherche
            </Text>
            <Text style={CommonStyles.defaultText}>
              ou le scanner de codes-barres.
            </Text>
            <View style={{flex: 1}} />
          </View>
        ) : (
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
            renderItem={renderItem}
            ItemSeparatorComponent={
              gridMode ? undefined : Helpers.renderSeparator
            }
            getItemLayout={gridMode ? gridItemLayout : getItemLayout}
            refreshControl={
              <RefreshControl
                colors={[
                  bdovorlightred,
                  global.isDarkMode ? bdovorlightred : bdovored,
                ]}
                tintColor={global.isDarkMode ? bdovorlightred : bdovored}
                refreshing={loading}
                onRefresh={fetchData}
              />
            }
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
                      ? 'Rechercher dans les séries incomplètes...'
                      : 'Rechercher dans les albums manquants...'
                  }
                  onChangeText={onSearchChanged}
                  onClear={() => {
                    onSearchChanged('');
                    scrollToTop();
                  }}
                  value={keywords}
                />
              </View>
            }
          />
        )
      ) : (
        <OfflineMessage
          title="Indisponible hors connexion"
          navigation={navigation}
          onRetry={() => SettingsManager.getConnectionStatus()}
        />
      )}
      <AlbumSortSheet modes={missingSortModes} sort={albumSort} />
      <SerieSortSheet modes={incompleteSortModes} sort={serieSort} />
    </View>
  );
}

export default ToCompleteScreen;
