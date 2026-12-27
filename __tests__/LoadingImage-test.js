/* Tests of the image covered by a placeholder while it is loading. */
import React from 'react';
import {Image, StyleSheet, Text} from 'react-native';
import renderer, {act} from 'react-test-renderer';

import {LoadingImage} from '../components/LoadingImage';

global.IS_REACT_ACT_ENVIRONMENT = true;

const source = {uri: 'https://example.test/a.jpg'};
const render = props => {
  let tree;
  act(() => {
    tree = renderer.create(
      <LoadingImage
        source={source}
        style={{width: 70, height: 100, marginLeft: 5}}
        placeholderStyle={{backgroundColor: 'red'}}
        placeholder={<Text>Chargement</Text>}
        {...props}
      />,
    );
  });
  return tree;
};
const image = tree => tree.root.findByType(Image);
const placeholderStyle = tree =>
  StyleSheet.flatten(
    tree.root.findAllByProps({testID: 'image-placeholder'})[0].props.style,
  );

it('shows the placeholder until the image is loaded', () => {
  const onLoad = jest.fn();
  const tree = render({onLoad});
  expect(tree.root.findAllByType(Text).length).toBe(1);
  expect(placeholderStyle(tree).backgroundColor).toBe('red');

  const event = {nativeEvent: {}};
  act(() => image(tree).props.onLoad(event));
  expect(onLoad).toHaveBeenCalledWith(event);
  expect(tree.root.findAllByType(Text).length).toBe(0);
  expect(placeholderStyle(tree).backgroundColor).toBeUndefined();
  // Still there, to give its size to the container
  expect(placeholderStyle(tree)).toMatchObject({width: 70, height: 100});
});

it('keeps the placeholder when the image cannot be loaded', () => {
  const onError = jest.fn();
  const tree = render({onError});
  act(() => image(tree).props.onError());
  expect(onError).toHaveBeenCalledTimes(1);
  expect(placeholderStyle(tree).backgroundColor).toBe('red');
});

it('gives its props to the image', () => {
  const {props} = image(render({resizeMode: 'contain'}));
  expect(props.source).toEqual(source);
  expect(props.resizeMode).toBe('contain');
  expect(StyleSheet.flatten(props.style)).toMatchObject({
    position: 'absolute',
    width: 70,
    height: 100,
    marginLeft: 5,
  });
});
