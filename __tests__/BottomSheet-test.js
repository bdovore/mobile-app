/* Feuille du bas : plus haute que l'écran (grands textes, petit écran), elle
 * doit défiler depuis son haut au lieu de déborder au-dessus de l'écran, où
 * son titre et son bouton de fermeture étaient hors d'atteinte.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Keyboard, ScrollView, StyleSheet, Text, TextInput} from 'react-native';
import {BottomSheet, KeyboardMargin} from '../components/BottomSheet';

jest.mock('../components/AnimatedModal', () => ({AnimatedModal: 'Modal'}));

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

// Clavier de 1000 px en bas d'un écran de 2340 px
const Keyboard1000 = {endCoordinates: {screenY: 1340, height: 1000}};

const bottomPadding = tree =>
  StyleSheet.flatten(
    tree.root.findByType(ScrollView).props.contentContainerStyle,
  ).paddingBottom;

describe('clavier', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  // Renders the sheet and returns the keyboard listener it registered and
  // its scroll view (whose methods are mocked by jest)
  const renderWithKeyboard = () => {
    const listeners = {};
    const remove = jest.fn();
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, cb) => {
      listeners[event] = cb;
      return {remove};
    });
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation(cb => cb());
    const tree = render(() => {});
    const scroll = tree.root.findByType(ScrollView).instance;
    return {listeners, remove, scroll, tree};
  };

  it("fait défiler la feuille jusqu'au champ saisi quand le clavier apparaît", () => {
    // La feuille s'ouvre en haut : sans ce défilement, le champ du commentaire
    // restait caché sous le clavier
    const input = {};
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(input);
    const {listeners, scroll} = renderWithKeyboard();
    act(() => listeners.keyboardDidShow(Keyboard1000));
    expect(
      scroll.scrollResponderScrollNativeHandleToKeyboard,
    ).toHaveBeenCalledWith(input, KeyboardMargin, true);
  });

  it('laisse sous la feuille la place du clavier qui la recouvre', () => {
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({});
    const {listeners, tree} = renderWithKeyboard();
    expect(bottomPadding(tree)).toBe(0);
    act(() => listeners.keyboardDidShow(Keyboard1000));
    expect(bottomPadding(tree)).toBe(1000);
    act(() => listeners.keyboardDidHide());
    expect(bottomPadding(tree)).toBe(0);
  });

  it('ne défile pas sans champ saisi', () => {
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(null);
    const {listeners, scroll} = renderWithKeyboard();
    act(() => listeners.keyboardDidShow(Keyboard1000));
    expect(
      scroll.scrollResponderScrollNativeHandleToKeyboard,
    ).not.toHaveBeenCalled();
  });

  it("garde le clavier ouvert au toucher d'un bouton de la feuille", () => {
    const scroll = render(() => {}).root.findByType(ScrollView);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  });

  it("cesse d'écouter le clavier à la fermeture", () => {
    const {remove, tree} = renderWithKeyboard();
    act(() => tree.unmount());
    expect(remove).toHaveBeenCalled();
  });
});
