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

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';

import {getMenuTheme} from '../styles/MenuTheme';

const HandleSize = 44;
// The handle is away from the edge of the screen, where Android catches the
// swipes for its back gesture
const HandleRight = 14;
const HandleMargin = 8;
const HideDelay = 1500;
// Wheel whose center is beyond the right edge of the screen: only its edge is
// visible, with the letters along it
export const WheelRadius = 300;
export const WheelDepth = 64; // visible width of the wheel
// The selected letter is under the handle, which goes to the middle of the
// wheel when it is held
const LetterRadius = WheelRadius - WheelDepth + HandleRight + HandleSize / 2;
// Distance between two letters along the edge: also the one the finger moves
// to turn the wheel of a letter, unless the next (or previous) letters would
// not be within the height of the list below (or above) the finger
export const LetterSpacing = 40;
const MinFingerStep = 8;
// Part of the room of the finger needed to go through the letters: the last
// one comes before the edge of the list
const FingerRoom = 0.85;
const LetterAngle = LetterSpacing / LetterRadius;
// Letters displayed around the selected one (within a quarter of turn)
const SideLetters = Math.floor(Math.PI / 2 / LetterAngle);
const LetterSize = 30;
// Fog on the letters away from the selected one: their color goes to the one
// of the wheel
const FogByLetter = 0.35;
const MaxFog = 0.92;

// Fog (0: none, 1: the letter disappears) of a letter at 'distance' letters
// of the selected one (none for the selected one and, when the wheel stops,
// its neighbors)
export const getLetterFog = distance =>
  distance < 0.5 ? 0 : Math.min(MaxFog, (distance - 0.5) * FogByLetter);

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.substring(i, i + 2), 16));

// Style of a letter in the fog: color between the one of the text and the
// one of the wheel, and transparent
export const foggedTextStyle = (textColor, wheelColor, fog) => {
  const text = rgb(textColor);
  const wheelRgb = rgb(wheelColor);
  const mixed = text
    .map((value, i) => Math.round(value + (wheelRgb[i] - value) * fog))
    .join(', ');
  return {color: `rgba(${mixed}, ${1 - fog * 0.8})`};
};
// Long labels (years) are smaller, and wider in the wheel
export const labelFontSize = (label, fontSize) =>
  String(label ?? '').length > 3
    ? fontSize - 5
    : String(label ?? '').length > 2
    ? fontSize - 3
    : fontSize;
const LongLetterSize = 44;
const letterWidth = label =>
  String(label ?? '').length > 2 ? LongLetterSize : LetterSize;

// Size of the handle in the middle of the wheel: the selected letter
const HeldHandleScale = 1.25;

// Alphabetical index of a long list, only shown while the list scrolls: a
// handle on the right, at the height of the position in the list, displays
// the letter of the items at the top of the list. Holding it shows the edge
// of a wheel, centered on the height of the list, with the letters that have
// items: moving the finger down turns it to the next letters, as the handle
// goes down along the list; the wheel follows the finger, the next letters
// coming from above. The letter that comes in the middle takes the list to
// its first item (onSelect). The wheel stops at the first and the last
// letter.
// The letters can also be other short labels, such as years or ratings, for
// the lists sorted by another criterion than a name ('accessibilityLabel'
// tells what they are).
// The parent calls ref.onScroll({offset, contentHeight, viewHeight}) at each
// scroll of the list; letterAt(offset) gives the letter of the items at this
// offset. 'top' leaves room for the list header, under the handle.
export const AlphabetIndexWheel = forwardRef(function AlphabetIndexWheel(
  {
    letters,
    letterAt,
    onSelect,
    top = 0,
    accessibilityLabel = 'Index alphabétique',
  },
  ref,
) {
  const theme = getMenuTheme();
  const [size, setSize] = useState({width: 0, height: 0});
  const [visible, setVisible] = useState(false);
  const [fraction, setFraction] = useState(0); // position in the list
  const [letter, setLetter] = useState(() => letterAt(0));
  // Float index of the letter in front of the handle, while the wheel is shown
  const [wheel, setWheel] = useState(null);
  const shown = useRef(new Animated.Value(0)).current;
  // From the place of the handle in the list (0) to the middle of the wheel (1)
  const opening = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef(null);
  const lastOffset = useRef(0);
  const drag = useRef(null); // {start, startY, index} while the wheel turns

  const animate = toValue =>
    Animated.timing(shown, {
      toValue,
      duration: toValue ? 150 : 300,
      useNativeDriver: true,
    }).start();

  const scheduleHide = () => {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!drag.current) {
        animate(0);
        setVisible(false);
      }
    }, HideDelay);
  };

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  // New sort: letter of the items at the same place
  useEffect(() => setLetter(letterAt(lastOffset.current)), [letterAt]);

  // Scroll of the list while the wheel turns, for the handle after it
  const pendingScroll = useRef(null);

  useImperativeHandle(ref, () => ({
    onScroll: scrollEvent => {
      if (drag.current) {
        pendingScroll.current = scrollEvent; // the handle stays in the wheel
        return;
      }
      const {offset, contentHeight, viewHeight} = scrollEvent;
      lastOffset.current = offset;
      const range = contentHeight - viewHeight;
      setFraction(range > 0 ? Math.max(0, Math.min(1, offset / range)) : 0);
      setLetter(letterAt(offset));
      if (!visible) {
        setVisible(true);
        animate(1);
      }
      scheduleHide();
    },
  }));

  const count = letters.length;
  const currentIndex = Math.max(0, letters.indexOf(letter));

  const {width, height} = size;
  // The handle goes from the top to the bottom of the list, under its header
  // (the wheel can go over it)
  const handleRange = Math.max(0, height - top - HandleSize - 2 * HandleMargin);
  const handleTop = top + HandleMargin + fraction * handleRange;
  const handleY = handleTop + HandleSize / 2;
  // Center of the wheel: beyond the right edge, in the middle of the list
  const wheelX = width + WheelRadius - WheelDepth;
  const wheelY = height / 2;

  // Move of the finger for a letter, from the handle: 'letters' letters within
  // 'room' (at most the spacing of the letters)
  const fingerStep = (room, letterCount) =>
    letterCount > 0
      ? Math.max(
          MinFingerStep,
          Math.min(LetterSpacing, (FingerRoom * room) / letterCount),
        )
      : LetterSpacing;

  const animateOpening = toValue =>
    Animated.timing(opening, {
      toValue,
      duration: 150,
      useNativeDriver: true,
    }).start();

  const select = index => {
    if (index !== drag.current.index) {
      drag.current.index = index;
      setLetter(letters[index]);
      ReactNativeHapticFeedback.trigger('selection', {
        enableVibrateFallback: false,
      });
      onSelect(letters[index]);
    }
  };

  const onGrant = event => {
    clearTimeout(hideTimer.current);
    pendingScroll.current = null;
    // The finger goes through the next letters below it, and the previous
    // ones above it, within the list
    drag.current = {
      start: currentIndex,
      startY: event.nativeEvent.pageY,
      index: currentIndex,
      downStep: fingerStep(
        height - HandleMargin - handleY,
        count - 1 - currentIndex,
      ),
      upStep: fingerStep(handleY - top - HandleMargin, currentIndex),
    };
    setWheel(currentIndex);
    animateOpening(1);
  };

  const onMove = event => {
    const {start, startY, downStep, upStep} = drag.current;
    // Down: next letters
    const move = event.nativeEvent.pageY - startY;
    const position = Math.max(
      0,
      Math.min(count - 1, start + move / (move > 0 ? downStep : upStep)),
    );
    setWheel(position);
    select(Math.round(position));
  };

  const onRelease = () => {
    drag.current = null;
    setWheel(null);
    // Back to the place of the list where the wheel took it
    if (pendingScroll.current) {
      const {offset, contentHeight, viewHeight} = pendingScroll.current;
      pendingScroll.current = null;
      lastOffset.current = offset;
      const range = contentHeight - viewHeight;
      setFraction(range > 0 ? Math.max(0, Math.min(1, offset / range)) : 0);
    }
    animateOpening(0);
    scheduleHide();
  };

  // Screen readers: swipe up or down to go to the previous or next letter
  const onAccessibilityAction = event => {
    const direction = event.nativeEvent.actionName === 'increment' ? 1 : -1;
    const index = Math.max(0, Math.min(count - 1, currentIndex + direction));
    drag.current = {index: currentIndex};
    select(index);
    drag.current = null;
  };

  const open = wheel !== null;
  const selectedIndex = open ? Math.round(wheel) : currentIndex;

  // Letters along the edge (in the wheel), around the one in the middle: the
  // next ones above, the wheel turning down to them; the farther, the more in
  // the fog
  const wheelLetters = [];
  if (open) {
    for (
      let i = selectedIndex - SideLetters;
      i <= selectedIndex + SideLetters;
      i++
    ) {
      if (i >= 0 && i < count) {
        const angle = (wheel - i) * LetterAngle;
        if (Math.abs(angle) < Math.PI / 2) {
          const selected = i === selectedIndex;
          const fog = getLetterFog(Math.abs(i - wheel));
          const labelWidth = letterWidth(letters[i]);
          wheelLetters.push(
            <View
              key={letters[i]}
              style={[
                styles.letter,
                {
                  width: labelWidth,
                  left:
                    WheelRadius -
                    LetterRadius * Math.cos(angle) -
                    labelWidth / 2,
                  top:
                    WheelRadius +
                    LetterRadius * Math.sin(angle) -
                    LetterSize / 2,
                  backgroundColor: selected ? theme.accent : 'transparent',
                  // The handle is on it
                  opacity: selected ? 0 : 1,
                  transform: [{rotate: `${angle}rad`}],
                },
              ]}>
              <Text
                style={[
                  styles.letterText,
                  {fontSize: labelFontSize(letters[i], 16)},
                  selected
                    ? {color: 'white'}
                    : fog > 0
                    ? foggedTextStyle(theme.text, theme.card, fog)
                    : {color: theme.text},
                ]}>
                {letters[i]}
              </Text>
            </View>,
          );
        }
      }
    }
  }

  return (
    <View
      style={styles.container}
      pointerEvents="box-none"
      onLayout={event => {
        const layout = event.nativeEvent.layout;
        setSize({width: layout.width, height: layout.height});
      }}>
      {open ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View
            style={[
              styles.wheel,
              {
                left: wheelX - WheelRadius,
                top: wheelY - WheelRadius,
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
            ]}>
            {wheelLetters}
          </View>
        </View>
      ) : null}
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        accessibilityElementsHidden={!visible}
        importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
        style={[
          styles.handle,
          {
            top: handleTop,
            opacity: shown,
            backgroundColor: theme.accent,
            transform: [
              {
                translateX: shown.interpolate({
                  inputRange: [0, 1],
                  outputRange: [HandleSize, 0],
                }),
              },
              // Held, it goes to the middle of the wheel: the selected letter,
              // bigger
              {
                translateY: opening.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, wheelY - handleY],
                }),
              },
              {
                scale: opening.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, HeldHandleScale],
                }),
              },
            ],
          },
        ]}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onRelease}
        onResponderTerminate={onRelease}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{text: letter ?? ''}}
        accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
        onAccessibilityAction={onAccessibilityAction}>
        <Text
          style={[styles.handleText, {fontSize: labelFontSize(letter, 18)}]}
          numberOfLines={1}>
          {letter ?? ''}
        </Text>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  handle: {
    position: 'absolute',
    right: HandleRight,
    width: HandleSize,
    height: HandleSize,
    borderRadius: HandleSize / 2,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 10, // over the wheel
    shadowColor: 'black',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: {width: 0, height: 2},
  },
  handleText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '700',
  },
  wheel: {
    position: 'absolute',
    width: 2 * WheelRadius,
    height: 2 * WheelRadius,
    borderRadius: WheelRadius,
    borderWidth: StyleSheet.hairlineWidth,
    elevation: 8,
    shadowColor: 'black',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: {width: -2, height: 0},
  },
  letter: {
    position: 'absolute',
    width: LetterSize,
    height: LetterSize,
    borderRadius: LetterSize / 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  letterText: {
    fontSize: 16,
    fontWeight: '700',
  },
});
