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

import React, {useEffect, useState, useRef} from 'react';
import {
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
import {Icon} from '../components/Icon';
import {OfflineMessage} from '../components/OfflineMessage';
import {useConnectivity} from '../hooks/useConnectivity';
import {useRetryLater} from '../hooks/useRetryLater';
import {useLatestCallback} from '../hooks/useLatestCallback';
import * as APIManager from '../api/APIManager';
import SettingsManager from '../api/SettingsManager';
import CollectionManager from '../api/CollectionManager';
import * as Helpers from '../api/Helpers';
import {openAlbumOfTome} from '../api/OpenScreens';
import {LoadingIndicator} from '../components/LoadingIndicator';
import {SectionHeader} from '../components/SectionHeader';

// Key figure: icon in a tinted chip on the left, value in bold and caption on the right
function StatTile({icon, value, caption, detail, theme, onPress}) {
  // A tile opening a screen shows a chevron
  const Container = onPress ? TouchableOpacity : View;
  return (
    // In light mode, the tile stands out from the white screen with a gray background and a border
    <Container
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={[
        styles.tile,
        theme.dark
          ? {backgroundColor: theme.chip}
          : {
              backgroundColor: theme.sheet,
              borderColor: 'rgba(0,0,0,0.08)',
              borderWidth: 1,
            },
      ]}>
      <View style={[styles.tileIcon, {backgroundColor: theme.screen}]}>
        <Icon name={icon} size={18} color={theme.text} />
      </View>
      <View style={styles.tileText}>
        <Text style={[styles.tileValue, {color: theme.text}]} numberOfLines={1}>
          {value}
        </Text>
        <Text
          style={[styles.tileCaption, {color: theme.muted}]}
          numberOfLines={1}>
          {caption}
        </Text>
        {/* On its own line: next to the caption, it would be cut on phones */}
        {detail ? (
          <Text
            style={[
              styles.tileCaption,
              styles.tileDetail,
              {color: theme.muted},
            ]}
            numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {onPress ? (
        <Icon name="chevron-right" size={18} color={theme.muted} />
      ) : null}
    </Container>
  );
}

function DashboardScreen({route, navigation}) {
  const [errortext, setErrortext] = useState('');
  const [data, setData] = useState(null);

  // Stable, calls the current fetchData (the effects below are created once)
  const fetchLatest = useLatestCallback(() => fetchData());

  useEffect(() => {
    fetchLatest();
    // Make sure data is refreshed when login/token changed
    const willFocusSubscription = navigation.addListener('focus', () => {
      fetchLatest();
    });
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
        Helpers.showToast(
          false,
          'Téléchargement des informations utilisateur...',
        );
      }
      setErrortext('');
      fetchInfo();
    } else if (!data || data.length === 0) {
      if (global.verbose) {
        Helpers.showToast(
          false,
          "Will try to fetch user's info again in 2sec.",
        );
      }
      retryFetchLater();
    }
  };

  const fetchInfo = () => {
    APIManager.fetchMyCollection({navigation}, onInfoFetched);
  };

  const onInfoFetched = async result => {
    // On error, the items are not the expected data (e.g. an empty object)
    const isValid =
      !result.error &&
      result.items &&
      result.items.a_carre &&
      result.items.stat;
    setData(isValid ? result.items : null);
    setErrortext(
      isValid ? '' : result.error || 'Informations reçues invalides.',
    );
  };

  const onAlbumPress = item => openAlbumOfTome(navigation, item);

  // Albums lent, from the local collection (the dashboard is shown again
  // when coming back from the loans)
  const loansCount = CollectionManager.getLentAlbums().length;

  const theme = getMenuTheme();
  const {width} = useWindowDimensions();
  // 3 covers per row, with the screen side margins and the gaps between covers
  const coverWidth = Math.floor((width - 2 * 10 - 2 * 8) / 3);

  return (
    <View style={CommonStyles.screenStyle}>
      {!isConnected ? (
        <OfflineMessage
          title="Tableau de bord indisponible hors connexion"
          navigation={navigation}
          onRetry={() => SettingsManager.getConnectionStatus()}
        />
      ) : !data ? (
        errortext ? (
          <View
            style={[
              CommonStyles.screenStyle,
              {alignItems: 'center', height: '50%', flexDirection: 'column'},
            ]}>
            <View style={{flex: 1}} />
            <Text style={CommonStyles.defaultText}>
              Informations indisponibles.{'\n'}
            </Text>
            <Text style={CommonStyles.errorTextStyle}>{errortext}</Text>
            <TouchableOpacity
              style={{flexDirection: 'column', marginTop: 20}}
              onPress={fetchData}>
              <Icon
                name="refresh"
                size={50}
                color={CommonStyles.markIconDisabled.color}
              />
            </TouchableOpacity>
            <View style={{flex: 1}} />
          </View>
        ) : (
          <LoadingIndicator />
        )
      ) : (
        <ScrollView style={{flex: 1}} contentContainerStyle={styles.page}>
          {/* Key figures */}
          <SectionHeader
            title="Ma collection"
            icon="bookshelf"
            style={styles.sectionBand}
          />
          <View style={[styles.tiles, styles.sectionContent]}>
            <StatTile
              icon="bookshelf"
              value={data.stat.nbeditions}
              caption={Helpers.pluralize(data.stat.nbeditions, 'Album')}
              theme={theme}
              detail={
                data.stat.nbintegrales > 0
                  ? Helpers.pluralWord(data.stat.nbintegrales, 'intégrale')
                  : null
              }
            />
            <StatTile
              icon="book-multiple-outline"
              value={data.stat.nbseries}
              caption={Helpers.pluralize(data.stat.nbseries, 'Série suivie')}
              theme={theme}
            />
            <StatTile
              icon="package-variant-closed"
              value={data.stat.nbcoffrets}
              caption={Helpers.pluralize(data.stat.nbcoffrets, 'Coffret')}
              theme={theme}
            />
            <StatTile
              icon="heart-outline"
              value={data.stat.nbfuturs_achats}
              caption={Helpers.pluralize(
                data.stat.nbfuturs_achats,
                'Achat prévu',
              )}
              theme={theme}
            />
            <StatTile
              icon="handshake-outline"
              value={loansCount}
              caption={loansCount > 1 ? 'Albums prêtés' : 'Album prêté'}
              theme={theme}
              onPress={() => navigation.push('Loans')}
            />
          </View>

          {/* Magic square */}
          <SectionHeader
            title="Carré magique"
            icon="view-grid-outline"
            style={styles.sectionBand}
          />
          <Text
            style={[
              styles.sectionSubtitle,
              styles.sectionContent,
              {color: theme.muted},
            ]}>
            Les 9 albums qui représentent le mieux votre collection
          </Text>
          <View style={[styles.square, styles.sectionContent]}>
            {Object.keys(data.a_carre)
              .map(v => data.a_carre[v])
              .map((item, index) => (
                <TouchableOpacity
                  key={index}
                  onPress={() => onAlbumPress(item)}
                  accessibilityLabel={item.TITRE_TOME}
                  style={[
                    styles.squareCover,
                    {width: coverWidth, height: (coverWidth * 244) / 180},
                  ]}>
                  <CoverImage
                    item={item}
                    category={1}
                    style={{
                      width: coverWidth,
                      height: (coverWidth * 244) / 180,
                    }}
                  />
                </TouchableOpacity>
              ))}
          </View>

          {/* Contributions */}
          <SectionHeader
            title="Mes contributions"
            icon="hand-heart-outline"
            style={styles.sectionBand}
          />
          <View style={[styles.tiles, styles.sectionContent]}>
            <StatTile
              icon="book-plus-outline"
              value={data.user_prop_alb}
              caption={Helpers.pluralize(data.user_prop_alb, 'Album proposé')}
              theme={theme}
            />
            <StatTile
              icon="comment-edit-outline"
              value={data.user_prop_corr}
              caption={Helpers.pluralize(data.user_prop_corr, 'Correction')}
              theme={theme}
            />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingBottom: 24,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tileIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: {
    flex: 1,
    marginLeft: 10,
  },
  tileValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  tileCaption: {
    fontSize: 12,
    fontWeight: '500',
  },
  tileDetail: {
    fontWeight: '400',
  },
  // Same section bands as the other screens (full width, content with side margins)
  sectionBand: {
    marginTop: 10,
  },
  sectionContent: {
    marginHorizontal: 10,
    marginTop: 8,
  },
  sectionSubtitle: {
    fontSize: 12,
  },
  square: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  squareCover: {
    borderRadius: 8,
    overflow: 'hidden',
  },
});

export default DashboardScreen;
