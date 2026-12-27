/* Icônes de la barre d'état (heure, batterie…) : blanches par défaut sur
 * Android, elles étaient invisibles sur les écrans clairs.
 */

import React from 'react';
import {Modal, Platform, StatusBar} from 'react-native';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import renderer, {act} from 'react-test-renderer';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';

import {AccountPage} from '../components/AccountForm';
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

describe('écrans de compte', () => {
  // Bandeau clair de 300 dp en haut de la page, sous une barre de 40 dp
  const styles = async (isDarkMode, offsets) => {
    global.isDarkMode = isDarkMode;
    let tree;
    await act(async () => {
      tree = renderer.create(
        <SafeAreaInsetsContext.Provider
          value={{top: 40, bottom: 0, left: 0, right: 0}}>
          <AccountPage title="Connexion" showLogo />
        </SafeAreaInsetsContext.Provider>,
      );
    });
    const hero = tree.root.find(
      node => node.type === 'View' && node.props.onLayout,
    );
    await act(async () =>
      hero.props.onLayout({
        nativeEvent: {layout: {x: 0, y: 0, width: 400, height: 300}},
      }),
    );
    const results = [];
    for (const y of offsets) {
      await act(async () =>
        tree.root
          .findByType(KeyboardAwareScrollView)
          .props.onScroll({nativeEvent: {contentOffset: {x: 0, y}}}),
      );
      results.push(tree.root.findByType(StatusBar).props.barStyle);
    }
    await act(async () => tree.unmount());
    return results;
  };

  it('sombre : claire une fois le bandeau défilé, puis de retour', async () => {
    expect(await styles(true, [0, 250, 270, 0])).toEqual([
      'dark-content',
      'dark-content',
      'light-content',
      'dark-content',
    ]);
  });

  it('clair : toujours sombre', async () => {
    expect(await styles(false, [0, 270])).toEqual([
      'dark-content',
      'dark-content',
    ]);
  });
});
