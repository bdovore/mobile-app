/* Badge of the displayed collection genre, shown before the title of the main
 * screens: the head of the genre, or the three heads in a triangle for all
 * the genres.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Image} from 'react-native';
import {
  CollectionGenreBadge,
  CollectionGenreImages,
} from '../components/CollectionGenreBadge';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = genre => {
  let tree;
  act(() => {
    tree = renderer.create(<CollectionGenreBadge genre={genre} />);
  });
  return tree;
};
const heads = tree =>
  tree.root.findAllByType(Image).map(image => image.props.source);

it('shows the head of the chosen genre', () => {
  const tree = render(2);
  expect(heads(tree)).toEqual([CollectionGenreImages[2]]);
  expect(
    tree.root.findByProps({accessible: true}).props.accessibilityLabel,
  ).toBe('Collection : Mangas');
});

it('accepts the genre as a string (route params)', () => {
  expect(heads(render('3'))).toEqual([CollectionGenreImages[3]]);
});

it('shows the three heads logo for all the genres', () => {
  const tree = render(0);
  expect(heads(tree)).toEqual([CollectionGenreImages[0]]);
  expect(
    tree.root.findByProps({accessible: true}).props.accessibilityLabel,
  ).toBe('Collection : Tout');
  // Unknown genre: all the genres
  expect(heads(render(undefined))).toEqual([CollectionGenreImages[0]]);
});
