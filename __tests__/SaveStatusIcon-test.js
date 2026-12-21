/* Icône de l'état de l'enregistrement : elle prend la place de l'icône de
 * repos (calendrier, « € ») au lieu de réserver une largeur en plus, pour que
 * la date d'achat et le prix tiennent sur une ligne.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {SaveStatusIcon} from '../components/SaveStatusIcon';

jest.mock('../components/Icon', () => ({Icon: 'Icon'}));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

const render = props => {
  let tree;
  act(() => {
    tree = renderer.create(<SaveStatusIcon {...props} />);
  });
  return tree;
};
const idle = <Text testID="idle">€</Text>;

it("n'affiche rien sans état ni icône de repos", () => {
  expect(render({status: null}).toJSON()).toBeNull();
});

it("affiche l'icône de repos sans état", () => {
  const tree = render({status: null, idle});
  expect(tree.root.findAllByProps({testID: 'idle'}).length).toBeGreaterThan(0);
});

it.each([
  ['saving', 'testID', 'save-saving'],
  ['saved', 'name', 'check-circle'],
  ['invalid', 'name', 'alert-circle'],
  ['error', 'name', 'alert-circle'],
])("remplace l'icône de repos par l'état « %s »", (status, prop, value) => {
  const tree = render({status, idle});
  expect(tree.root.findAllByProps({testID: 'idle'})).toHaveLength(0);
  expect(tree.root.findAllByProps({[prop]: value}).length).toBeGreaterThan(0);
});
