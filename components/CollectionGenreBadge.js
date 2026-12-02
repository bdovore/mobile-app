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
import {Image, StyleSheet, View} from 'react-native';
import {HeaderTitle} from '@react-navigation/elements';

import CollectionManager from '../api/CollectionManager';
import {getMenuTheme} from '../styles/MenuTheme';

// Head representing each collection genre (1: BD, 2: mangas, 3: comics), and
// the three heads arranged in a triangle for all the genres (0)
export const CollectionGenreImages = {
  0: require('../assets/genres/tout.png'),
  1: require('../assets/genres/bd.png'),
  2: require('../assets/genres/manga.png'),
  3: require('../assets/genres/comics.png'),
};

// Badge (disc) of the displayed collection genre, all the genres (0) by default
export function CollectionGenreBadge({genre}) {
  const theme = getMenuTheme();
  const parsed = parseInt(genre, 10);
  const key = CollectionGenreImages[parsed] ? parsed : 0;
  const label = CollectionManager.CollectionGenres[key]?.[0] ?? 'Tout';
  return (
    <View
      style={[styles.badge, {backgroundColor: theme.chip}]}
      accessible={true}
      accessibilityLabel={'Collection : ' + label}>
      <Image source={CollectionGenreImages[key]} style={styles.head} />
    </View>
  );
}

// Screen title preceded by the badge of the displayed collection genre (to be
// used as headerTitle, which gets the props of the default title)
export function CollectionGenreHeaderTitle({genre, style, ...titleProps}) {
  return (
    <View style={styles.title}>
      <CollectionGenreBadge genre={genre} />
      <HeaderTitle {...titleProps} style={[style, styles.titleText]} />
    </View>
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
});
