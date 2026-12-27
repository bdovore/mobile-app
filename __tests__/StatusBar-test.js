/* Barre d'état (heure, batterie…) : ses icônes restent lisibles, et
 * l'application ne la recouvre jamais, même si React Native l'étend dessous.
 */

import React from 'react';
import {Platform, StatusBar, StyleSheet, Text} from 'react-native';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import renderer, {act} from 'react-test-renderer';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';

import {AccountPage} from '../components/AccountForm';
import {AnimatedModal} from '../components/AnimatedModal';
import {BelowStatusBar} from '../components/BelowStatusBar';

// Le module natif mesure la place prise par la barre d'état : 40 dp en haut de
// la fenêtre, et rien pour ce qui est placé dessous
jest.mock('react-native-safe-area-context', () => {
  const {createElement, useContext} = require('react');
  const actual = jest.requireActual('react-native-safe-area-context');
  const Context = actual.SafeAreaInsetsContext;
  const SafeAreaProvider = ({children}) => {
    const top = useContext(Context) ? 0 : 40;
    const value = {top, bottom: 0, left: 0, right: 0};
    return createElement(Context.Provider, {value}, children);
  };
  return {...actual, SafeAreaProvider};
});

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

// Sur Android, la bande sous les icônes est foncée avec les deux thèmes
it.each([
  ['light', Platform.OS === 'android' ? 'light-content' : 'dark-content'],
  ['dark', 'light-content'],
])('contraste avec le thème %s', async (scheme, expected) => {
  mockScheme = scheme;
  expect(await barStyle(<App />)).toBe(expected);
});

if (Platform.OS === 'android') {
  it("affiche l'application sous une bande opaque", async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(
        <BelowStatusBar>
          <SafeAreaInsetsContext.Consumer>
            {insets => <Text>{insets.top}</Text>}
          </SafeAreaInsetsContext.Consumer>
        </BelowStatusBar>,
      );
    });
    const [band, content] = tree.toJSON();
    const {height, backgroundColor} = StyleSheet.flatten(band.props.style);
    expect(height).toBe(40);
    expect(backgroundColor).toBe('#303030');
    // Rien à laisser libre en haut des écrans, qui commencent sous la bande
    expect(content.children).toEqual(['0']);
    await act(async () => tree.unmount());
  });
}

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

it("ne recouvre pas la barre d'état avec les écrans de compte", async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <SafeAreaInsetsContext.Provider
        value={{top: 40, bottom: 0, left: 0, right: 0}}>
        <AccountPage title="Connexion" showLogo />
      </SafeAreaInsetsContext.Provider>,
    );
  });
  // Autour de la partie défilante, qui passerait sinon sous la barre
  const page = tree.root.findByProps({testID: 'account-page'});
  expect(StyleSheet.flatten(page.props.style).paddingTop).toBe(40);
  expect(page.findAllByType(KeyboardAwareScrollView)).toHaveLength(1);
  // Le fond de la page suit le thème : les icônes aussi
  expect(tree.root.findAllByType(StatusBar)).toHaveLength(0);
  await act(async () => tree.unmount());
});
