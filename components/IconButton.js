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
import {Pressable, StyleSheet} from 'react-native';

import {Icon} from './Icon';
import {getMenuTheme} from '../styles/MenuTheme';

// Bouton-icône dans une pastille. 'active' le teinte en rouge (ex. filtre ou tri appliqué),
// 'round' le rend circulaire (boutons de la barre de titre).
export function IconButton({
  icon,
  onPress,
  active = false,
  round = false,
  size = 36,
  iconSize = 20,
  accessibilityLabel,
  style,
}) {
  const theme = getMenuTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({pressed}) => [
        styles.button,
        {
          width: size,
          height: size,
          borderRadius: round ? size / 2 : 12,
          backgroundColor: active ? theme.activeChip : theme.chip,
        },
        pressed && {opacity: 0.6},
        style,
      ]}>
      <Icon
        name={icon}
        size={iconSize}
        color={active ? theme.accent : theme.text}
      />
    </Pressable>
  );
}

// Bouton de la barre de titre (navigation).
export function HeaderButton({style, ...props}) {
  return (
    <IconButton round size={36} style={[styles.header, style]} {...props} />
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    marginLeft: 8,
  },
});
