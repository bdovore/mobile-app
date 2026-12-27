/* Progress bar shown while the collection is downloaded. */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {StyleSheet, View} from 'react-native';

import {ProgressBar} from '../components/ProgressBar';

global.IS_REACT_ACT_ENVIRONMENT = true;

let tree;
const render = async progress => {
  await act(async () => {
    tree = renderer.create(<ProgressBar progress={progress} />);
  });
  const [track, fill] = tree.root.findAllByType(View);
  return {
    now: track.props.accessibilityValue.now,
    width: StyleSheet.flatten(fill.props.style).width,
  };
};

afterEach(async () => {
  await act(async () => tree.unmount());
});

it.each([
  [0, 0],
  [0.42, 42],
  [1, 100],
])('fills the bar according to the progress (%p)', async (progress, now) => {
  expect(await render(progress)).toEqual({now, width: now + '%'});
});

it.each([
  ['unknown', NaN, 0],
  ['missing', undefined, 0],
  ['negative', -1, 0],
  ['exceeded', 1.5, 100],
  ['infinite', Infinity, 100],
])('stays within the bar when the progress is %s', async (_, progress, now) => {
  expect(await render(progress)).toEqual({now, width: now + '%'});
});

it('is announced as a progress bar', async () => {
  await render(0.5);
  expect(tree.root.findAllByType(View)[0].props.accessibilityRole).toBe(
    'progressbar',
  );
});
