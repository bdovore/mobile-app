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

const LabelHeight = 14;

// Axis label written diagonally (-45°), its end anchored at the top center of
// its cell. The rotation is done around the top right corner by composing
// fixed translations around a center rotation: transformOrigin and percentage
// offsets are not reliably applied to rotated texts on iOS.
export function DiagonalLabel({width, top = 6, style, children}) {
  return (
    <View style={[styles.anchor, {top}]}>
      <View
        style={[
          styles.label,
          {
            width,
            transform: [
              {translateX: width / 2},
              {translateY: -LabelHeight / 2},
              {rotate: '-45deg'},
              {translateX: -width / 2},
              {translateY: LabelHeight / 2},
            ],
          },
        ]}>
        <Text numberOfLines={1} style={[styles.text, style]}>
          {children}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    alignSelf: 'center',
    width: 0,
    height: 0,
  },
  label: {
    position: 'absolute',
    top: 0,
    right: 0,
    height: LabelHeight,
  },
  text: {
    fontSize: 11,
    lineHeight: LabelHeight,
    textAlign: 'right',
  },
});
