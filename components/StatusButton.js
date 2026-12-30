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
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {Icon} from './Icon';
import {getMenuTheme} from '../styles/MenuTheme';

const StatusButtonHeight = 36;
// The touch area is 48 high
const StatusButtonHitSlop = {top: 6, bottom: 6, left: 4, right: 4};

// Button under the cover of the album sheet: "J'ai", "Je veux" and
// "Ignorer" (check boxes, as MarkerButton), or an action if 'checked' is not
// given. 'primary': filled in red while it is not checked.
export function StatusButton({
  icon,
  checkedIcon,
  text,
  checked,
  tone = 'success',
  primary = false,
  processing = false,
  onPress,
  iconColor,
  testID,
  accessibilityLabel = text,
}) {
  const theme = getMenuTheme();
  const filled = primary && !checked;
  const color = filled
    ? 'white'
    : !checked
    ? theme.text
    : tone === 'accent'
    ? theme.link
    : theme.success;
  const tint = filled
    ? theme.accent
    : !checked
    ? 'transparent'
    : tone === 'accent'
    ? theme.activeChip
    : theme.successBg;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={processing}
      testID={testID}
      hitSlop={StatusButtonHitSlop}
      accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{checked, busy: processing}}
      style={[
        styles.button,
        {
          // Opaque: the tints are transparent, and the cover is behind
          backgroundColor: theme.card,
          borderColor: checked
            ? color
            : filled
            ? theme.accent
            : theme.separator,
        },
      ]}>
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, {backgroundColor: tint}]}
      />
      {processing ? (
        <ActivityIndicator size={18} color={color} />
      ) : (
        <Icon
          name={checked && checkedIcon ? checkedIcon : icon}
          size={18}
          color={iconColor ?? color}
        />
      )}
      <Text numberOfLines={1} style={[styles.text, {color}]}>
        {text}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexShrink: 1,
    height: StatusButtonHeight,
    borderRadius: StatusButtonHeight / 2,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 13,
  },
  text: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
  },
});
