/* Tests of the error boundary: an error while rendering a screen shows a
 * message instead of closing the application.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import {ErrorBoundary} from '../components/ErrorBoundary';

let fail = true;
function Screen() {
  if (fail) {
    throw new Error('Rendu impossible');
  }
  return <Text>Écran</Text>;
}

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => console.error.mockRestore());

it('shows a message instead of the failing screen, then renders it again on retry', () => {
  let tree;
  act(() => {
    tree = renderer.create(
      <ErrorBoundary>
        <Screen />
      </ErrorBoundary>,
    );
  });
  const texts = () => tree.root.findAllByType(Text).map(t => t.props.children);
  expect(texts()).toContain('Une erreur est survenue');

  fail = false;
  act(() => tree.root.findByType(TouchableOpacity).props.onPress());
  expect(texts()).toEqual(['Écran']);
  act(() => tree.unmount());
});
