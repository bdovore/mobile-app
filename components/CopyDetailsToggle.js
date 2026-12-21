/* Copyright 2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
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
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';

import {Icon} from './Icon';
import {getMenuTheme} from '../styles/MenuTheme';

// Résumé des infos déjà saisies sur l'exemplaire possédé, affiché sur la ligne
// repliée "Mon exemplaire". Il doit tenir sur une ligne : le prêt d'abord, puis
// le prix, l'année d'achat (la date complète est visible une fois déplié) et
// le mémo.
export function getCopySummary({price, purchaseDate, comment, isBorrowed}) {
  return [
    isBorrowed ? 'prêté' : null,
    price ? price + ' €' : null,
    purchaseDate ? 'acheté en ' + purchaseDate.substring(0, 4) : null,
    comment ? 'mémo' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

// Ligne qui déplie/replie les infos de l'exemplaire possédé dans la fiche album
export function CopyDetailsToggle({expanded, onPress, summary}) {
  const theme = getMenuTheme();
  return (
    <TouchableOpacity
      testID="copy-details-toggle"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={'Mon exemplaire' + (summary ? ' : ' + summary : '')}
      accessibilityHint="Date d'achat, prix, mémo et prêt"
      accessibilityState={{expanded: !!expanded}}
      style={[styles.row, {backgroundColor: theme.chip}]}>
      <Icon name="text-box-outline" size={20} color={theme.muted} />
      <View style={styles.texts}>
        <Text style={[styles.title, {color: theme.text}]}>Mon exemplaire</Text>
        {summary && !expanded ? (
          <Text
            style={[styles.summary, {color: theme.muted}]}
            numberOfLines={1}>
            {summary}
          </Text>
        ) : null}
      </View>
      <Icon
        name={expanded ? 'chevron-up' : 'chevron-down'}
        size={24}
        color={theme.muted}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
    marginHorizontal: 4,
  },
  texts: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    marginHorizontal: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  summary: {
    flexShrink: 1,
    fontSize: 13,
    marginLeft: 10,
  },
});
