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

import React, {useRef} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import Icons from '@react-native-vector-icons/material-design-icons/static';

import {CommonStyles} from '../styles/CommonStyles';
import * as Helpers from '../api/Helpers';
import Star from './Star';

const STAR_COUNT = 5;
const EDIT_STAR_COLOR = '#f1c40f';

// Note (from 0.5 to 5, by half star) under the finger at the given position
export function noteAtPosition(x, width) {
  if (!(width > 0)) {
    return 0.5;
  }
  const halfStars = Math.ceil((x / width) * STAR_COUNT * 2);
  return Math.min(STAR_COUNT, Math.max(0.5, halfStars / 2));
}

// Stars to give a note by half star, by tapping or sliding the finger: the
// note is updated while sliding. Drawn with the same icons as the view only
// stars.
function StarRatingInput({note, onChange, imageSize}) {
  const width = useRef(0);
  // Horizontal position of the row on the screen, known once touched
  const rowX = useRef(0);
  const current = useRef(note);
  current.current = note;

  const update = x => {
    const value = noteAtPosition(x, width.current);
    if (value !== current.current) {
      current.current = value;
      ReactNativeHapticFeedback.trigger('selection', {
        enableVibrateFallback: false,
      });
      onChange?.(value);
    }
  };
  const step = delta =>
    onChange?.(Math.min(STAR_COUNT, Math.max(0.5, current.current + delta)));

  return (
    <View
      style={styles.row}
      onLayout={event => (width.current = event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      // The sheet must not take the slide over (it closes on a right swipe)
      onResponderTerminationRequest={() => false}
      // locationX is relative to the view under the finger, which is not the
      // row any more once the finger leaves it: the position is computed from
      // pageX, the row position being known when the touch starts on it
      onResponderGrant={event => {
        rowX.current = event.nativeEvent.pageX - event.nativeEvent.locationX;
        update(event.nativeEvent.locationX);
      }}
      onResponderMove={event => update(event.nativeEvent.pageX - rowX.current)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Note"
      accessibilityValue={{text: note + ' étoiles sur 5'}}
      accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
      onAccessibilityAction={event =>
        step(event.nativeEvent.actionName === 'increment' ? 0.5 : -0.5)
      }>
      {/* The positions are relative to the row only if the stars do not
          receive the touches */}
      <View style={styles.row} pointerEvents="none">
        {Array.from({length: STAR_COUNT}, (_, i) => (
          <Icons
            key={i}
            name={
              note >= i + 1
                ? 'star'
                : note >= i + 0.5
                ? 'star-half-full'
                : 'star-outline'
            }
            size={imageSize * 1.25}
            color={EDIT_STAR_COLOR}
          />
        ))}
      </View>
    </View>
  );
}

export function RatingStars({
  note,
  nbNotes,
  editable,
  callback,
  style,
  showRate,
  starColor = CommonStyles.ratingStarColor.color,
  imageSize = 20,
}) {
  // Note: in view only mode we use the simple & fast Star component.
  // In edit mode, the stars are shown even without note (to give one).
  return editable || (note && note > 0) ? (
    <View style={[{alignItems: 'baseline'}, style]}>
      {editable ? (
        <View style={{flexDirection: 'column'}}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <StarRatingInput
              note={note}
              onChange={callback}
              imageSize={imageSize}
            />
            {showRate && (
              <Text
                style={[
                  CommonStyles.defaultText,
                  {marginLeft: 10, minWidth: 28},
                ]}>
                {Number.parseFloat(note).toFixed(1)}
              </Text>
            )}
          </View>
          {showRate && (
            <Text
              style={[
                CommonStyles.defaultText,
                CommonStyles.center,
                {marginTop: 3},
              ]}>
              {Helpers.noteToString(note)}{' '}
              {nbNotes > 0
                ? ' (' + Helpers.pluralWord(nbNotes, 'note') + ')'
                : null}
            </Text>
          )}
        </View>
      ) : (
        <View style={{flexDirection: 'row'}}>
          <Star
            score={Math.min(parseFloat(note) || 0, 10)}
            totalScore={10}
            style={{width: 100, height: 20, marginRight: 10}}
            starColor={starColor}
          />
          {showRate && (
            <Text style={[CommonStyles.defaultText, {marginTop: 1}]}>
              {(Number.parseFloat(note) / 2).toFixed(1)}
            </Text>
          )}
          {showRate && nbNotes > 0 ? (
            <Text
              style={[
                CommonStyles.defaultText,
                CommonStyles.evenSmallerText,
                {marginLeft: 5, marginTop: 1},
              ]}>
              {Helpers.pluralWord(nbNotes, 'note')}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  ) : null;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
});
