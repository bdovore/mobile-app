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

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { MenuCard, MenuSheet } from '../components/MenuSheet';
import { RatingStars } from '../components/RatingStars';
import { Icon } from '../components/Icon';
import { windowHeight } from '../styles/CommonStyles';
import { getMenuTheme } from '../styles/MenuTheme';
import * as Helpers from '../api/Helpers';


function CommentsPanel({ comments, isVisible, visibleSetter }) {

  const theme = getMenuTheme();

  const ratedComments = comments.filter(comment => comment.NOTE > 0);

  const getCommentDate = (item) => {
    if (!item.DTE_POST) { return ''; }
    return Helpers.convertDate(item.DTE_POST.split(' ')[0]);
  }

  const renderComment = (item, index) => {
    const isMine = !!global.login && item.username == global.login;
    return (
      <MenuCard key={index} style={[styles.comment, isMine && { borderColor: theme.accent }]}>
        <View style={styles.commentHeader}>
          <View style={[styles.avatar, { backgroundColor: isMine ? theme.accent : theme.chip }]}>
            <Text style={[styles.avatarText, { color: isMine ? 'white' : theme.text }]}>
              {(item.username ?? '?').trim().charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.commentAuthor}>
            <Text style={[styles.username, { color: theme.text }]} numberOfLines={1}>
              {item.username}{isMine ? <Text style={{ color: theme.accent }}>  · Votre avis</Text> : null}
            </Text>
            <Text style={[styles.date, { color: theme.muted }]}>{getCommentDate(item)}</Text>
          </View>
          <RatingStars note={item.NOTE} style={styles.stars} showRate />
        </View>
        <Text style={[styles.commentText, { color: theme.text }]}>{item.COMMENT}</Text>
      </MenuCard>);
  }

  return (
    <MenuSheet
      isVisible={isVisible}
      visibleSetter={visibleSetter}
      title='Avis des lecteurs'
      subtitle={ratedComments.length + ' avis'}>
      <ScrollView style={{ maxHeight: windowHeight * 0.75 }} contentContainerStyle={styles.list}>
        {ratedComments.length > 0 ?
          ratedComments.map(renderComment) :
          <View style={styles.empty}>
            <Icon name='comment-text-outline' size={40} color={theme.muted} />
            <Text style={[styles.emptyText, { color: theme.muted }]}>Aucun avis pour cet album</Text>
          </View>}
      </ScrollView>
    </MenuSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingTop: 12,
  },
  comment: {
    padding: 12,
    marginBottom: 10,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
  },
  commentAuthor: {
    flex: 1,
    marginLeft: 10,
    marginRight: 8,
  },
  username: {
    fontSize: 15,
    fontWeight: '600',
  },
  date: {
    fontSize: 12,
    marginTop: 1,
  },
  stars: {
    alignItems: 'center',
  },
  commentText: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 14,
    marginTop: 8,
  },
});

export default CommentsPanel;
