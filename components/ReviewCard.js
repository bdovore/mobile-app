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
import {StyleSheet, Text, View} from 'react-native';

import {Icon} from './Icon';
import {CommonStyles} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';
import * as Helpers from '../api/Helpers';

// Date of a review: "JJ/MM/AAAA à HH:MM"
export function getReviewDate(review) {
  if (!review.DTE_POST) {
    return '';
  }
  const date = review.DTE_POST.split(' ');
  return (
    Helpers.convertDate(date[0]) +
    (date[1] ? ' à ' + date[1].substring(0, 5) : '')
  );
}

// Card of a reader review: avatar, username, date, rating pill and comment.
// The review of the current user is outlined in red.
// 'onSheet' : la carte est posée sur une feuille de menu (fond gris en mode clair).
export function ReviewCard({review, onSheet = false, style}) {
  const theme = getMenuTheme();
  const isMine = !!global.login && review.username == global.login;
  return (
    <View
      style={[
        styles.card,
        {backgroundColor: onSheet && !theme.dark ? theme.card : theme.chip},
        isMine && {borderColor: theme.accent, borderWidth: 1},
        style,
      ]}>
      <View style={styles.header}>
        <View
          style={[
            styles.avatar,
            {backgroundColor: isMine ? theme.accent : theme.activeChip},
          ]}>
          <Text
            style={[
              styles.avatarText,
              {color: isMine ? 'white' : theme.accent},
            ]}>
            {(review.username ?? '?').trim().charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.author}>
          <Text
            style={[styles.username, {color: theme.text}]}
            numberOfLines={1}>
            {review.username}
            {isMine ? (
              <Text style={{color: theme.accent}}> · Votre avis</Text>
            ) : null}
          </Text>
          <Text style={[styles.date, {color: theme.muted}]}>
            {getReviewDate(review)}
          </Text>
        </View>
        {review.NOTE > 0 ? (
          <View
            style={[
              styles.ratingPill,
              {
                backgroundColor:
                  onSheet && !theme.dark ? theme.chip : theme.screen,
              },
            ]}>
            <Icon
              name="star"
              size={15}
              color={CommonStyles.ratingStarColor.color}
            />
            <Text style={[styles.ratingText, {color: theme.text}]}>
              {(review.NOTE / 2).toFixed(1)}
            </Text>
          </View>
        ) : null}
      </View>
      {review.COMMENT ? (
        <View style={styles.quote}>
          <Icon name="format-quote-open" size={22} color={theme.accent} />
          <Text style={[styles.commentText, {color: theme.text}]}>
            {review.COMMENT}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 14,
  },
  header: {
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
