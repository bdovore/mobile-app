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

import React, {useEffect, useReducer} from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import * as API from '../api/APIManager';
import {
  clearRecentItems,
  clearRecentSearches,
  getRecents,
  loadRecents,
  subscribeToRecents,
} from '../api/RecentSearches';
import {Icon} from './Icon';
import {SectionHeader, SectionHeaderButton} from './SectionHeader';
import {getMenuTheme} from '../styles/MenuTheme';

const kindLabels = {ser: 'Série', alb: 'Album', aut: 'Auteur'};

function RecentItem({item, onPress}) {
  const theme = getMenuTheme();
  const label = item.label || 'Sans titre';
  const number = item.kind === 'alb' && item.number > 0 ? item.number : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${kindLabels[item.kind]} : ${label}${
        number ? ', tome ' + number : ''
      }`}
      style={({pressed}) => [styles.tile, pressed && styles.pressed]}>
      {item.kind === 'aut' ? (
        <View
          style={[
            styles.cover,
            styles.author,
            {backgroundColor: theme.activeChip},
          ]}>
          <Icon name="account-outline" size={34} color={theme.accent} />
        </View>
      ) : (
        <Image
          resizeMode="cover"
          style={[styles.cover, {backgroundColor: theme.chip}]}
          source={{
            uri: API.getAlbumCoverURL({IMG_COUV: item.cover || 'default.png'}),
          }}
        />
      )}
      <Text style={[styles.tileText, {color: theme.text}]} numberOfLines={2}>
        {number ? (
          <Text style={styles.tileNumber}>{'T' + number + ' · '}</Text>
        ) : null}
        {label}
      </Text>
    </Pressable>
  );
}

// Last searches and last results opened, shown before a search is typed.
// 'onSearch' gets the text of a search, 'onOpen' the kind and the row of a
// result.
export function RecentSearches({onSearch, onOpen}) {
  const theme = getMenuTheme();
  const [, refresh] = useReducer(count => count + 1, 0);
  useEffect(() => {
    const unsubscribe = subscribeToRecents(refresh);
    loadRecents();
    return unsubscribe;
  }, []);
  const {searches, items} = getRecents();

  return (
    <>
      {searches.length ? (
        <View>
          <SectionHeader
            title="Recherches récentes"
            icon="history"
            right={
              <SectionHeaderButton
                icon="trash-can-outline"
                onPress={clearRecentSearches}
                accessibilityLabel="Effacer les recherches récentes"
              />
            }
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.searches}>
            {searches.map(search => (
              <Pressable
                key={search}
                onPress={() => onSearch(search)}
                accessibilityRole="button"
                accessibilityLabel={'Rechercher ' + search}
                style={({pressed}) => [
                  styles.chip,
                  {backgroundColor: theme.chip},
                  pressed && styles.pressed,
                ]}>
                <Text
                  style={[styles.chipText, {color: theme.text}]}
                  numberOfLines={1}>
                  {search}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {items.length ? (
        <View>
          <SectionHeader
            title="Fiches ouvertes récemment"
            icon="book-clock-outline"
            right={
              <SectionHeaderButton
                icon="trash-can-outline"
                onPress={clearRecentItems}
                accessibilityLabel="Effacer les fiches ouvertes récemment"
              />
            }
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.items}>
            {items.map(item => (
              <RecentItem
                key={item.kind + '-' + item.id}
                item={item}
                onPress={() => onOpen(item.kind, item)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  pressed: {opacity: 0.6},
  searches: {gap: 8, paddingHorizontal: 8, paddingVertical: 10},
  chip: {
    justifyContent: 'center',
    height: 32,
    maxWidth: 220,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  chipText: {fontSize: 14, fontWeight: '500'},
  items: {gap: 10, paddingHorizontal: 8, paddingVertical: 10},
  tile: {width: 76},
  cover: {width: 76, height: 103, borderRadius: 6},
  author: {alignItems: 'center', justifyContent: 'center'},
  tileText: {fontSize: 12, marginTop: 4},
  tileNumber: {fontWeight: '700'},
});
