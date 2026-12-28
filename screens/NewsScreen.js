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
import {FlatList, RefreshControl, View} from 'react-native';

import {ErrorMessage} from '../components/ErrorMessage';
import {AlbumGridItem} from '../components/AlbumGridItem';
import {
  albumGridDetailCount,
  ListSearchHeaderHeight,
} from '../components/GridLayout';
import {PresentationToggle} from '../components/PresentationToggle';
import {IconButton} from '../components/IconButton';
import {SearchField} from '../components/SearchField';
import {SegmentedControl} from '../components/SegmentedControl';
import {useAlbumPresentation} from '../hooks/useAlbumPresentation';
import {useCoverPrefetch} from '../hooks/useCoverPrefetch';
import {useConnectivity} from '../hooks/useConnectivity';
import {useRetryLater} from '../hooks/useRetryLater';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {useIndexWheel} from '../hooks/useIndexWheel';
import {useReturnToItem} from '../hooks/useReturnToItem';
import {OfflineMessage} from '../components/OfflineMessage';
import SettingsManager from '../api/SettingsManager';
import {AlbumItem} from '../components/AlbumItem';
import {
  bdovored,
  bdovorlightred,
  AlbumItemHeight,
  CommonStyles,
} from '../styles/CommonStyles';

import {useUndone} from '../components/UndoToast';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';
import {AlbumSortSheet} from '../components/AlbumSortSheet';
import {useListSort} from '../hooks/useListSort';
import {getAlbumIndex, sortAlbums} from '../api/AlbumSort';

const newsModeMap = {
  0: '',
  1: 'BD',
  2: 'Mangas',
  3: 'Comics',
};

// Sort modes of each tab (see AlbumSortModes), in the order of the menu
const newsSortModes = {
  0: ['titre', 'serie', 'parution', 'moyenne'], // My news
  1: ['titre', 'serie', 'parution', 'moyenne', 'popularite'], // Trends
  2: ['titre', 'serie', 'parution'], // Forthcoming albums
};

// Default sort mode of each tab: the trends keep the order of the server
const newsDefaultSortModes = {0: 'parution', 1: 'popularite', 2: 'parution'};

// The forthcoming albums are not published yet
const forthcomingOrders = {
  parution: [
    {label: "Les plus lointains d'abord", icon: 'sort-clock-ascending'},
    {label: "Les plus proches d'abord", icon: 'sort-clock-descending'},
  ],
};

function NewsScreen({route, navigation}) {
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

  const [collectionGenre, setCollectionGenre] = useState(1);
  // Error and loading state of each tab (my news, trends, forthcoming): the
  // three lists are fetched at once, and one must not hide the state of another
  const [errors, setErrors] = useState(['', '', '']);
  const [forthcomingAlbums, setForthcomingAlbums] = useState([]);
  const [keywords, setKeywords] = useState('');
  const [loading, setLoadingTabs] = useState([false, false, false]);
  const [newsMode, setNewsMode] = useState(0);
  const [scrollPos, setScrollPos] = useState([40, 40, 40]);
  const [toggleElement, setToggleElement] = useState(Date.now());
  const [trendAlbums, setTrendAlbums] = useState([]);
  const [userNewsAlbums, setUserNewsAlbums] = useState([]);
  // Sort of each tab
  // Sort of each tab: a new sort shows the beginning of the list (scrollToTop
  // is defined below)
  const useTabSort = tab =>
    useListSort(
      'news.' + tab,
      newsSortModes[tab],
      newsDefaultSortModes[tab],
      () => scrollToTop(),
    );
  const userNewsSort = useTabSort(0);
  const trendSort = useTabSort(1);
  const forthcomingSort = useTabSort(2);
  const currentSort = [userNewsSort, trendSort, forthcomingSort][newsMode];
  const flatList = useRef();
  const setTabState = (setter, tab, value) =>
    setter(values => values.map((current, i) => (i === tab ? value : current)));
  const setError = (tab, error) => setTabState(setErrors, tab, error ?? '');
  const setLoading = (tab, value) => setTabState(setLoadingTabs, tab, value);
  // Identifies the last request of the genre news: the late answers of a
  // previous genre are ignored
  const newsRequest = useRef(0);
  // Token for which the user news were fetched ('fetching' meanwhile): kept
  // with them, so that a screen rebuilt (theme change) fetches them again
  const fetchedToken = useRef('');
  const {isConnected} = useConnectivity();
  const wasConnected = useRef(isConnected);

  useEffect(() => {
    setScrollPos([40, 40, 40]);
  }, [listKey]);

  if (route.params.collectionGenre != collectionGenre) {
    setCollectionGenre(route.params.collectionGenre);
  }

  // Stable, and always use the current genre: the effects and listeners
  // below are created once
  const fetchNewsLatest = useLatestCallback(() => fetchNewsData());
  const fetchUserNewsLatest = useLatestCallback(() => fetchUserNewsData());
  const refreshLatest = useLatestCallback(() => refreshDataIfNeeded());

  useEffect(() => {
    navigation.setOptions({
      title:
        'Actualité' +
        (collectionGenre > 0
          ? ' - ' + CollectionManager.CollectionGenres[collectionGenre][0]
          : ''),
    });

    // Fetch the tendency news for current collection genre
    fetchNewsLatest();
  }, [collectionGenre, navigation, fetchNewsLatest]);

  const refreshDataIfNeeded = () => {
    if (
      fetchedToken.current !== 'fetching' &&
      !global.forceOffline &&
      fetchedToken.current != global.token
    ) {
      const savedToken = fetchedToken.current;
      fetchedToken.current = 'fetching';
      APIManager.onConnected(
        navigation,
        () => {
          fetchUserNewsData();
        },
        () => {
          fetchedToken.current = savedToken;
        },
      );
    }
  };

  useEffect(() => {
    // Make sure data is refreshed when login/token changed
    const willFocusSubscription = navigation.addListener('focus', () => {
      refreshLatest();
      setToggleElement(Date.now());
    });
    // The screen is rebuilt when the theme changes: no focus event in that case
    if (navigation.isFocused?.()) {
      refreshLatest();
    }
    return () => {
      willFocusSubscription();
    };
  }, [navigation, refreshLatest]);

  useUndone(() => setToggleElement(Date.now()));

  // Fetch the news as soon as the connection is back
  useEffect(() => {
    if (isConnected && !wasConnected.current) {
      fetchUserNewsLatest();
      fetchNewsLatest();
    }
    wasConnected.current = isConnected;
  }, [isConnected, fetchUserNewsLatest, fetchNewsLatest]);

  const retryUserNewsLater = useRetryLater(() => fetchUserNewsData());
  const fetchUserNewsData = async () => {
    if (global.isConnected) {
      if (global.verbose) {
        Helpers.showToast(false, 'Téléchargement des news...');
      }
      setLoading(0, true);
      setUserNewsAlbums([]);
      setScrollPos([40, 40, 40]);
      APIManager.fetchUserNews({navigation: navigation}, onUserNewsFetched, {
        nb_mois: '0',
      })
        .then()
        .catch(error => {
          setLoading(0, false);
          fetchedToken.current = '';
          console.debug(error);
        });
    } else if (userNewsAlbums.length === 0) {
      if (global.verbose) {
        Helpers.showToast(
          false,
          "Will try to fetch user's news again in 2sec.",
        );
      }
      retryUserNewsLater();
    }
  };

  const retryNewsLater = useRetryLater(() => fetchNewsData());
  const fetchNewsData = async () => {
    if (global.isConnected) {
      const requestId = ++newsRequest.current;
      const ifCurrent = callback => result => {
        if (requestId === newsRequest.current) {
          callback(result);
        }
      };
      setTrendAlbums([]);
      setLoading(1, true);
      APIManager.fetchNews(
        newsModeMap[collectionGenre],
        {navigation: navigation},
        ifCurrent(onTrendFetched),
      )
        .then()
        .catch(error => {
          setLoading(1, false);
          console.debug(error);
        });

      setForthcomingAlbums([]);
      setLoading(2, true);
      APIManager.fetchNews(
        newsModeMap[collectionGenre],
        {navigation: navigation},
        ifCurrent(onForthcomingAlbumsFetched),
        {mode: 2, period: '-2'},
      )
        .then()
        .catch(error => {
          setLoading(2, false);
          console.debug(error);
        });
    } else if (trendAlbums.length === 0) {
      if (global.verbose) {
        Helpers.showToast(false, 'Will try to fetch news again in 2sec.');
      }
      retryNewsLater();
    }
  };

  const onUserNewsFetched = async result => {
    console.debug('user news fetched!');
    setUserNewsAlbums(result.items);
    setError(0, result.error);
    setLoading(0, false);
    // After a failure, the news are fetched again when the screen is shown again
    fetchedToken.current = result.error ? '' : global.token;
    scrollToTop();
  };

  const onForthcomingAlbumsFetched = async result => {
    console.debug('User forthcoming albums fetched!');
    setForthcomingAlbums(result.items);
    setError(2, result.error);
    setLoading(2, false);
  };

  const onTrendFetched = async result => {
    console.debug('Trend albums fetched!');
    setTrendAlbums(result.items);
    setError(1, result.error);
    setLoading(1, false);
  };

  // Displayed lists, derived from the lists received (kept in the server
  // order): the user news are filtered by the current genre, and each list is
  // sorted according to the sort of its tab.
  const filteredUserNewsAlbums = useMemo(
    () =>
      sortAlbums(
        Helpers.stripNewsByOrigin(userNewsAlbums, newsModeMap[collectionGenre]),
        userNewsSort.sortMode,
        userNewsSort.reversed,
      ),
    [
      userNewsAlbums,
      collectionGenre,
      userNewsSort.sortMode,
      userNewsSort.reversed,
    ],
  );
  const sortedTrendAlbums = useMemo(
    () => sortAlbums(trendAlbums, trendSort.sortMode, trendSort.reversed),
    [trendAlbums, trendSort.sortMode, trendSort.reversed],
  );
  const filteredForthcomingAlbums = useMemo(
    () =>
      sortAlbums(
        forthcomingAlbums,
        forthcomingSort.sortMode,
        forthcomingSort.reversed,
      ),
    [forthcomingAlbums, forthcomingSort.sortMode, forthcomingSort.reversed],
  );

  const onPressNewsMode = selectedIndex => {
    setNewsMode(selectedIndex);
    scrollToTop(scrollPos[parseInt(selectedIndex, 10)]);
    onSearchChanged('');
  };

  const scrollToTop = (offset = 40) => {
    Helpers.safeScrollToOffset(flatList, {offset, animated: false});
  };

  const onSearchChanged = searchText => {
    setKeywords(searchText);
  };

  // Albums shown, in their order: the album sheet goes from one to the other
  const getShownAlbums = useLatestCallback(() => listData);
  useReturnToItem(navigation, flatList, getShownAlbums, {numColumns});

  const renderAlbum = useCallback(
    ({item, index}) =>
      Helpers.isValid(item) && (
        <AlbumItem
          navigation={navigation}
          getSiblings={getShownAlbums}
          item={Helpers.toDict(item)}
          index={index}
          showEditionDate={true}
          showExclude={true}
          showOwn={newsMode != 2}
        />
      ),
    [getShownAlbums, navigation, newsMode],
  );

  const renderGridAlbum = useCallback(
    ({item}) =>
      Helpers.isValid(item) && (
        <AlbumGridItem
          navigation={navigation}
          getSiblings={getShownAlbums}
          item={Helpers.toDict(item)}
          width={itemWidth}
          showEditionDate
          showExclude
          showOwn={newsMode != 2}
        />
      ),
    [getShownAlbums, navigation, itemWidth, newsMode],
  );

  const gridDetails = albumGridDetailCount(true);
  const gridItemLayout = useMemo(
    () => getGridItemLayout(gridDetails, ListSearchHeaderHeight),
    [getGridItemLayout, gridDetails],
  );

  const listData = Helpers.filterAlbumsWithSearchKeywords(
    newsMode === 0
      ? filteredUserNewsAlbums
      : newsMode === 1
      ? sortedTrendAlbums
      : filteredForthcomingAlbums,
    keywords,
  );
  const coverPrefetch = useCoverPrefetch(listData, 1, gridMode);

  const keyExtractor = useCallback(
    (item, index) =>
      String(Helpers.isValid(item) ? Helpers.getAlbumUID(item) : index),
    [],
  );

  const getItemLayout = useCallback(
    (data, index) => ({
      length: AlbumItemHeight,
      offset: 40 + AlbumItemHeight * index,
      index,
    }),
    [],
  );

  // Index of the long lists, according to their sort
  const buildIndex = useCallback(
    items => getAlbumIndex(items, currentSort.sortMode, currentSort.reversed),
    [currentSort.sortMode, currentSort.reversed],
  );
  const {indexWheel, onScroll: onIndexScroll} = useIndexWheel({
    listRef: flatList,
    items: listData,
    keywords,
    buildIndex,
    getItemLayout: gridMode ? gridItemLayout : getItemLayout,
    numColumns,
  });

  const onScrollEvent = useCallback(
    event => {
      if (event && event.nativeEvent && event.nativeEvent.contentOffset) {
        const curPos = event.nativeEvent.contentOffset.y;
        onIndexScroll(event);
        // Updated in place: scrolling must not render the screen again
        setScrollPos(pos => {
          pos.splice(newsMode, 1, curPos);
          return pos;
        });
      }
    },
    [newsMode, onIndexScroll],
  );

  return (
    <View style={CommonStyles.screenStyle}>
      <View style={CommonStyles.toolbarStyle}>
        <SegmentedControl
          style={{flex: 1}}
          onPress={onPressNewsMode}
          selectedIndex={newsMode}
          segments={['Mon actualité', 'Tendances', 'À paraître']}
        />
        {isConnected ? (
          <IconButton
            icon="sort"
            active={!currentSort.isDefault}
            onPress={() => currentSort.setShowSortSheet(true)}
            accessibilityLabel="Trier"
          />
        ) : null}
        <PresentationToggle gridMode={gridMode} onPress={togglePresentation} />
      </View>
      <View style={{flex: 1, marginLeft: 1}} onLayout={onLayout}>
        <ErrorMessage
          text={errors[newsMode]}
          onRetry={newsMode === 0 ? fetchUserNewsData : fetchNewsData}
        />
        {isConnected ? (
          <View style={{flex: 1}}>
            <FlatList
              key={listKey}
              numColumns={numColumns}
              ref={flatList}
              initialNumToRender={6}
              maxToRenderPerBatch={10}
              windowSize={10}
              {...getListTuning(gridDetails)}
              ItemSeparatorComponent={
                gridMode ? undefined : Helpers.renderSeparator
              }
              data={listData}
              {...coverPrefetch}
              keyExtractor={keyExtractor}
              renderItem={gridMode ? renderGridAlbum : renderAlbum}
              extraData={toggleElement}
              refreshControl={
                <RefreshControl
                  colors={[bdovorlightred, bdovored]}
                  tintColor={bdovored}
                  refreshing={loading[newsMode]}
                  onRefresh={() => {
                    fetchUserNewsData();
                    fetchNewsData();
                  }}
                />
              }
              getItemLayout={gridMode ? gridItemLayout : getItemLayout}
              // The handle of the index shows the position in the list
              showsVerticalScrollIndicator={!indexWheel}
              onScroll={onScrollEvent}
              ListHeaderComponent={
                <View
                  style={[
                    CommonStyles.listSearchHeaderStyle,
                    {height: ListSearchHeaderHeight},
                  ]}>
                  <SearchField
                    placeholder="Rechercher dans les albums..."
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
            {indexWheel}
          </View>
        ) : (
          <OfflineMessage
            title="Actualité indisponible hors connexion"
            navigation={navigation}
            onRetry={() => SettingsManager.getConnectionStatus()}
          />
        )}
      </View>
      <AlbumSortSheet
        modes={newsSortModes[newsMode]}
        sort={currentSort}
        orders={newsMode === 2 ? forthcomingOrders : undefined}
      />
    </View>
  );
}

export default NewsScreen;
