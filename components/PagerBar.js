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

// Position among the series gone through (see SwipePager), with the buttons to
// change: small, to be put on a SectionHeader
export function PagerBar({position, count, onChange}) {
  const button = (direction, icon, label, disabled) => (
    <TouchableOpacity
      onPress={() => onChange(direction)}
      disabled={disabled}
      hitSlop={{top: 6, bottom: 8, left: 6, right: 6}}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled}}
      style={[styles.button, disabled && styles.disabled]}>
      <Icon name={icon} size={18} color={SectionHeaderColors.text} />
    </TouchableOpacity>
  );
  return (
    <View style={styles.bar}>
      {button(-1, 'chevron-left', 'Série précédente', position === 1)}
      <Text
        accessibilityLabel={`Série ${position} sur ${count}`}
        style={styles.text}>
        {position} / {count}
      </Text>
      {button(1, 'chevron-right', 'Série suivante', position === count)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  button: {
    width: 28,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  disabled: {opacity: 0.35},
  text: {
    minWidth: 52,
    marginHorizontal: 6,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    color: SectionHeaderColors.text,
  },
});
