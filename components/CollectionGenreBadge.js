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

import React from 'react';
import {Image, Pressable, StyleSheet, View} from 'react-native';
import {HeaderTitle} from '@react-navigation/elements';

import CollectionManager from '../api/CollectionManager';
import {Icon} from './Icon';
import {getMenuTheme} from '../styles/MenuTheme';

// Head representing each collection genre (1: BD, 2: mangas, 3: comics), and
// the three heads arranged in a triangle for all the genres (0)
export const CollectionGenreImages = {
  0: require('../assets/genres/tout.png'),
  1: require('../assets/genres/bd.png'),
  2: require('../assets/genres/manga.png'),
  3: require('../assets/genres/comics.png'),
};

// Genre (key of CollectionGenreImages) to display, all the genres (0) by default
const genreKey = genre => {
  const parsed = parseInt(genre, 10);
  return CollectionGenreImages[parsed] ? parsed : 0;
};

const genreLabel = genre =>
  CollectionManager.CollectionGenres[genreKey(genre)]?.[0] ?? 'Tout';

// Badge (disc) of the displayed collection genre
export function CollectionGenreBadge({genre, accessible = true}) {
  const theme = getMenuTheme();
  return (
    <View
      style={[styles.badge, {backgroundColor: theme.chip}]}
      accessible={accessible}
      accessibilityLabel={'Collection : ' + genreLabel(genre)}>
      <Image
        source={CollectionGenreImages[genreKey(genre)]}
        style={styles.head}
      />
    </View>
  );
}

// Screen title preceded by the badge of the displayed collection genre (to be
// used as headerTitle, which gets the props of the default title). Pressing it
// calls onPress, to choose the collection to display: a chevron after the
// title shows it.
export function CollectionGenreHeaderTitle({
  genre,
  onPress,
  style,
  ...titleProps
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={
        'Collection à afficher : ' +
        genreLabel(genre) +
        '. ' +
        titleProps.children
      }
      style={({pressed}) => [styles.title, pressed && styles.pressed]}>
      <CollectionGenreBadge genre={genre} accessible={false} />
      <HeaderTitle {...titleProps} style={[style, styles.titleText]} />
      {onPress ? (
        <Icon
          name="chevron-down"
          size={22}
          color={titleProps.tintColor}
          style={styles.chevron}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 8,
  },
  head: {
    width: 26,
    height: 26,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  titleText: {
    flexShrink: 1,
  },
  chevron: {
    marginLeft: 2,
  },
  pressed: {
    opacity: 0.6,
  },
});
