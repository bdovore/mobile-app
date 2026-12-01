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
import {StyleSheet, View} from 'react-native';
import AntDesign from 'react-native-vector-icons/AntDesign';
import FontAwesome from 'react-native-vector-icons/FontAwesome';
import FontAwesome5 from 'react-native-vector-icons/FontAwesome5';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import SimpleLineIcons from 'react-native-vector-icons/SimpleLineIcons';

// Custom icons composed of several glyphs: [collection, name, size ratio, position]
// Positions and sizes are expressed as ratios of the icon size.
const CUSTOM_ICONS = {
  // Fountain pen (top right) signing (bottom left)
  dedicace: [
    [
      'MaterialCommunityIcons',
      'fountain-pen-tip',
      0.72,
      {top: -0.08, right: -0.08},
    ],
    ['FontAwesome5', 'signature', 0.66, {bottom: -0.02, left: -0.06}],
  ],
};

function CustomIcon({name, size, color, style}) {
  const glyphs = CUSTOM_ICONS[name];
  if (!glyphs) {
    return null;
  }
  // Keep the box (border, size, padding) of the given style, center the glyphs inside
  const {textAlign, ...boxStyle} = StyleSheet.flatten(style) ?? {};
  return (
    <View style={[{alignItems: 'center', justifyContent: 'center'}, boxStyle]}>
      <View style={{width: size, height: size}}>
        {glyphs.map(([collection, glyph, ratio, position]) => {
          const glyphSize = Math.round(size * ratio);
          const pos = Object.fromEntries(
            Object.entries(position).map(([k, v]) => [k, v * size]),
          );
          return (
            <Icon
              key={collection + glyph}
              collection={collection}
              name={glyph}
              size={glyphSize}
              color={color}
              style={{position: 'absolute', lineHeight: glyphSize, ...pos}}
            />
          );
        })}
      </View>
    </View>
  );
}

export function Icon({
  collection = 'MaterialCommunityIcons',
  name,
  size,
  color,
  style,
}) {
  const names = name.split('/');
  const iconCol = names.length > 1 ? names[0] : collection;
  const iconName = names.length > 1 ? names[1] : names[0];

  switch (iconCol) {
    case 'Custom':
      return (
        <CustomIcon name={iconName} size={size} color={color} style={style} />
      );
    case 'AntDesign':
      return (
        <AntDesign name={iconName} size={size} color={color} style={style} />
      );
    case 'FontAwesome':
      return (
        <FontAwesome name={iconName} size={size} color={color} style={style} />
      );
    case 'FontAwesome5':
      return (
        <FontAwesome5 name={iconName} size={size} color={color} style={style} />
      );
    case 'Ionicons':
      return (
        <Ionicons name={iconName} size={size} color={color} style={style} />
      );
    case 'MaterialCommunityIcons':
      return (
        <MaterialCommunityIcons
          name={iconName}
          size={size}
          color={color}
          style={style}
        />
      );
    case 'MaterialIcons':
      return (
        <MaterialIcons
          name={iconName}
          size={size}
          color={color}
          style={style}
        />
      );
    case 'SimpleLineIcons':
      return (
        <SimpleLineIcons
          name={iconName}
          size={size}
          color={color}
          style={style}
        />
      );
  }
  return null;
}
