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
import renderer, {act} from 'react-test-renderer';
import {Text, View} from 'react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {
  AlphabetIndexWheel,
  foggedTextStyle,
  getLetterFog,
  labelFontSize,
  LetterSpacing,
  WheelRadius,
} from '../components/AlphabetIndexWheel';

jest.mock('react-native-haptic-feedback', () => ({trigger: jest.fn()}));

const letters = ['#', 'A', 'C', 'D', 'E', 'Z'];
// 100 per letter
const letterAt = offset => letters[Math.min(5, Math.floor(offset / 100))];

let wheel;
let ref;
let onSelect;

beforeEach(() => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  ReactNativeHapticFeedback.trigger.mockClear();
  onSelect = jest.fn();
  ref = React.createRef();
  act(() => {
    wheel = renderer.create(
      <AlphabetIndexWheel
        ref={ref}
        letters={letters}
        letterAt={letterAt}
        onSelect={onSelect}
        top={40}
      />,
    );
  });
});

afterEach(() => {
  act(() => wheel.unmount());
  jest.useRealTimers();
});

const handle = () =>
  wheel.root.find(
    node =>
      node.props.accessibilityLabel === 'Index alphabétique' &&
      node.props.onResponderGrant,
  );
const scroll = offset =>
  act(() =>
    ref.current.onScroll({offset, contentHeight: 700, viewHeight: 100}),
  );
const touch = (name, pageX, pageY) =>
  act(() => handle().props[name]({nativeEvent: {pageX, pageY}}));

it('shows the handle only while the list scrolls', () => {
  expect(handle().props.pointerEvents).toBe('none');
  expect(handle().props.accessibilityElementsHidden).toBe(true);
  scroll(250);
  expect(handle().props.pointerEvents).toBe('auto');
  expect(handle().props.accessibilityValue).toEqual({text: 'C'});
  act(() => jest.advanceTimersByTime(1000));
  scroll(260); // still scrolling
  act(() => jest.advanceTimersByTime(1000));
  expect(handle().props.pointerEvents).toBe('auto');
  act(() => jest.advanceTimersByTime(600));
  expect(handle().props.pointerEvents).toBe('none');
});

it('follows the position in the list', () => {
  scroll(0);
  const top = () => handle().props.style.find(style => style?.top).top;
  act(() =>
    wheel.root
      .findAll(node => node.props.onLayout)[0]
      .props.onLayout({nativeEvent: {layout: {width: 400, height: 500}}}),
  );
  scroll(0);
  expect(top()).toBe(40 + 8); // under the list header;
  scroll(600); // end of the list
  expect(top()).toBe(500 - 44 - 8);
});

// The finger takes the handle at the height 1000 of the page, in a list of
// 400 x 600, then moves up or down
const grab = () => {
  act(() =>
    wheel.root
      .findAll(node => node.props.onLayout)[0]
      .props.onLayout({nativeEvent: {layout: {width: 400, height: 600}}}),
  );
  touch('onResponderGrant', 1000, 1000);
};
const moveTo = pageY => touch('onResponderMove', 1000, pageY);
const texts = () =>
  wheel.root.findAllByType(Text).map(text => text.props.children);
const flat = node =>
  Object.assign({}, ...[node.props.style].flat(Infinity).filter(Boolean));

it('turns the wheel of the letters with the finger', () => {
  scroll(250); // 'C' at the top, middle of the list
  grab();
  // The letters along the edge of the wheel, the current one in the handle
  expect(texts()).toEqual([...letters, 'C']);
  expect(onSelect).not.toHaveBeenCalled();

  // Down: next letters, one by letter spacing
  moveTo(1000 + 0.6 * LetterSpacing);
  expect(onSelect).toHaveBeenLastCalledWith('D');
  moveTo(1000 + 0.9 * LetterSpacing);
  expect(onSelect).toHaveBeenCalledTimes(1); // same letter
  moveTo(1000 + 1.6 * LetterSpacing);
  expect(onSelect).toHaveBeenLastCalledWith('E');
  expect(ReactNativeHapticFeedback.trigger).toHaveBeenCalledTimes(2);
  // The scrolls of the list do not move the handle under the finger
  scroll(0);
  expect(handle().props.accessibilityValue).toEqual({text: 'E'});
  expect(texts().slice(-1)).toEqual(['E']);

  // Up: previous letters
  moveTo(1000 - 2 * LetterSpacing);
  expect(onSelect).toHaveBeenLastCalledWith('#');
  touch('onResponderRelease', 1000, 1000 - 2 * LetterSpacing);
  expect(texts()).toEqual(['#']); // only the handle
  // Hidden after a while
  act(() => jest.advanceTimersByTime(1600));
  expect(handle().props.pointerEvents).toBe('none');
});

it('shows the current letter in the middle of the list', () => {
  scroll(0); // handle at the top of the list
  grab();
  const current = wheel.root
    .findAllByType(Text)
    .find(text => text.props.children === '#').parent;
  const style = flat(current);
  // Letters positioned in the wheel
  const wheelStyle = flat(
    wheel.root.findAll(
      node =>
        typeof node.type === 'string' &&
        flat(node).borderRadius === WheelRadius,
    )[0],
  );
  // Under the handle, which goes there
  expect(wheelStyle.left + style.left + style.width / 2).toBeCloseTo(
    400 - 14 - 44 / 2,
  );
  expect(style.opacity).toBe(0); // hidden by the handle
  expect(wheelStyle.top + style.top + style.height / 2).toBeCloseTo(600 / 2);
  // The next letter above, along the edge: a bit more on the right
  const next = flat(
    wheel.root.findAllByType(Text).find(text => text.props.children === 'A')
      .parent,
  );
  expect(next.top).toBeLessThan(style.top - 30);
  expect(next.left).toBeGreaterThan(style.left);
});

it('stops at the first and the last letter', () => {
  scroll(450); // 'E'
  grab();
  moveTo(5000);
  expect(onSelect).toHaveBeenLastCalledWith('Z');
  expect(onSelect).toHaveBeenCalledTimes(1);
  // Back from the stop at once
  moveTo(1000 - LetterSpacing);
  expect(onSelect).toHaveBeenLastCalledWith('D');
  moveTo(0);
  expect(onSelect).toHaveBeenLastCalledWith('#');
});

it('goes through all the letters within the height of the list', () => {
  const alphabet = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  act(() => {
    wheel.update(
      <AlphabetIndexWheel
        ref={ref}
        letters={alphabet}
        letterAt={() => '#'}
        onSelect={onSelect}
        top={40}
      />,
    );
  });
  scroll(0);
  grab();
  // Room below the handle: 600 - (40 + 8 + 44 / 2) (handle) - 8 (margin),
  // of which 85 % for the letters
  moveTo(1000 + 0.85 * 522);
  expect(onSelect).toHaveBeenLastCalledWith('Z');
  moveTo(1000 + (0.85 * 522) / 2);
  expect(onSelect).toHaveBeenLastCalledWith('M');
});

it('goes through the previous and the next letters from the middle', () => {
  const alphabet = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  act(() => {
    wheel.update(
      <AlphabetIndexWheel
        ref={ref}
        letters={alphabet}
        letterAt={() => 'M'}
        onSelect={onSelect}
        top={40}
      />,
    );
  });
  scroll(300); // middle of the list: handle at 40 + 8 + 250 + 22 = 320
  grab();
  // 13 letters before 'M' within 85 % of 320 - 48 above, 13 after within
  // 85 % of 600 - 8 - 320 below
  const room = 0.85 * 272;
  moveTo(1000 - room);
  expect(onSelect).toHaveBeenLastCalledWith('#');
  moveTo(1000 + room);
  expect(onSelect).toHaveBeenLastCalledWith('Z');
  moveTo(1000 + (room * 6) / 13);
  expect(onSelect).toHaveBeenLastCalledWith('S');
});

it('puts the handle at the new place in the list after the wheel', () => {
  const top = () => flat(handle()).top;
  scroll(0);
  grab();
  scroll(600); // the wheel took the list to its end
  expect(top()).toBe(40 + 8); // in the wheel meanwhile
  touch('onResponderRelease', 1000, 1000);
  expect(top()).toBe(600 - 44 - 8);
});

it('goes to the next or previous letter with a screen reader', () => {
  scroll(250); // 'C'
  const action = actionName =>
    act(() =>
      handle().props.onAccessibilityAction({nativeEvent: {actionName}}),
    );
  action('increment');
  expect(onSelect).toHaveBeenLastCalledWith('D');
  action('decrement');
  action('decrement');
  expect(onSelect).toHaveBeenLastCalledWith('A');
});

it('puts the letters away from the selected one in the fog', () => {
  expect(getLetterFog(0)).toBe(0);
  expect(getLetterFog(0.4)).toBe(0);
  expect(getLetterFog(1)).toBeGreaterThan(0);
  expect(getLetterFog(3)).toBeGreaterThan(getLetterFog(2));
  expect(getLetterFog(100)).toBe(getLetterFog(50)); // at most
  expect(getLetterFog(100)).toBeLessThan(1); // still visible

  // Color between the text and the wheel, transparent
  expect(foggedTextStyle('#000000', '#ffffff', 0.5)).toEqual({
    color: 'rgba(128, 128, 128, 0.6)',
  });

  scroll(250); // 'C'
  grab();
  const textStyle = letter =>
    flat(
      wheel.root
        .findAllByType(Text)
        .find(text => text.props.children === letter),
    );
  expect(textStyle('C').color).toBe('white'); // selected
  expect(textStyle('Z').color).toBe(
    foggedTextStyle('#1c1c1c', '#ffffff', getLetterFog(3)).color,
  );
});

describe('other labels than letters', () => {
  it('makes the long labels smaller', () => {
    expect(labelFontSize('A', 18)).toBe(18);
    expect(labelFontSize('5★', 18)).toBe(18);
    expect(labelFontSize('abc', 18)).toBe(15);
    expect(labelFontSize('2024', 18)).toBe(13);
    expect(labelFontSize(null, 16)).toBe(16);
  });

  it('shows years in the handle and in the wheel', () => {
    const years = ['2026', '2025', '2023', '2019'];
    act(() =>
      wheel.update(
        <AlphabetIndexWheel
          ref={ref}
          letters={years}
          letterAt={offset => years[Math.min(3, Math.floor(offset / 100))]}
          onSelect={onSelect}
          top={40}
          accessibilityLabel="Index des années"
        />,
      ),
    );
    const yearHandle = () =>
      wheel.root.find(
        node =>
          node.props.accessibilityLabel === 'Index des années' &&
          node.props.onResponderGrant,
      );
    act(() =>
      ref.current.onScroll({offset: 150, contentHeight: 700, viewHeight: 100}),
    );
    expect(yearHandle().props.accessibilityValue).toEqual({text: '2025'});
    const handleText = yearHandle().findByType(Text);
    expect(handleText.props.children).toBe('2025');
    expect(handleText.props.style).toEqual(
      expect.arrayContaining([{fontSize: 13}]),
    );

    act(() =>
      wheel.root.findByType(View).props.onLayout({
        nativeEvent: {layout: {width: 400, height: 600}},
      }),
    );
    act(() =>
      yearHandle().props.onResponderGrant({nativeEvent: {pageX: 0, pageY: 0}}),
    );
    act(() =>
      yearHandle().props.onResponderMove({
        nativeEvent: {pageX: 0, pageY: LetterSpacing},
      }),
    );
    expect(onSelect).toHaveBeenLastCalledWith('2023');
    // The years of the wheel are wider than the letters
    const wheelYear = wheel.root
      .findAllByType(Text)
      .find(text => text.props.children === '2019');
    expect(wheelYear.parent.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({width: 44})]),
    );
  });
});
