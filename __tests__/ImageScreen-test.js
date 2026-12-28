/* Tests of the full screen image (ImageScreen): zoom with two fingers or with
 * a double tap, and move of the zoomed image, which follows the finger and
 * never leaves the screen.
 */
import React from 'react';
import {Image, StyleSheet} from 'react-native';
import {State} from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import renderer, {act} from 'react-test-renderer';

import ImageScreen from '../screens/ImageScreen';

let tree;
const node = testID => tree.root.findAllByProps({testID})[0];
const layout = (width, height) =>
  act(async () =>
    node('image-area').props.onLayout({nativeEvent: {layout: {width, height}}}),
  );
// {translateX, translateY, scale} of the image, in the order they are applied
const transform = () =>
  StyleSheet.flatten(node('image-zoomed').props.style).transform.map(entry => {
    const [[name, value]] = Object.entries(entry);
    return [name, typeof value === 'number' ? value : value.__getValue()];
  });
const values = () => Object.fromEntries(transform());

beforeEach(async () => {
  // The gestures are updated in a microtask after each render
  jest.useFakeTimers({doNotFake: ['queueMicrotask']});
  await act(async () => {
    tree = renderer.create(
      <SafeAreaInsetsContext.Provider
        value={{top: 0, bottom: 0, left: 0, right: 0}}>
        <ImageScreen
          route={{params: {source: 'https://exemple/couverture.jpg'}}}
          navigation={{goBack: jest.fn()}}
        />
      </SafeAreaInsetsContext.Provider>,
    );
  });
  // A cover as wide as the screen, 600 high once shown on a height of 800
  await layout(400, 800);
  await act(async () =>
    tree.root
      .findByType(Image)
      .props.onLoad({nativeEvent: {source: {width: 200, height: 300}}}),
  );
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

const pinch = scale =>
  act(async () =>
    fireGestureHandler(getByGestureTestId('image-pinch'), [
      {state: State.BEGAN, scale: 1},
      {state: State.ACTIVE, scale: 1},
      {scale},
      {state: State.END, scale},
    ]),
  );
const pan = (translationX, translationY) =>
  act(async () =>
    fireGestureHandler(getByGestureTestId('image-pan'), [
      {state: State.BEGAN, translationX: 0, translationY: 0},
      {state: State.ACTIVE, translationX: 0, translationY: 0},
      {translationX, translationY},
      {state: State.END, translationX, translationY},
    ]),
  );
const doubleTap = (x, y) =>
  act(async () => {
    fireGestureHandler(getByGestureTestId('image-double-tap'), [
      {state: State.BEGAN, x, y},
      {state: State.ACTIVE, x, y},
      {state: State.END, x, y},
    ]);
    jest.advanceTimersByTime(1000);
  });

it('moves the zoomed image as much as the finger', async () => {
  await pinch(2);
  await pan(50, -30);
  expect(values()).toEqual({scale: 2, translateX: 50, translateY: -30});
  // The move is not multiplied by the zoom
  expect(transform().at(-1)[0]).toBe('scale');
});

it('limits the zoom', async () => {
  await pinch(10);
  expect(values().scale).toBe(4);
  await pinch(0.01);
  expect(values()).toEqual({scale: 1, translateX: 0, translateY: 0});
});

it('keeps the image in the screen', async () => {
  await pinch(2);
  await pan(5000, 5000);
  // Image of 800 x 1200 in a screen of 400 x 800
  expect(values()).toEqual({scale: 2, translateX: 200, translateY: 200});
  await pinch(0.5);
  expect(values()).toEqual({scale: 1, translateX: 0, translateY: 0});
});

it('fits the image in the screen after a rotation', async () => {
  await pinch(2);
  await pan(200, 200);
  await layout(800, 400);
  // 267 x 400 without zoom: once zoomed, less wide than the screen
  expect(values()).toEqual({scale: 2, translateX: 0, translateY: 200});
  expect(
    StyleSheet.flatten(tree.root.findByType(Image).props.style),
  ).toMatchObject({width: 800, height: 400});
});

it('zooms in on the point tapped twice, then out', async () => {
  await doubleTap(100, 400);
  expect(values()).toEqual({scale: 2.5, translateX: 150, translateY: 0});
  await doubleTap(10, 10);
  expect(values()).toEqual({scale: 1, translateX: 0, translateY: 0});
});
