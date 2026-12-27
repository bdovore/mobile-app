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
import {BetweenSystemBars} from '../components/BetweenSystemBars';
import {MenuSheet} from '../components/MenuSheet';

// Le module natif mesure la place prise par les barres du système dans la
// fenêtre, et rien pour ce qui est placé entre elles
jest.mock('react-native-safe-area-context', () => {
  const {createElement, useContext} = require('react');
  const actual = jest.requireActual('react-native-safe-area-context');
  const Context = actual.SafeAreaInsetsContext;
  const SafeAreaProvider = ({children}) => {
    const inner = useContext(Context);
    const value = {
      top: inner ? 0 : 40,
      bottom: inner ? 0 : 48,
      left: 0,
      right: 0,
    };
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
  it("affiche l'application entre deux bandes opaques", async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(
        <BetweenSystemBars navigationBarColor="white">
          <SafeAreaInsetsContext.Consumer>
            {insets => <Text>{`${insets.top} ${insets.bottom}`}</Text>}
          </SafeAreaInsetsContext.Consumer>
        </BetweenSystemBars>,
      );
    });
    const [status, content, navigation] = tree.toJSON();
    expect(StyleSheet.flatten(status.props.style)).toEqual({
      height: 40,
      backgroundColor: '#303030',
    });
    expect(StyleSheet.flatten(navigation.props.style)).toEqual({
      height: 48,
      backgroundColor: 'white',
    });
    // Rien à laisser libre dans les écrans, placés entre les deux
    expect(content.children).toEqual(['0 0']);
    await act(async () => tree.unmount());
  });

  // Elles ont leur propre fenêtre, qui s'étend sous les boutons
  it('les feuilles laissent libres les boutons de navigation', async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(
        <BetweenSystemBars navigationBarColor="white">
          <MenuSheet isVisible title="Paramètres" />
        </BetweenSystemBars>,
      );
    });
    const sheet = tree.root.findByProps({testID: 'menu-sheet'});
    expect(StyleSheet.flatten(sheet.props.style).paddingBottom).toBe(60);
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
