/* Feuille du bas : plus haute que l'écran (grands textes, petit écran), elle
 * doit défiler depuis son haut au lieu de déborder au-dessus de l'écran, où
 * son titre et son bouton de fermeture étaient hors d'atteinte.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {ScrollView, StyleSheet, Text} from 'react-native';
import {BottomSheet} from '../components/BottomSheet';

jest.mock('react-native-modal', () => 'Modal');

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

const render = visibleSetter => {
  let tree;
  act(() => {
    tree = renderer.create(
      <BottomSheet isVisible visibleSetter={visibleSetter}>
        <Text>Contenu</Text>
      </BottomSheet>,
    );
  });
  return tree;
};

it("défile depuis le haut de la feuille, sans l'inverser", () => {
  const scroll = render(() => {}).root.findByType(ScrollView);
  // Inversée, la feuille débordait au-dessus de la zone de défilement
  expect(StyleSheet.flatten(scroll.props.style).flexDirection).not.toBe(
    'column-reverse',
  );
  expect(StyleSheet.flatten(scroll.props.contentContainerStyle).flexGrow).toBe(
    1,
  );
});

it('pousse la feuille en bas par un espace qui la ferme au toucher', () => {
  const visibleSetter = jest.fn();
  const tree = render(visibleSetter);
  const spacer = tree.root.findByProps({testID: 'bottom-sheet-backdrop'});
  expect(StyleSheet.flatten(spacer.props.style).flexGrow).toBe(1);
  act(() => spacer.props.onPress());
  expect(visibleSetter).toHaveBeenCalledWith(false);
});
