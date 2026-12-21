/* Champ du prix/cote de la fiche album : bordure selon l'état (saisie, erreur)
 * et retour de l'enregistrement.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text, TextInput} from 'react-native';
import {PriceField} from '../components/PriceField';
import {getMenuTheme} from '../styles/MenuTheme';

jest.mock('../components/Icon', () => ({Icon: 'Icon'}));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isDarkMode = true;
});

const render = props => {
  let tree;
  act(() => {
    tree = renderer.create(
      <PriceField
        value=""
        onChangeText={() => {}}
        onSave={() => {}}
        {...props}
      />,
    );
  });
  return tree;
};
const borderOf = tree =>
  [tree.root.findByProps({testID: 'price-field'}).props.style]
    .flat()
    .reduce((acc, s) => ({...acc, ...s}), {}).borderColor;

it('montre une bordure pendant la saisie seulement', () => {
  const tree = render();
  expect(borderOf(tree)).toBe('transparent');
  act(() => tree.root.findByType(TextInput).props.onFocus());
  expect(borderOf(tree)).toBe(getMenuTheme().muted);
  act(() => tree.root.findByType(TextInput).props.onBlur());
  expect(borderOf(tree)).toBe('transparent');
});

it.each(['invalid', 'error'])(
  'signale l’état « %s » par une bordure et une icône d’alerte',
  status => {
    const tree = render({status});
    expect(borderOf(tree)).toBe(getMenuTheme().accent);
    expect(tree.root.findAllByProps({name: 'alert-circle'})).toHaveLength(1);
  },
);

it('bloque la saisie pendant l’enregistrement', () => {
  const tree = render({status: 'saving'});
  expect(tree.root.findByType(TextInput).props.editable).toBe(false);
  expect(
    tree.root.findAllByProps({testID: 'save-saving'}).length,
  ).toBeGreaterThan(0);
});

it('suit le mode clair', () => {
  global.isDarkMode = false;
  const tree = render();
  const input = tree.root.findByType(TextInput);
  expect([input.props.style].flat().pop().color).toBe(getMenuTheme().text);
  expect(input.props.placeholderTextColor).toBe(getMenuTheme().muted);
  expect(borderOf(tree)).toBe('transparent');
});

it('remplace « € » par l’état de l’enregistrement, sans place en plus', () => {
  const euros = tree =>
    tree.root.findAllByType(Text).filter(node => node.props.children === '€');
  const tree = render();
  expect(euros(tree)).toHaveLength(1);
  act(() =>
    tree.update(
      <PriceField
        value="12,50"
        status="saved"
        onChangeText={() => {}}
        onSave={() => {}}
      />,
    ),
  );
  expect(euros(tree)).toHaveLength(0);
  expect(tree.root.findAllByProps({name: 'check-circle'})).toHaveLength(1);
});
