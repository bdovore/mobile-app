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
import React, {useLayoutEffect, useRef, useState} from 'react';
import {
  Animated,
  Keyboard,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';

// Horizontal move from which a touch changes the page. The lists scrolling
// horizontally in the page start before: they keep their own gesture.
const ActivationDistance = 20;
// Vertical move from which a touch only scrolls the page
const MaxVerticalMove = 12;
// Part of the width, or speed (points per second), changing the page
const SwipeRatio = 0.25;
const SwipeVelocity = 600;
// Left edge of the screen, from which iOS goes back to the previous screen
const BackEdgeWidth = 50;
const SlideDuration = 180;

// Shows one page of a sequence, and changes it with an horizontal swipe: to
// the left for the next one. 'children' is a function giving the page from
// the function changing it (-1: previous, 1: next), for its buttons.
// - pageKey: key of the page shown, its content is created again when it changes
// - hasPrevious, hasNext: at the ends, the page resists then comes back
// - onChange(-1 or 1): must change the page shown
export function SwipePager({
  pageKey,
  hasPrevious,
  hasNext,
  onChange,
  children,
}) {
  const {width} = useWindowDimensions();
  const [offset] = useState(() => new Animated.Value(0));
  // Side from which the next page enters, once the current one has left
  const entering = useRef(0);
  // A page is leaving or entering: the other changes are ignored
  const changing = useRef(false);

  const slideTo = (toValue, callback) =>
    Animated.timing(offset, {
      toValue,
      duration: SlideDuration,
      useNativeDriver: true,
    }).start(callback);

  const canChange = direction => (direction > 0 ? hasNext : hasPrevious);

  const change = direction => {
    if (changing.current) {
      return;
    }
    if (!canChange(direction)) {
      slideTo(0);
      return;
    }
    changing.current = true;
    entering.current = direction;
    Keyboard.dismiss();
    slideTo(-direction * width, () => onChange(direction));
  };

  // Before the new page is drawn: it enters from the other side
  useLayoutEffect(() => {
    if (entering.current) {
      offset.setValue(entering.current * width);
      entering.current = 0;
      slideTo(0, () => {
        changing.current = false;
      });
    }
    // Only when the page changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);

  const gesture = Gesture.Pan()
    .withTestId('pager-pan')
    .runOnJS(true)
    .activeOffsetX([-ActivationDistance, ActivationDistance])
    .failOffsetY([-MaxVerticalMove, MaxVerticalMove])
    .onUpdate(({translationX}) => {
      if (!changing.current) {
        const resistance = canChange(translationX < 0 ? 1 : -1) ? 1 : 0.2;
        offset.setValue(translationX * resistance);
      }
    })
    .onEnd(({translationX, velocityX}, success) => {
      if (changing.current) {
        return;
      }
      const direction = translationX < 0 ? 1 : -1;
      // Not if the finger finally went back
      const velocity = -direction * velocityX;
      const swiped =
        velocity > SwipeVelocity ||
        (Math.abs(translationX) > width * SwipeRatio &&
          velocity > -SwipeVelocity);
      if (success && swiped) {
        change(direction);
      } else {
        slideTo(0);
      }
    });
  if (Platform.OS === 'ios') {
    gesture.hitSlop({left: -BackEdgeWidth});
  }

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.container}>
        <Animated.View
          key={pageKey}
          testID="pager-page"
          style={[styles.page, {transform: [{translateX: offset}]}]}>
          {children(change)}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, overflow: 'hidden'},
  page: {flex: 1},
});
