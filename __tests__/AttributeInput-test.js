/* Champs de saisie des infos de l'exemplaire (emprunteur, mémo) : couleurs du
 * thème, bordure pendant la saisie et état de l'enregistrement.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {TextInput} from 'react-native';
import {AttributeInput} from '../components/AttributeInput';
import {getMenuTheme} from '../styles/MenuTheme';

jest.mock('../components/Icon', () => ({Icon: 'Icon'}));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isDarkMode = true;
});

const render = props => {
  let tree;
  act(() => {
    tree = renderer.create(<AttributeInput placeholder="Nom" {...props} />);
  });
  return tree;
};
const flatten = style =>
  [style]
    .flat(Infinity)
    .filter(Boolean)
    .reduce((acc, s) => ({...acc, ...s}), {});
const boxStyle = tree =>
  flatten(tree.root.findByProps({testID: 'attribute-input'}).props.style);
const input = tree => tree.root.findByType(TextInput);

it('suit les couleurs du thème', () => {
  const tree = render();
  expect(boxStyle(tree).backgroundColor).toBe(getMenuTheme().field);
  expect(flatten(input(tree).props.style).color).toBe(getMenuTheme().text);
  expect(input(tree).props.placeholderTextColor).toBe(getMenuTheme().muted);

  global.isDarkMode = false;
  const light = render();
  expect(flatten(input(light).props.style).color).toBe(getMenuTheme().text);
});

it('montre une bordure pendant la saisie et transmet focus et blur', () => {
  const onFocus = jest.fn();
  const onBlur = jest.fn();
  const tree = render({onFocus, onBlur});
  expect(boxStyle(tree).borderColor).toBe(getMenuTheme().fieldBorder);
  act(() => input(tree).props.onFocus('focus'));
  expect(boxStyle(tree).borderColor).toBe(getMenuTheme().muted);
  expect(onFocus).toHaveBeenCalledWith('focus');
  act(() => input(tree).props.onBlur('blur'));
  expect(boxStyle(tree).borderColor).toBe(getMenuTheme().fieldBorder);
  expect(onBlur).toHaveBeenCalledWith('blur');
});

it('garde le style donné et agrandit un champ multiligne', () => {
  const tree = render({multiline: true, style: {flex: 1}});
  expect(boxStyle(tree).flex).toBe(1);
  expect(boxStyle(tree).minHeight).toBe(60);
  expect(flatten(input(tree).props.style).textAlignVertical).toBe('top');
});

it('affiche l’état de l’enregistrement sans masquer le texte', () => {
  const tree = render({value: 'Paul', status: 'saving'});
  expect(input(tree).props.value).toBe('Paul');
  expect(
    tree.root.findAllByProps({testID: 'save-saving'}).length,
  ).toBeGreaterThan(0);

  act(() =>
    tree.update(
      <AttributeInput placeholder="Nom" value="Paul" status="saved" />,
    ),
  );
  expect(tree.root.findAllByProps({name: 'check-circle'})).toHaveLength(1);

  act(() =>
    tree.update(
      <AttributeInput placeholder="Nom" value="Paul" status="error" />,
    ),
  );
  expect(tree.root.findAllByProps({name: 'alert-circle'})).toHaveLength(1);
  expect(boxStyle(tree).borderColor).toBe(getMenuTheme().accent);

  act(() => tree.update(<AttributeInput placeholder="Nom" value="Paul" />));
  expect(tree.root.findAllByProps({name: 'check-circle'})).toHaveLength(0);
  expect(tree.root.findAllByProps({name: 'alert-circle'})).toHaveLength(0);
});

it('se distingue du fond clair par un remplissage et une bordure', () => {
  global.isDarkMode = false;
  const theme = getMenuTheme();
  const alpha = color => parseFloat(color.match(/[\d.]+\)$/)[0]);
  expect(theme.fieldBorder).not.toBe('transparent');
  expect(alpha(theme.field)).toBeGreaterThan(alpha(theme.chip));

  const tree = render();
  expect(boxStyle(tree).backgroundColor).toBe(theme.field);
  expect(boxStyle(tree).borderColor).toBe(theme.fieldBorder);
});
