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

import { MenuSheet } from '../components/MenuSheet';
import { ReviewCard } from '../components/ReviewCard';
import { Icon } from '../components/Icon';
import { windowHeight } from '../styles/CommonStyles';
import { getMenuTheme } from '../styles/MenuTheme';


function CommentsPanel({ comments, isVisible, visibleSetter }) {

  const theme = getMenuTheme();

  const ratedComments = comments.filter(comment => comment.NOTE > 0);

  const renderComment = (item, index) =>
    <ReviewCard key={index} review={item} onSheet style={styles.comment} />;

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
    marginBottom: 10,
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
