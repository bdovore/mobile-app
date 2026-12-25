/* Barre d'onglets sur les écrans larges (tablette, pliable, paysage) : les
 * libellés restent sous les icônes. À côté, ils étaient dessinés par-dessus.
 */

import React from 'react';
import {StyleSheet, Text} from 'react-native';
import {
  NavigationContainer,
  NavigationRouteContext,
} from '@react-navigation/native';
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
} from 'react-native-safe-area-context';
import renderer, {act} from 'react-test-renderer';

jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(async () => {}),
  hasSession: jest.fn(),
}));

const mockEmptyScreen = () => null;
jest.mock('../screens/CollectionScreen', () => mockEmptyScreen);

const {CoreTab} = require('../routes/MainTab');

let tree;
afterEach(() => act(async () => tree.unmount()));

const insets = {top: 0, bottom: 0, left: 0, right: 0};

// Sens (ligne ou colonne) dans lequel l'icône et le libellé sont disposés
const labelDirection = label => {
  let node = tree.root.findAll(
    n => n.type === Text && n.props.children === label,
  )[0];
  while (node) {
    const {flexDirection, justifyContent} =
      StyleSheet.flatten(node.props.style) || {};
    if (flexDirection && justifyContent) {
      return flexDirection;
    }
    node = node.parent;
  }
};

it.each([411, 768, 1280, 1920])(
  'garde les libellés sous les icônes sur un écran de %i dp',
  async width => {
    const frame = {x: 0, y: 0, width, height: 800};
    await act(async () => {
      tree = renderer.create(
        <SafeAreaFrameContext.Provider value={frame}>
          <SafeAreaInsetsContext.Provider value={insets}>
            <NavigationContainer>
              <NavigationRouteContext.Provider
                value={{key: 'CoreTab', name: 'CoreTab'}}>
                <CoreTab />
              </NavigationRouteContext.Provider>
            </NavigationContainer>
          </SafeAreaInsetsContext.Provider>
        </SafeAreaFrameContext.Provider>,
      );
    });
    // La barre choisit la disposition d'après sa largeur mesurée
    await act(async () => {
      tree.root
        .findAll(
          n => typeof n.type === 'string' && n.props.onLayout !== undefined,
        )
        .forEach(n =>
          n.props.onLayout({
            nativeEvent: {layout: {x: 0, y: 0, width, height: 60}},
          }),
        );
    });
    expect(labelDirection('Wishlist')).toBe('column');
  },
);
