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

import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Animated,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {CommonStyles} from '../styles/CommonStyles';
import {Icon} from '../components/Icon';
import {LoadingImage} from '../components/LoadingImage';
import {useLatestCallback} from '../hooks/useLatestCallback';

const MAX_SCALE = 4;
// Zoom of a double tap
const DOUBLE_TAP_SCALE = 2.5;
const ZOOM_DURATION = 200;

function ImageScreen({route, navigation}) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // Size of the view, also after a rotation, and real size of the image
  const [size, setSize] = useState({
    width: window.width,
    height: window.height,
  });
  const imageSize = useRef(null);
  const [zoomed, setZoomed] = useState(false);

  // Zoom, and offset of the center of the image from the one of the screen
  const view = useRef({scale: 1, x: 0, y: 0});
  const [scale] = useState(() => new Animated.Value(1));
  const [translateX] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(0));

  // The image can be moved until its edges reach the ones of the screen
  const limitTo = (offset, imageLength, length) => {
    const max = Math.max(0, (imageLength - length) / 2);
    return Math.max(-max, Math.min(offset, max));
  };

  const show = (newScale, x, y, animated = false) => {
    const next = Math.max(1, Math.min(newScale, MAX_SCALE));
    // Size of the image shown without zoom ('contain')
    const image = imageSize.current ?? size;
    const ratio = Math.min(
      size.width / image.width,
      size.height / image.height,
    );
    view.current = {
      scale: next,
      x: limitTo(x, image.width * ratio * next, size.width),
      y: limitTo(y, image.height * ratio * next, size.height),
    };
    const values = [
      [scale, view.current.scale],
      [translateX, view.current.x],
      [translateY, view.current.y],
    ];
    if (animated) {
      Animated.parallel(
        values.map(([value, toValue]) =>
          Animated.timing(value, {
            toValue,
            duration: ZOOM_DURATION,
            useNativeDriver: false,
          }),
        ),
      ).start();
    } else {
      values.forEach(([value, toValue]) => value.setValue(toValue));
    }
    setZoomed(next > 1);
  };

  // Kept in the screen after a rotation
  const showAgain = useLatestCallback(() => {
    const {scale: current, x, y} = view.current;
    show(current, x, y);
  });
  useEffect(() => {
    showAgain();
  }, [size, showAgain]);

  const pinchGesture = Gesture.Pinch()
    .withTestId('image-pinch')
    .runOnJS(true)
    .onChange(event => {
      const {scale: current, x, y} = view.current;
      const next = Math.max(
        1,
        Math.min(current * event.scaleChange, MAX_SCALE),
      );
      // The point at the center of the screen stays there
      show(next, (x * next) / current, (y * next) / current);
    });

  // Only once zoomed: the gesture closing the screen (iOS) works otherwise
  const panGesture = Gesture.Pan()
    .withTestId('image-pan')
    .runOnJS(true)
    .enabled(zoomed)
    .onChange(event => {
      const {scale: current, x, y} = view.current;
      show(current, x + event.changeX, y + event.changeY);
    });

  // Zooms in on the point touched, or shows the whole image again
  const doubleTapGesture = Gesture.Tap()
    .withTestId('image-double-tap')
    .runOnJS(true)
    .numberOfTaps(2)
    .onEnd((event, success) => {
      if (!success) {
        return;
      }
      if (view.current.scale > 1) {
        show(1, 0, 0, true);
      } else {
        show(
          DOUBLE_TAP_SCALE,
          (size.width / 2 - event.x) * (DOUBLE_TAP_SCALE - 1),
          (size.height / 2 - event.y) * (DOUBLE_TAP_SCALE - 1),
          true,
        );
      }
    });

  const composedGesture = Gesture.Simultaneous(
    pinchGesture,
    panGesture,
    doubleTapGesture,
  );

  const onLayout = event => {
    const {width, height} = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setSize(current =>
        current.width === width && current.height === height
          ? current
          : {width, height},
      );
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        style={[styles.closeButton, {top: insets.top + 12, right: 16}]}
        accessibilityRole="button"
        accessibilityLabel="Fermer">
        <Icon name="Ionicons/close" size={28} color="white" />
      </TouchableOpacity>
      <GestureDetector gesture={composedGesture}>
        <Animated.View
          testID="image-area"
          style={styles.flex}
          onLayout={onLayout}>
          <Animated.View
            testID="image-zoomed"
            style={[
              styles.flex,
              {
                // Moved after the zoom, to follow the finger
                transform: [{translateX}, {translateY}, {scale}],
              },
            ]}>
            <LoadingImage
              source={{uri: route.params.source}}
              style={size}
              onLoad={event => {
                const {width, height} = event.nativeEvent.source ?? {};
                imageSize.current =
                  width > 0 && height > 0 ? {width, height} : null;
              }}
              resizeMode="contain"
              placeholder={<ActivityIndicator size="small" color="white" />}
            />
          </Animated.View>
        </Animated.View>
      </GestureDetector>
      {route.params.copyright ? (
        <Text style={[CommonStyles.smallerText, styles.copyright]}>
          © {route.params.copyright}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'black',
    flex: 1,
  },
  flex: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButton: {
    position: 'absolute',
    zIndex: 2,
    padding: 8,
    // Seen over a light image too
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  copyright: {
    color: 'gray',
    position: 'absolute',
    bottom: 4,
    left: 4,
  },
});

export default ImageScreen;
