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
import {FlatList, Text, View} from 'react-native';

import {AlbumGridItem} from '../components/AlbumGridItem';
import {
  albumGridDetailCount,
  ListSearchHeaderHeight,
} from '../components/GridLayout';
import {AlbumItem} from '../components/AlbumItem';
import {PresentationToggle} from '../components/PresentationToggle';
import {HeaderButton, IconButton} from '../components/IconButton';
import {OptionSheet} from '../components/MenuSheet';
import {SearchField} from '../components/SearchField';
import {SegmentedControl} from '../components/SegmentedControl';
import {OfflineBanner} from '../components/OfflineBanner';
import {useAlbumPresentation} from '../hooks/useAlbumPresentation';
import {useCoverPrefetch} from '../hooks/useCoverPrefetch';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {useIndexWheel} from '../hooks/useIndexWheel';
import {useReturnToItem} from '../hooks/useReturnToItem';
import {AlbumItemHeight, CommonStyles} from '../styles/CommonStyles';
import {Icon} from '../components/Icon';
import {AlbumSortSheet} from '../components/AlbumSortSheet';
import {useListSort} from '../hooks/useListSort';
import {
  getAlbumIndex,
  getAlbumSortInfo,
  showsAlbumSortValue,
  sortAlbums,
} from '../api/AlbumSort';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';
import {
  ShareIconName,
  onShareWishlistPress,
  shareWishlistText,
} from '../api/ShareManager';

const headerButtonStyle = {marginRight: 12};

// What can be shared from the wishlist
const shareOptions = [
  {
    key: 'list',
    label: 'Envoyer la liste des albums',
    subtitle: 'Titres, éditeurs et ISBN des albums affichés, par message',
    icon: 'format-list-bulleted',
  },
  {
    key: 'link',
    label: 'Partager le lien de ma page',
    subtitle: 'Votre wishlist publique sur bdovore.com',
    icon: 'link-variant',
  },
];

// Sort modes of the wishlist (see AlbumSortModes), in the order of the menu
const wishSortModes = ['titre', 'serie', 'ajout', 'parution', 'moyenne'];

function WishlistScreen({route, navigation}) {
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

  const [collectionGenre, setCollectionGenre] = useState(0);
  // A new sort shows the beginning of the list (scrollToTop is defined below)
  const albumSort = useListSort('wishlist', wishSortModes, 'ajout', () =>
    scrollToTop(),
  );
  const [filteredData, setFilteredData] = useState(null);
  const [keywords, setKeywords] = useState('');
  const [showShareSheet, setShowShareSheet] = useState(false);
  const flatList = useRef();

  if (route.params.collectionGenre != collectionGenre) {
    setCollectionGenre(route.params.collectionGenre);
  }

  // Stable, and always uses the current genre and sort: also called by the
  // focus listener and by the rows once an album is removed from (or added
  // to) the wishlist
  const refreshData = useLatestCallback(() => {
    const collec = CollectionManager.getWishes(collectionGenre);
    setFilteredData(sortAlbums(collec, albumSort.sortMode, albumSort.reversed));
  });

  useEffect(() => {
    // Make sure data is refreshed when screen get focus again
    const willFocusSubscription = navigation.addListener('focus', refreshData);
    return willFocusSubscription;
  }, [navigation, refreshData]);

  useEffect(() => {
    refreshData();
  }, [albumSort.sortMode, albumSort.reversed, refreshData]);

  useEffect(() => {
    navigation.setOptions({
      title:
        'Mes envies' +
        (collectionGenre > 0
          ? ' - ' + CollectionManager.CollectionGenres[collectionGenre][0]
          : ''),
      headerRight: () => (
        <HeaderButton
          icon={ShareIconName}
          onPress={() => setShowShareSheet(true)}
          accessibilityLabel="Partager"
          style={headerButtonStyle}
        />
      ),
    });
    refreshData();
    Helpers.safeScrollToOffset(flatList, {offset: 40, animated: false});
  }, [collectionGenre, navigation, refreshData]);

  const scrollToTop = (offset = 40) => {
    Helpers.safeScrollToOffset(flatList, {offset, animated: false});
  };

  const onSearchChanged = searchText => {
    setKeywords(searchText);
  };

  // Albums shown, in their order: the album sheet goes from one to the other
  const getShownAlbums = useLatestCallback(() => listData);
  useReturnToItem(navigation, flatList, getShownAlbums, {numColumns});

  const renderItem = useCallback(
    ({item, index}) =>
      Helpers.isValid(item) && (
        <AlbumItem
          navigation={navigation}
          getSiblings={getShownAlbums}
          item={Helpers.toDict(item)}
          index={index}
          sortInfo={getAlbumSortInfo(albumSort.sortMode, item)}
          refreshCallback={refreshData}
        />
      ),
    [getShownAlbums, navigation, refreshData, albumSort.sortMode],
  );

  const renderGridItem = useCallback(
    ({item}) =>
      Helpers.isValid(item) && (
        <AlbumGridItem
          navigation={navigation}
          getSiblings={getShownAlbums}
          item={Helpers.toDict(item)}
          width={itemWidth}
          sortInfo={getAlbumSortInfo(albumSort.sortMode, item)}
          refreshCallback={refreshData}
        />
      ),
    [getShownAlbums, navigation, itemWidth, refreshData, albumSort.sortMode],
  );

  // The value of the sort criterion takes a detail line
  const gridDetails = albumGridDetailCount(
    showsAlbumSortValue(albumSort.sortMode),
  );
  const gridItemLayout = useMemo(
    () => getGridItemLayout(gridDetails, ListSearchHeaderHeight),
    [getGridItemLayout, gridDetails],
  );

  const listData = Helpers.filterAlbumsWithSearchKeywords(
    filteredData,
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
    items => getAlbumIndex(items, albumSort.sortMode, albumSort.reversed),
    [albumSort.sortMode, albumSort.reversed],
  );
  const {indexWheel, onScroll} = useIndexWheel({
    listRef: flatList,
    items: listData,
    keywords,
    buildIndex,
    getItemLayout: gridMode ? gridItemLayout : getItemLayout,
    numColumns,
  });

  return (
    <View style={CommonStyles.screenStyle}>
      <OfflineBanner navigation={navigation} />

      <View style={CommonStyles.toolbarStyle}>
        <SegmentedControl
          style={{flex: 1}}
          selectedIndex={0}
          segments={[
            Helpers.pluralWord(
              filteredData
                ? filteredData.length
                : CollectionManager.numberOfWishAlbums(collectionGenre),
              'album',
            ),
          ]}
        />
        <IconButton
          icon="sort"
          active={!albumSort.isDefault}
          onPress={() => albumSort.setShowSortSheet(true)}
          accessibilityLabel="Trier"
        />
        <PresentationToggle gridMode={gridMode} onPress={togglePresentation} />
      </View>
      {CollectionManager.numberOfWishAlbums(collectionGenre) == 0 ? (
        <View
          style={[
            CommonStyles.screenStyle,
            {alignItems: 'center', height: '50%', flexDirection: 'column'},
          ]}>
          <View style={{flex: 1}} />
          <Text style={CommonStyles.defaultText}>
            Aucun album{CollectionManager.CollectionGenres[collectionGenre][1]}{' '}
            dans la wishlist.{'\n'}
          </Text>
          <Text style={CommonStyles.defaultText}>
            Ajoutez les albums que vous souhaitez
          </Text>
          <Text style={CommonStyles.defaultText}>acquérir via les boutons</Text>
          <View style={{flexDirection: 'column'}}>
            <Icon
              name="heart-outline"
              size={25}
              color={CommonStyles.markIconDisabled.color}
              style={CommonStyles.markerIconStyle}
            />
            <Text
              style={[
                CommonStyles.markerTextStyle,
                CommonStyles.markIconDisabled,
              ]}>
              Je veux
            </Text>
          </View>
          <View style={{flex: 1}} />
        </View>
      ) : (
        <View style={{flex: 1}}>
          <FlatList
            key={listKey}
            numColumns={numColumns}
            onLayout={onLayout}
            ref={flatList}
            style={{flex: 1, marginHorizontal: 1}}
            maxToRenderPerBatch={10}
            windowSize={10}
            {...getListTuning(gridDetails)}
            data={listData}
            {...coverPrefetch}
            keyExtractor={keyExtractor}
            renderItem={gridMode ? renderGridItem : renderItem}
            ItemSeparatorComponent={
              gridMode ? undefined : Helpers.renderSeparator
            }
            getItemLayout={gridMode ? gridItemLayout : getItemLayout}
            // The handle of the index shows the position in the list
            showsVerticalScrollIndicator={!indexWheel}
            onScroll={onScroll}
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
      )}
      <AlbumSortSheet modes={wishSortModes} sort={albumSort} />
      <OptionSheet
        isVisible={showShareSheet}
        visibleSetter={setShowShareSheet}
        title="Partager ma wishlist"
        options={shareOptions}
        onSelect={key => {
          setShowShareSheet(false);
          // The system share sheet is opened once this one is closed
          setTimeout(() => {
            if (key === 'list' && !listData?.length) {
              Helpers.showToast(true, 'Aucun album à partager');
            } else if (key === 'list') {
              shareWishlistText(
                listData,
                collectionGenre > 0
                  ? CollectionManager.CollectionGenres[collectionGenre][0]
                  : null,
              );
            } else {
              onShareWishlistPress();
            }
          }, 400);
        }}
      />
    </View>
  );
}

export default WishlistScreen;
