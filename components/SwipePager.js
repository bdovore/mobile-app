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
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Easing,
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
const SwipeVelocity = 400;
// Left edge of the screen, from which iOS goes back to the previous screen
const BackEdgeWidth = 50;
const SlideDuration = 220;
// The pages around the one shown are created once it is still, not to slow
// down its opening nor the slide
export const PreloadDelay = 300;
// Time a page reached from another one must be shown before its data is asked
// to the server: nothing is sent for the pages only passed by
export const BROWSE_FETCH_DELAY = 300;

// Each page is moved by itself: inside a single view moved out of the screen,
// the page shown would not exist for the screen readers of Android
function Page({position, left, active, children}) {
  const translateX = useMemo(
    () => Animated.add(position, left),
    [position, left],
  );
  return (
    <Animated.View
      testID={active ? 'pager-page' : 'pager-neighbour'}
      style={[StyleSheet.absoluteFill, {transform: [{translateX}]}]}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}>
      {children}
    </Animated.View>
  );
}

// Shows one page of a sequence, and changes it with an horizontal swipe: to
// the left for the next one. The pages are side by side, and slide together:
// the previous and next ones are already there when the finger moves.
// - index, count: page shown, and number of pages
// - onChange(index): must change the page shown
// - renderPage(index, change): content of a page; change(-1 or 1) goes to the
//   previous or next page, for its buttons
// - pageKey(index): key of a page
export function SwipePager({index, count, onChange, pageKey, renderPage}) {
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width);
  const [position] = useState(() => new Animated.Value(-index * width));
  // Page shown, or to which the pages are sliding
  const target = useRef(index);
  // Page whose neighbours are created
  const [center, setCenter] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setCenter(index), PreloadDelay);
    return () => clearTimeout(timer);
  }, [index]);

  // Changed from elsewhere, or screen rotated: without any slide
  const lastWidth = useRef(width);
  useLayoutEffect(() => {
    if (target.current !== index || lastWidth.current !== width) {
      target.current = index;
      lastWidth.current = width;
      position.setValue(-index * width);
    }
  }, [index, width, position]);

  const slide = () =>
    Animated.timing(position, {
      toValue: -target.current * width,
      duration: SlideDuration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

  const canChange = direction =>
    target.current + direction >= 0 && target.current + direction < count;

  const change = direction => {
    if (canChange(direction)) {
      Keyboard.dismiss();
      target.current += direction;
      // Before the render of the new page, which must not delay the slide
      slide();
      onChange(target.current);
    } else {
      slide();
    }
  };

  const gesture = Gesture.Pan()
    .withTestId('pager-pan')
    .runOnJS(true)
    .activeOffsetX([-ActivationDistance, ActivationDistance])
    .failOffsetY([-MaxVerticalMove, MaxVerticalMove])
    .onStart(() => setCenter(target.current))
    .onUpdate(({translationX}) => {
      const resistance = canChange(translationX < 0 ? 1 : -1) ? 1 : 0.2;
      position.setValue(-target.current * width + translationX * resistance);
    })
    .onEnd(({translationX, velocityX}, success) => {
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
        slide();
      }
    });
  if (Platform.OS === 'ios') {
    gesture.hitSlop({left: -BackEdgeWidth});
  }

  // The page shown, and the ones around once they are needed
  const pages = [index];
  if (center !== null) {
    pages.push(center - 1, center, center + 1);
  }
  const shownPages = [...new Set(pages)]
    .filter(page => page >= 0 && page < count)
    .sort((a, b) => a - b);

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={styles.container}
        testID="pager"
        onLayout={({nativeEvent}) => {
          if (nativeEvent.layout.width > 0) {
            setWidth(nativeEvent.layout.width);
          }
        }}>
        {shownPages.map(page => (
          <Page
            key={pageKey(page)}
            position={position}
            left={page * width}
            active={page === index}>
            {renderPage(page, change)}
          </Page>
        ))}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, overflow: 'hidden'},
});
