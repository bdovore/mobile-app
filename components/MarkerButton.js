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
import {CommonStyles} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';

// Marqueur de collection : pastille arrondie teintée quand il est coché, neutre sinon.
// 'tone' vaut 'success' (vert) ou 'accent' (rouge, ex. Je veux, Ignorer).
export function MarkerButton({
  icon,
  checkedIcon,
  text,
  checked = false,
  tone = 'success',
  processing = false,
  onPress,
  iconStyle,
}) {
  const theme = getMenuTheme();
  const isRed = tone === 'accent';
  const color = checked ? (isRed ? theme.accent : theme.success) : theme.text;

  // A marker is a check box for screen readers: its text and whether it is
  // checked (or being changed)
  if (processing) {
    return (
      <View
        style={CommonStyles.markerStyle}
        accessible
        accessibilityRole="checkbox"
        accessibilityLabel={text}
        accessibilityState={{checked, busy: true}}>
        <View
          style={[CommonStyles.markerChipStyle, {backgroundColor: theme.chip}]}>
          <ActivityIndicator size="small" color={theme.accent} />
        </View>
        <Text style={CommonStyles.markerTextStyle}> </Text>
      </View>
    );
  }

  return (
    <TouchableOpacity
      onPress={onPress}
      title={text}
      accessibilityRole="checkbox"
      accessibilityLabel={text}
      accessibilityState={{checked}}
      style={CommonStyles.markerStyle}>
      <View
        style={[
          CommonStyles.markerChipStyle,
          {
            backgroundColor: checked
              ? isRed
                ? theme.activeChip
                : theme.successBg
              : theme.chip,
            borderColor: checked ? color : 'transparent',
          },
        ]}>
        <Icon
          name={checked && checkedIcon ? checkedIcon : icon}
          size={20}
          color={color}
          style={checked ? iconStyle : null}
        />
      </View>
      <Text
        numberOfLines={1}
        style={[
          CommonStyles.markerTextStyle,
          styles.label,
          {color: checked ? color : theme.muted},
          checked && {fontWeight: '600'},
        ]}>
        {text}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  // The label takes the whole width of the marker: sized to its text, Android
  // cut it (« J'… », « Pr… ») once written in bold
  label: {
    alignSelf: 'stretch',
    textAlign: 'center',
  },
});
