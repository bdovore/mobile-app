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

/* Contenu affiché par-dessus l'écran, sur un fond assombri : il entre par le
 * bas, et se ferme en touchant le fond, en le faisant glisser ou avec le bouton
 * retour. Remplace react-native-modal, qui n'est plus maintenu et plante avec
 * React Native 0.89 (InteractionManager supprimé).
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  BackHandler,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import {useLatestCallback} from '../hooks/useLatestCallback';

// Distance the content must be dragged to be closed, and move from which a
// touch is a drag instead of a press
export const SwipeThreshold = 100;
const DragThreshold = 4;

const DragHandlers = createContext(null);

// Part of a scrollable content (see 'scrollable') by which it is dragged to be
// closed: its handle and its title
export function DragArea({children, ...props}) {
  return (
    <View {...props} {...useContext(DragHandlers)}>
      {children}
    </View>
  );
}

export function AnimatedModal({
  isVisible = false,
  onClose = () => {},
  // Once the closing animation is over and the content removed
  onHidden = () => {},
  // false: drawn inside the parent view, instead of over the whole window
  coverScreen = true,
  // The content also fades while it slides
  fade = false,
  backdropOpacity = 0.7,
  openDuration = 300,
  closeDuration = 300,
  swipeDirections = ['down'],
  // The content scrolls: it is only dragged by its DragArea. Dragged from
  // anywhere, it would take the finger over from the scroll, which would then
  // not move or would close the modal.
  scrollable = false,
  style,
  children,
}) {
  const {width, height} = useWindowDimensions();
  // Stays true during the closing animation
  const [mounted, setMounted] = useState(isVisible);
  if (isVisible && !mounted) {
    setMounted(true);
  }
  // On Android, the native window keeps for good the status bar style that the
  // screen has when it opens: it only opens once this style is applied.
  const waitsStyle = coverScreen && Platform.OS === 'android';
  const [styled, setStyled] = useState(false);
  useEffect(() => {
    if (!mounted || !waitsStyle) {
      return;
    }
    const frame = requestAnimationFrame(() => setStyled(true));
    return () => {
      cancelAnimationFrame(frame);
      setStyled(false);
    };
  }, [mounted, waitsStyle]);

  // Offset of the content from its place, and visibility of the backdrop
  const [offset] = useState(() => new Animated.ValueXY({x: 0, y: height}));
  const [shown] = useState(() => new Animated.Value(0));
  const swipedRight = useRef(false);

  const animate = (to, visibility, duration, callback) =>
    Animated.parallel([
      Animated.timing(offset, {toValue: to, duration, useNativeDriver: false}),
      Animated.timing(shown, {
        toValue: visibility,
        duration,
        useNativeDriver: false,
      }),
    ]).start(callback);

  const open = useLatestCallback(() => {
    swipedRight.current = false;
    animate({x: 0, y: 0}, 1, openDuration);
  });
  const hide = useLatestCallback(() => {
    const to = swipedRight.current ? {x: width, y: 0} : {x: 0, y: height};
    animate(to, 0, closeDuration, ({finished}) => {
      // Not finished: opened again meanwhile
      if (finished) {
        offset.setValue({x: 0, y: height});
        setMounted(false);
      }
    });
  });
  const close = useLatestCallback(onClose);
  const hidden = useLatestCallback(onHidden);

  useEffect(() => {
    if (isVisible) {
      open();
    } else if (mounted) {
      hide();
    }
    // Only when the visibility asked changes, not at the end of the animation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisible]);

  const wasMounted = useRef(false);
  useEffect(() => {
    if (wasMounted.current && !mounted) {
      hidden();
    }
    wasMounted.current = mounted;
  }, [mounted, hidden]);

  // The native modal has its own back button handling (onRequestClose)
  useEffect(() => {
    if (coverScreen || !isVisible) {
      return;
    }
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        close();
        return true;
      },
    );
    return () => subscription.remove();
  }, [coverScreen, isVisible, close]);

  const isDrag = ({dx, dy}) =>
    Math.abs(dx) >= DragThreshold || Math.abs(dy) >= DragThreshold;
  // Distance dragged in an allowed direction
  const dragged = ({dx, dy}) => {
    const right = Math.abs(dx) > Math.abs(dy);
    const allowed = swipeDirections.includes(right ? 'right' : 'down');
    return {right, distance: allowed ? Math.max(0, right ? dx : dy) : 0};
  };
  const onDrag = useLatestCallback((event, gesture) => {
    const {right, distance} = dragged(gesture);
    offset.setValue(right ? {x: distance, y: 0} : {x: 0, y: distance});
    shown.setValue(1 - Math.min(1, distance / (right ? width : height)));
  });
  const onDrop = useLatestCallback((event, gesture) => {
    const {right, distance} = dragged(gesture);
    if (distance > SwipeThreshold) {
      swipedRight.current = right;
      close();
    } else {
      open();
    }
  });
  const [panResponder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (event, gesture) => isDrag(gesture),
      onPanResponderMove: onDrag,
      onPanResponderRelease: onDrop,
      onPanResponderTerminate: open,
    }),
  );

  if (!mounted) {
    return null;
  }

  const content = (
    <>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.backdrop,
          {opacity: Animated.multiply(shown, backdropOpacity)},
        ]}>
        <Pressable
          testID="modal-backdrop"
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessible={false}
        />
      </Animated.View>
      <Animated.View
        testID="modal-content"
        {...(scrollable ? null : panResponder.panHandlers)}
        pointerEvents="box-none"
        style={[
          styles.content,
          style,
          fade && {opacity: shown},
          {transform: offset.getTranslateTransform()},
        ]}>
        <DragHandlers.Provider value={panResponder.panHandlers}>
          {children}
        </DragHandlers.Provider>
      </Animated.View>
    </>
  );

  return coverScreen ? (
    <>
      {/* The backdrop darkens the whole screen */}
      <StatusBar barStyle="light-content" />
      {(styled || !waitsStyle) && (
        <Modal
          transparent={true}
          animationType="none"
          supportedOrientations={['portrait', 'landscape']}
          onRequestClose={close}>
          {content}
        </Modal>
      )}
    </>
  ) : (
    <View
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, styles.inline]}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: 'black',
  },
  content: {
    flex: 1,
  },
  inline: {
    zIndex: 2,
  },
});
