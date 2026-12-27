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

import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';

import {CommonStyles} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';
import {CoverImage} from '../components/CoverImage';
import {ReviewCard} from '../components/ReviewCard';
import {Icon} from '../components/Icon';
import {OfflineMessage} from '../components/OfflineMessage';
import {useConnectivity} from '../hooks/useConnectivity';
import {useRetryLater} from '../hooks/useRetryLater';
import {useLatestCallback} from '../hooks/useLatestCallback';
import CollectionManager from '../api/CollectionManager';
import SettingsManager from '../api/SettingsManager';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import {openAlbumOfTome} from '../api/OpenScreens';
import {ErrorMessage} from '../components/ErrorMessage';
import {LoadingIndicator} from '../components/LoadingIndicator';

function CommentsScreen({route, navigation}) {
  const [comments, setComments] = useState([]);
  const [errortext, setErrortext] = useState('');
  const [loading, setLoading] = useState(false);
  const flatList = useRef();

  // Follows the rotations and the split view: one review per screen width
  const {width: windowWidth} = useWindowDimensions();

  // Token used for the last successful download: when coming back to the screen
  // (e.g. from an album), the reviews are only downloaded again if the account
  // changed, so that the current review stays displayed.
  const fetchedToken = useRef(null);

  // Stable, calls the current fetchData (the effects below are created once)
  const fetchLatest = useLatestCallback(() => fetchData());

  useEffect(() => {
    // Make sure data is refreshed when login/token changed
    const fetchIfNeeded = () => {
      if (fetchedToken.current !== (global.token ?? '')) {
        fetchLatest();
      }
    };
    const willFocusSubscription = navigation.addListener(
      'focus',
      fetchIfNeeded,
    );
    // The screen is rebuilt when the theme changes: no focus event in that case
    if (navigation.isFocused?.()) {
      fetchIfNeeded();
    }
    return () => {
      willFocusSubscription();
    };
  }, [navigation, fetchLatest]);

  const {isConnected} = useConnectivity();
  const wasConnected = useRef(isConnected);

  // Fetch the data as soon as the connection is back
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
        Helpers.showToast(false, 'Téléchargement des commentaires...');
      }
      setLoading(true);
      setErrortext('');
      fetchComments();
    } else if (comments.length === 0) {
      if (global.verbose) {
        Helpers.showToast(false, 'Will try to fetch comments again in 2sec.');
      }
      retryFetchLater();
    }
  };

  const fetchComments = () => {
    setComments([]);
    APIManager.fetchAlbumComments(null, onCommentsFetched)
      .then()
      .catch(error => console.debug(error));
  };

  const onCommentsFetched = async result => {
    console.debug(result.items.length + ' comments fetched');
    if (!result.error) {
      fetchedToken.current = global.token ?? '';
    }
    setComments(result.items);
    setErrortext(result.error);
    setLoading(false);
  };

  const onAlbumPress = item => openAlbumOfTome(navigation, item);

  const onSeriePress = item => {
    if (global.isConnected) {
      // No loading indicator: it would replace the list of reviews, which
      // would then restart at the first review when coming back
      APIManager.fetchSerie(item.ID_SERIE, result =>
        Helpers.openFetchedItem(navigation, 'Serie', result),
      );
    } else {
      const serie = CollectionManager.getSerieInCollection(item.ID_SERIE);
      if (serie) {
        navigation.push('Serie', {item: Helpers.toDict(serie)});
      }
    }
  };

  const onBrowseToComment = index => {
    let offset = index * windowWidth;
    Helpers.safeScrollToOffset(flatList, {offset, animated: true});
  };

  const getItemLayout = useCallback(
    (data, index) => ({
      length: windowWidth,
      offset: windowWidth * index,
      index,
    }),
    [windowWidth],
  );

  const theme = getMenuTheme();
  const canShowCoverBackground =
    global.isConnected &&
    !(global.imageOnWifi && !SettingsManager.isWifiConnected());

  const renderComment = ({item, index}) => {
    return (
      <View style={{width: windowWidth}}>
        <ScrollView style={{flex: 1}} contentContainerStyle={styles.page}>
          {/* Album: cover over a blurred copy of itself, title and serie */}
          <View style={styles.hero}>
            {canShowCoverBackground ? (
              <Image
                source={{uri: APIManager.getAlbumCoverURL(item)}}
                blurRadius={25}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <View
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: theme.screen,
                  opacity: canShowCoverBackground ? 0.72 : 1,
                },
              ]}
            />

            <View style={styles.coverRow}>
              {renderNavButton({
                icon: 'chevron-left',
                visible: index > 0,
                onPress: () => onBrowseToComment(index - 1),
              })}
              <TouchableOpacity
                onPress={() => onAlbumPress(item)}
                style={styles.cover}>
                <CoverImage
                  item={item}
                  category={1}
                  style={styles.coverImage}
                />
              </TouchableOpacity>
              {renderNavButton({
                icon: 'chevron-right',
                visible: index < comments.length - 1,
                onPress: () => onBrowseToComment(index + 1),
              })}
            </View>

            <TouchableOpacity onPress={() => onAlbumPress(item)}>
              <Text
                style={[styles.title, {color: theme.text}]}
                numberOfLines={2}>
                {Helpers.getAlbumName(item)}
              </Text>
            </TouchableOpacity>
            {item.TITRE_TOME != item.NOM_SERIE ? (
              <TouchableOpacity
                onPress={() => onSeriePress(item)}
                style={styles.serie}>
                <Text
                  style={[styles.serieText, {color: theme.accent}]}
                  numberOfLines={1}>
                  {item.NOM_SERIE}
                </Text>
                <Icon name="chevron-right" size={18} color={theme.accent} />
              </TouchableOpacity>
            ) : null}
            <Text style={[styles.counter, {color: theme.muted}]}>
              Critique {index + 1} / {comments.length}
            </Text>
          </View>

          {/* Review card */}
          <ReviewCard review={item} style={styles.card} />
        </ScrollView>
      </View>
    );
  };

  // Round button to browse to the previous/next review (keeps its place when hidden)
  const renderNavButton = ({icon, visible, onPress}) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={!visible}
      hitSlop={10}
      style={[
        styles.navButton,
        {backgroundColor: theme.chip, opacity: visible ? 1 : 0},
      ]}>
      <Icon name={icon} size={26} color={theme.text} />
    </TouchableOpacity>
  );

  const keyExtractor = useCallback(
    (item, index) => (Helpers.isValid(item) ? item.DTE_POST : index),
    [],
  );

  return (
    <View style={CommonStyles.screenStyle}>
      {!isConnected ? (
        <OfflineMessage
          title="Critiques indisponibles hors connexion"
          navigation={navigation}
          onRetry={() => SettingsManager.getConnectionStatus()}
        />
      ) : loading ? (
        <LoadingIndicator />
      ) : errortext ? (
        <ErrorMessage text={errortext} onRetry={fetchData} />
      ) : (
        <FlatList
          ref={flatList}
          horizontal
          initialNumToRender={2}
          maxToRenderPerBatch={4}
          windowSize={5}
          showsHorizontalScrollIndicator={false}
          legacyImplementation={false}
          data={comments}
          renderItem={renderComment}
          keyExtractor={keyExtractor}
          pagingEnabled
          getItemLayout={getItemLayout}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingBottom: 20,
  },
  hero: {
    alignItems: 'center',
    paddingTop: 16,
    paddingBottom: 14,
    paddingHorizontal: 12,
    overflow: 'hidden',
  },
  coverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    justifyContent: 'space-between',
  },
  cover: {
    borderRadius: 6,
    overflow: 'hidden',
  },
  coverImage: {
    width: 160,
    height: 217,
    resizeMode: 'contain',
  },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 12,
  },
  serie: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  serieText: {
    fontSize: 15,
    fontWeight: '600',
  },
  counter: {
    fontSize: 12,
    marginTop: 8,
  },
  card: {
    marginHorizontal: 12,
    marginTop: 4,
  },
});

export default CommentsScreen;
