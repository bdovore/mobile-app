/* Badge of the displayed collection genre, shown before the title of the main
 * screens: the head of the genre, or the three heads in a triangle for all
 * the genres.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Image} from 'react-native';
import {DefaultTheme, ThemeProvider} from '@react-navigation/native';
import {
  CollectionGenreBadge,
  CollectionGenreHeaderTitle,
  CollectionGenreImages,
} from '../components/CollectionGenreBadge';
import {Icon} from '../components/Icon';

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

it('makes the title a button choosing the collection', () => {
  const onPress = jest.fn();
  let tree;
  act(() => {
    tree = renderer.create(
      <ThemeProvider value={DefaultTheme}>
        <CollectionGenreHeaderTitle genre={1} onPress={onPress}>
          Mes envies
        </CollectionGenreHeaderTitle>
      </ThemeProvider>,
    );
  });
  const button = tree.root.findByProps({accessibilityRole: 'button'});
  expect(button.props.accessibilityLabel).toBe(
    'Collection à afficher : BD. Mes envies',
  );
  act(() => button.props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
  // A chevron shows that the title can be pressed
  expect(tree.root.findByType(Icon).props.name).toBe('chevron-down');
});
