/* Icônes de la barre d'état (heure, batterie…) : blanches par défaut sur
 * Android, elles étaient invisibles sur les écrans clairs.
 */

import React from 'react';
import {Modal, Platform, StatusBar} from 'react-native';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import renderer, {act} from 'react-test-renderer';

import {AnimatedModal} from '../components/AnimatedModal';

let mockScheme;
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));
jest.mock('../routes/MainTab', () => () => null);
jest.mock('react-native-toast-message', () => () => null);

const App = require('../App').default;
const ImageScreen = require('../screens/ImageScreen').default;

// Style de la dernière barre d'état montée : c'est elle qui s'applique
const barStyle = async element => {
  let tree;
  await act(async () => {
    tree = renderer.create(element);
  });
  const style = tree.root.findAllByType(StatusBar).at(-1)?.props.barStyle;
  await act(async () => tree.unmount());
  return style;
};

it.each([
  ['light', 'dark-content'],
  ['dark', 'light-content'],
])('contraste avec le thème %s', async (scheme, expected) => {
  mockScheme = scheme;
  expect(await barStyle(<App />)).toBe(expected);
});

it("reste claire sur le fond noir de l'image en plein écran", async () => {
  const screen = (
    <SafeAreaInsetsContext.Provider
      value={{top: 0, bottom: 0, left: 0, right: 0}}>
      <ImageScreen
        route={{params: {source: 'https://exemple/couverture.jpg'}}}
        navigation={{goBack: jest.fn()}}
      />
    </SafeAreaInsetsContext.Provider>
  );
  expect(await barStyle(screen)).toBe('light-content');
});

it("reste claire sur l'écran assombri par une feuille ouverte", async () => {
  expect(await barStyle(<AnimatedModal isVisible />)).toBe('light-content');
  expect(await barStyle(<AnimatedModal isVisible={false} />)).toBeUndefined();
});

it("n'ouvre la feuille qu'une fois la barre éclaircie sur Android", async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  jest.useFakeTimers();
  let tree;
  await act(async () => {
    tree = renderer.create(<AnimatedModal isVisible />);
  });
  expect(tree.root.findByType(StatusBar).props.barStyle).toBe('light-content');
  expect(tree.root.findAllByType(Modal)).toHaveLength(0);

  await act(async () => jest.advanceTimersByTime(50));
  expect(tree.root.findAllByType(Modal)).toHaveLength(1);

  await act(async () => tree.unmount());
  jest.useRealTimers();
  platform.restore();
});
