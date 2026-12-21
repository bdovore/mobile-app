/* Champs de saisie des infos de l'exemplaire (emprunteur, mémo) : couleurs du
 * thème et bordure pendant la saisie.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {TextInput} from 'react-native';
import {AttributeInput} from '../components/AttributeInput';
import {getMenuTheme} from '../styles/MenuTheme';

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isDarkMode = true;
});

const render = props => {
  let tree;
  act(() => {
    tree = renderer.create(<AttributeInput placeholder="Nom" {...props} />);
  });
  return tree.root.findByType(TextInput);
};
const styleOf = input =>
  [input.props.style]
    .flat(Infinity)
    .filter(Boolean)
    .reduce((acc, s) => ({...acc, ...s}), {});

it('suit les couleurs du thème', () => {
  const input = render();
  expect(styleOf(input).color).toBe(getMenuTheme().text);
  expect(styleOf(input).backgroundColor).toBe(getMenuTheme().chip);
  expect(input.props.placeholderTextColor).toBe(getMenuTheme().muted);

  global.isDarkMode = false;
  const light = render();
  expect(styleOf(light).color).toBe(getMenuTheme().text);
});

it('montre une bordure pendant la saisie et transmet focus et blur', () => {
  const onFocus = jest.fn();
  const onBlur = jest.fn();
  const input = render({onFocus, onBlur});
  expect(styleOf(input).borderColor).toBe('transparent');
  act(() => input.props.onFocus('focus'));
  expect(styleOf(input).borderColor).toBe(getMenuTheme().muted);
  expect(onFocus).toHaveBeenCalledWith('focus');
  act(() => input.props.onBlur('blur'));
  expect(styleOf(input).borderColor).toBe('transparent');
  expect(onBlur).toHaveBeenCalledWith('blur');
});

it('garde le style donné et agrandit un champ multiligne', () => {
  const input = render({multiline: true, style: {flex: 1}});
  expect(styleOf(input).flex).toBe(1);
  expect(styleOf(input).minHeight).toBe(60);
  expect(styleOf(input).textAlignVertical).toBe('top');
});
