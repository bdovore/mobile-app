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
import {OfflineMessage} from '../components/OfflineMessage';
import SettingsManager from '../api/SettingsManager';
import {AlbumItem} from '../components/AlbumItem';
import {
  bdovored,
  bdovorlightred,
  AlbumItemHeight,
  CommonStyles,
} from '../styles/CommonStyles';

import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';

const newsModeMap = {
  0: '',
  1: 'BD',
  2: 'Mangas',
  3: 'Comics',
};

let cachedToken = '';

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

  const [ascendingSort, setAscendingSort] = useState(true);
  const [collectionGenre, setCollectionGenre] = useState(1);
  const [errortext, setErrortext] = useState('');
  const [forthcomingAlbums, setForthcomingAlbums] = useState([]);
  const [keywords, setKeywords] = useState('');
  const [loading, setLoading] = useState(false);
  const [newsMode, setNewsMode] = useState(0);
  const [scrollPos, setScrollPos] = useState([40, 40, 40]);
  const [toggleElement, setToggleElement] = useState(Date.now());
  const [trendAlbums, setTrendAlbums] = useState([]);
  const [userNewsAlbums, setUserNewsAlbums] = useState([]);
  const flatList = useRef();
  // Identifies the last request of the genre news: the late answers of a
  // previous genre are ignored
  const newsRequest = useRef(0);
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
      cachedToken !== 'fetching' &&
      !global.forceOffline &&
      cachedToken != global.token
    ) {
      const savedCachedToken = cachedToken;
      cachedToken = 'fetching';
      APIManager.onConnected(
        navigation,
        () => {
          fetchUserNewsData();
        },
        () => {
          cachedToken = savedCachedToken;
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
    return () => {
      willFocusSubscription();
    };
  }, [navigation, refreshLatest]);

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
      setLoading(true);
      setUserNewsAlbums([]);
      setScrollPos([40, 40, 40]);
      APIManager.fetchUserNews({navigation: navigation}, onUserNewsFetched, {
        nb_mois: '0',
      })
        .then()
        .catch(error => {
          setLoading(false);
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
      APIManager.fetchNews(
        newsModeMap[collectionGenre],
        {navigation: navigation},
        ifCurrent(onTrendFetched),
      )
        .then()
        .catch(error => console.debug(error));

      setForthcomingAlbums([]);
      APIManager.fetchNews(
        newsModeMap[collectionGenre],
        {navigation: navigation},
        ifCurrent(onForthcomingAlbumsFetched),
        {mode: 2, period: '-2'},
      )
        .then()
        .catch(error => {
          setLoading(false);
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
    setErrortext(result.error);
    setLoading(false);
    cachedToken = global.token;
    scrollToTop();
  };

  const onForthcomingAlbumsFetched = async result => {
    console.debug('User forthcoming albums fetched!');
    setForthcomingAlbums(result.items);
    setErrortext(result.error);
    setLoading(false);
  };

  const onTrendFetched = async result => {
    console.debug('Trend albums fetched!');
    setTrendAlbums(result.items);
    setErrortext(result.error);
    setLoading(false);
  };

  const toggleAscendingSort = () => {
    setAscendingSort(sort => !sort);
    scrollToTop();
  };

  // Displayed lists, derived from the lists received (kept in the server
  // order): the user news are filtered by the current genre, and both lists
  // are reversed for the ascending sort.
  const filteredUserNewsAlbums = useMemo(() => {
    const albums = Helpers.stripNewsByOrigin(
      userNewsAlbums,
      newsModeMap[collectionGenre],
    );
    return ascendingSort ? albums.reverse() : albums;
  }, [userNewsAlbums, collectionGenre, ascendingSort]);
  const filteredForthcomingAlbums = useMemo(
    () =>
      ascendingSort ? forthcomingAlbums.slice().reverse() : forthcomingAlbums,
    [forthcomingAlbums, ascendingSort],
  );

  const onPressNewsMode = selectedIndex => {
    setNewsMode(selectedIndex);
    scrollToTop(scrollPos[parseInt(selectedIndex, 10)]);
    onSearchChanged('');
  };

  const scrollToTop = (offset = 40) => {
    Helpers.safeScrollToOffset(flatList, {offset, animated: false});
  };

  const onScrollEvent = useCallback(
    event => {
      if (event && event.nativeEvent && event.nativeEvent.contentOffset) {
        const curPos = event.nativeEvent.contentOffset.y;
        // Updated in place: scrolling must not render the screen again
        setScrollPos(pos => {
          pos.splice(newsMode, 1, curPos);
          return pos;
        });
      }
    },
    [newsMode],
  );

  const onSearchChanged = searchText => {
    setKeywords(searchText);
  };

  const renderAlbum = useCallback(
    ({item, index}) =>
      Helpers.isValid(item) && (
        <AlbumItem
          navigation={navigation}
          item={Helpers.toDict(item)}
          index={index}
          showEditionDate={true}
          showExclude={true}
          showOwn={newsMode != 2}
        />
      ),
    [navigation, newsMode],
  );

  const renderGridAlbum = useCallback(
    ({item}) =>
      Helpers.isValid(item) && (
        <AlbumGridItem
          navigation={navigation}
          item={Helpers.toDict(item)}
          width={itemWidth}
          showEditionDate
          showExclude
          showOwn={newsMode != 2}
        />
      ),
    [navigation, itemWidth, newsMode],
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
      ? trendAlbums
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

  return (
    <View style={CommonStyles.screenStyle}>
      <View style={CommonStyles.toolbarStyle}>
        <SegmentedControl
          style={{flex: 1}}
          onPress={onPressNewsMode}
          selectedIndex={newsMode}
          segments={['Mon actualité', 'Tendances', 'À paraître']}
        />
        {newsMode == 0 || newsMode == 2 ? (
          <IconButton
            icon={
              ascendingSort
                ? 'sort-calendar-ascending'
                : 'sort-calendar-descending'
            }
            onPress={toggleAscendingSort}
            accessibilityLabel="Inverser le tri"
          />
        ) : null}
        <PresentationToggle gridMode={gridMode} onPress={togglePresentation} />
      </View>
      <View style={{flex: 1, marginLeft: 1}} onLayout={onLayout}>
        {errortext ? (
          <Text style={CommonStyles.errorTextStyle}>{errortext}</Text>
        ) : null}
        {isConnected ? (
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
                refreshing={loading}
                onRefresh={() => {
                  fetchUserNewsData();
                  fetchNewsData();
                }}
              />
            }
            getItemLayout={gridMode ? gridItemLayout : getItemLayout}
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
        ) : (
          <OfflineMessage
            title="Actualité indisponible hors connexion"
            navigation={navigation}
            onRetry={() => SettingsManager.getConnectionStatus()}
          />
        )}
      </View>
    </View>
  );
}

export default NewsScreen;
