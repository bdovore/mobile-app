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
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';

import {Icon} from './Icon';
import {SectionHeaderColors} from './SectionHeader';
import {getMenuTheme} from '../styles/MenuTheme';

const Labels = {
  album: {name: 'Album', previous: 'Album précédent', next: 'Album suivant'},
  serie: {name: 'Série', previous: 'Série précédente', next: 'Série suivante'},
};

// Position among the sheets gone through (see SwipePager), with the buttons to
// change. 'onHeader': small, to be put on a SectionHeader.
export function PagerBar({position, count, onChange, type, onHeader = false}) {
  const theme = getMenuTheme();
  const labels = Labels[type];
  const color = onHeader ? SectionHeaderColors.text : theme.text;
  const button = (direction, icon, label, disabled) => (
    <TouchableOpacity
      onPress={() => onChange(direction)}
      disabled={disabled}
      hitSlop={onHeader ? {top: 6, bottom: 8, left: 6, right: 6} : 6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled}}
      style={[
        onHeader ? styles.headerButton : styles.button,
        !onHeader && {backgroundColor: theme.chip},
        disabled && styles.disabled,
      ]}>
      <Icon name={icon} size={onHeader ? 18 : 22} color={color} />
    </TouchableOpacity>
  );
  return (
    <View style={[styles.bar, !onHeader && styles.sheetBar]}>
      {button(-1, 'chevron-left', labels.previous, position === 1)}
      <Text
        accessibilityLabel={`${labels.name} ${position} sur ${count}`}
        style={[onHeader ? styles.headerText : styles.text, {color}]}>
        {position} / {count}
      </Text>
      {button(1, 'chevron-right', labels.next, position === count)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sheetBar: {justifyContent: 'center'},
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButton: {
    width: 28,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  disabled: {opacity: 0.35},
  text: {
    minWidth: 72,
    marginHorizontal: 8,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  headerText: {
    minWidth: 52,
    marginHorizontal: 6,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
});
