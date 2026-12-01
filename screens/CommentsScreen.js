/* Copyright 2021-2025 Joachim Pouderoux, Thomas Cohu & Association BDovore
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

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Dimensions, FlatList, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { CommonStyles } from '../styles/CommonStyles';
import { getMenuTheme } from '../styles/MenuTheme';
import { CoverImage } from '../components/CoverImage';
import { Icon } from '../components/Icon';
// import { ScrollView } from 'react-native-gesture-handler';
import CollectionManager from '../api/CollectionManager';
import SettingsManager from '../api/SettingsManager';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import { LoadingIndicator } from '../components/LoadingIndicator';


let timeout = null;

function CommentsScreen({ route, navigation }) {

  const [comments, setComments] = useState([]);
  const [errortext, setErrortext] = useState('');
  const [loading, setLoading] = useState(false);
  const flatList = useRef();

  const windowWidth = Dimensions.get('window').width;

  // Token used for the last successful download: when coming back to the screen
  // (e.g. from an album), the reviews are only downloaded again if the account
  // changed, so that the current review stays displayed.
  const fetchedToken = useRef(null);

  useEffect(() => {
    // Make sure data is refreshed when login/token changed
    const fetchIfNeeded = () => {
      if (fetchedToken.current !== (global.token ?? '')) {
        fetchData();
      }
    };
    const willFocusSubscription = navigation.addListener('focus', fetchIfNeeded);
    // The screen is rebuilt when the theme changes: no focus event in that case
    if (navigation.isFocused?.()) {
      fetchIfNeeded();
    }
    return () => {
      willFocusSubscription();
      if (timeout) clearTimeout(timeout);
    };
  }, []);

  const fetchData = () => {
    if (global.isConnected) {
      if (global.verbose) {
        Helpers.showToast(false, 'Téléchargement des commentaires...');
      }
      setLoading(true);
      setErrortext('');
      fetchComments();
    } else if (!timeout && comments.length == 0) {
      if (global.verbose) {
        Helpers.showToast(false, 'Will try to fetch comments again in 2sec.');
      }
      timeout = setTimeout(fetchData, 2000);
    }
  }

  const fetchComments = () => {
    setComments([]);
    APIManager.fetchAlbumComments(null, onCommentsFetched)
      .then().catch((error) => console.debug(error));
  }

  const onCommentsFetched = async (result) => {
    console.debug(result.items.length + ' comments fetched')
    if (!result.error) {
      fetchedToken.current = global.token ?? '';
    }
    setComments(result.items);
    setLoading(false);
    setErrortext(result.error);
  }

  const onAlbumPress = (item) => {
    const colAlb = CollectionManager.getAlbumInCollection(item);
    if (colAlb) {
      navigation.push('Album', { item: colAlb });
    } else if (global.isConnected) {
      APIManager.fetchAlbum((result) => {
        if (result.error == '' && result.items.length > 0) {
          navigation.push('Album', { item: result.items[0] })
        } else {
          Alert.alert(
            "Album introuvable !");
        }
      }, { id_tome: item.ID_TOME, id_serie: item.ID_SERIE });
    }
  }

  const onSeriePress = (item) => {
    if (global.isConnected) {
      setLoading(true);
      APIManager.fetchSerie(item.ID_SERIE, (result) => {
        setLoading(false);
        if (result.error == '') {
          navigation.push('Serie', { item: result.items[0] });
        }
      });
    } else {
      const serie = CollectionManager.getSerieInCollection(item.ID_SERIE);
      if (serie) {
        navigation.push('Serie', { item: Helpers.toDict(serie) });
      }
    }
  }

  const onBrowseToComment = (index) => {
    let offset = index * Dimensions.get('window').width;
    Helpers.safeScrollToOffset(flatList, { offset, animated: true });
  }

  const getItemLayout = useCallback((data, index) => ({
    length: windowWidth,
    offset: windowWidth * index,
    index
  }), []);

  const getCommentDate = (item) => {
    if (!item.DTE_POST) { return ''; }
    const date = item.DTE_POST.split(' ');
    return Helpers.convertDate(date[0]) + (date[1] ? ' à ' + date[1].substring(0, 5) : '');
  }

  const theme = getMenuTheme();
  const canShowCoverBackground = global.isConnected && !(global.imageOnWifi && !SettingsManager.isWifiConnected());

  const renderComment = ({ item, index }) => {
    const isMine = !!global.login && item.username == global.login;
    return (
      <View style={{ width: windowWidth }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.page}>

          {/* Album: cover over a blurred copy of itself, title and serie */}
          <View style={styles.hero}>
            {canShowCoverBackground ?
              <Image source={{ uri: APIManager.getAlbumCoverURL(item) }} blurRadius={25} style={StyleSheet.absoluteFill} /> : null}
            <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.screen, opacity: canShowCoverBackground ? 0.72 : 1 }]} />

            <View style={styles.coverRow}>
              <NavButton icon='chevron-left' visible={index > 0} onPress={() => onBrowseToComment(index - 1)} />
              <TouchableOpacity onPress={() => onAlbumPress(item)} style={styles.cover}>
                <CoverImage item={item} category={1} style={styles.coverImage} />
              </TouchableOpacity>
              <NavButton icon='chevron-right' visible={index < comments.length - 1} onPress={() => onBrowseToComment(index + 1)} />
            </View>

            <TouchableOpacity onPress={() => onAlbumPress(item)}>
              <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>{Helpers.getAlbumName(item)}</Text>
            </TouchableOpacity>
            {item.TITRE_TOME != item.NOM_SERIE ?
              <TouchableOpacity onPress={() => onSeriePress(item)} style={styles.serie}>
                <Text style={[styles.serieText, { color: theme.accent }]} numberOfLines={1}>{item.NOM_SERIE}</Text>
                <Icon name='chevron-right' size={18} color={theme.accent} />
              </TouchableOpacity> : null}
            <Text style={[styles.counter, { color: theme.muted }]}>Critique {index + 1} / {comments.length}</Text>
          </View>

          {/* Review card */}
          <View style={[styles.card, { backgroundColor: theme.chip }, isMine && { borderColor: theme.accent, borderWidth: 1 }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.avatar, { backgroundColor: isMine ? theme.accent : theme.activeChip }]}>
                <Text style={[styles.avatarText, { color: isMine ? 'white' : theme.accent }]}>
                  {(item.username ?? '?').trim().charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.author}>
                <Text style={[styles.username, { color: theme.text }]} numberOfLines={1}>
                  {item.username}{isMine ? <Text style={{ color: theme.accent }}>  · Votre avis</Text> : null}
                </Text>
                <Text style={[styles.date, { color: theme.muted }]}>{getCommentDate(item)}</Text>
              </View>
              {item.NOTE > 0 ?
                <View style={[styles.ratingPill, { backgroundColor: theme.screen }]}>
                  <Icon name='star' size={15} color={CommonStyles.ratingStarColor.color} />
                  <Text style={[styles.ratingText, { color: theme.text }]}>{(item.NOTE / 2).toFixed(1)}</Text>
                </View> : null}
            </View>
            <View style={styles.quote}>
              <Icon name='format-quote-open' size={22} color={theme.accent} />
              <Text style={[styles.commentText, { color: theme.text }]}>{item.COMMENT}</Text>
            </View>
          </View>

        </ScrollView>
      </View>);
  };

  // Round button to browse to the previous/next review (keeps its place when hidden)
  const NavButton = ({ icon, visible, onPress }) => (
    <TouchableOpacity onPress={onPress} disabled={!visible} hitSlop={10}
      style={[styles.navButton, { backgroundColor: theme.chip, opacity: visible ? 1 : 0 }]}>
      <Icon name={icon} size={26} color={theme.text} />
    </TouchableOpacity>);

  const keyExtractor = useCallback((item, index) =>
    Helpers.isValid(item) ? item.DTE_POST : index);

  return (
    <View style={CommonStyles.screenStyle}>
      {!global.isConnected ?
        <View style={[CommonStyles.screenStyle, { alignItems: 'center', height: '50%', flexDirection: 'column' }]}>
          <View style={{ flex: 1 }}></View>
          <Text style={CommonStyles.defaultText}>Informations indisponibles en mode non-connecté.{'\n'}</Text>
          <Text style={CommonStyles.defaultText}>Rafraichissez cette page une fois connecté.</Text>
          <TouchableOpacity style={{ flexDirection: 'column', marginTop: 20 }} onPress={fetchData}>
            <Icon name='refresh' size={50} color={CommonStyles.markIconDisabled.color} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}></View>
        </View>
        :
        (loading ?
          <LoadingIndicator /> :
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
          />)}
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
    borderRadius: 16,
    marginHorizontal: 12,
    marginTop: 4,
    padding: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 17,
    fontWeight: '700',
  },
  author: {
    flex: 1,
    marginHorizontal: 10,
  },
  username: {
    fontSize: 15,
    fontWeight: '700',
  },
  date: {
    fontSize: 12,
    marginTop: 1,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  ratingText: {
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 4,
  },
  quote: {
    flexDirection: 'row',
    marginTop: 12,
  },
  commentText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
    marginLeft: 4,
  },
});

export default CommentsScreen;
