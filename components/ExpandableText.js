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

import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {Icon} from './Icon';
import {getMenuTheme} from '../styles/MenuTheme';

// Long text (synopsis, biography) shown as a preview of a few lines, with a
// "Lire la suite" link to display it entirely. The link only appears when the
// text is actually truncated. 'maxExpandedHeight' limits the expanded text (it then
// scrolls), for texts displayed above a list.
export function ExpandableText({
  text,
  numberOfLines = 3,
  maxExpandedHeight,
  style,
}) {
  const theme = getMenuTheme();
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);

  // The full text is measured once (hidden) to know whether it needs the link
  const onMeasure = event => {
    setTruncated(event.nativeEvent.lines.length > numberOfLines);
  };

  return (
    <View style={[styles.container, style]}>
      <Text
        style={[styles.text, styles.measure]}
        onTextLayout={onMeasure}
        aria-hidden>
        {text}
      </Text>
      {expanded && maxExpandedHeight ? (
        <ScrollView style={{maxHeight: maxExpandedHeight}} nestedScrollEnabled>
          <Text style={[styles.text, {color: theme.text}]}>{text}</Text>
        </ScrollView>
      ) : (
        <Text
          style={[styles.text, {color: theme.text}]}
          numberOfLines={expanded ? undefined : numberOfLines}>
          {text}
        </Text>
      )}
      {truncated ? (
        <Pressable
          onPress={() => setExpanded(!expanded)}
          hitSlop={8}
          style={styles.link}>
          <Text style={[styles.linkText, {color: theme.accent}]}>
            {expanded ? 'Réduire' : 'Lire la suite'}
          </Text>
          <Icon
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={theme.accent}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
  measure: {
    position: 'absolute',
    opacity: 0,
    left: 0,
    right: 0,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
