/* Navigation entre les onglets. Depuis React Navigation 7, un écran n'est plus
 * trouvé dans la pile d'un autre onglet : le menu « Plus » (en dehors des
 * onglets) et l'en-tête de la collection doivent viser la bonne pile.
 */

import React from 'react';
import {Text} from 'react-native';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import {createStackNavigator} from '@react-navigation/stack';
import renderer, {act} from 'react-test-renderer';

jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(async () => {}),
  hasSession: jest.fn(),
}));
jest.mock('../api/CollectionManager', () => ({
  CollectionGenres: {0: ['Tout'], 1: ['BD'], 2: ['Mangas'], 3: ['Comics']},
  getLentAlbums: () => [],
}));
jest.mock('../panels/SettingsPanel', () => () => null);
jest.mock('../panels/AboutPanel', () => () => null);

const mockProps = {};
const mockScreen = name => props => {
  mockProps[name] = props;
  return null;
};
jest.mock('../screens/CollectionScreen', () => mockScreen('collection'));
jest.mock('../screens/DashboardScreen', () => mockScreen('dashboard'));
jest.mock('../screens/CollectionStatScreen', () => mockScreen('stats'));
jest.mock('../screens/LoansScreen', () => mockScreen('loans'));
jest.mock('../screens/CommentsScreen', () => mockScreen('comments'));
jest.mock('../screens/SearchScreen', () => mockScreen('search'));
jest.mock('../screens/BarcodeScanner', () => mockScreen('scanner'));

const {CoreTab} = require('../routes/MainTab');
const Root = createStackNavigator();

let tree;
let ref;
beforeEach(async () => {
  jest.useFakeTimers();
  ref = createNavigationContainerRef();
  await act(async () => {
    tree = renderer.create(
      <NavigationContainer ref={ref}>
        <Root.Navigator screenOptions={{headerShown: false}}>
          <Root.Screen name="CoreTab" component={CoreTab} />
          <Root.Screen name="Login" component={mockScreen('login')} />
        </Root.Navigator>
      </NavigationContainer>,
    );
  });
});
afterEach(async () => {
  await act(async () => tree.unmount());
  jest.useRealTimers();
});

const press = async node => {
  while (typeof node.props.onPress !== 'function') {
    node = node.parent;
  }
  await act(async () => node.props.onPress({preventDefault() {}}));
  await act(async () => jest.runOnlyPendingTimers());
};
const pressText = text =>
  press(
    tree.root.findAll(n => n.type === Text && n.props.children === text)[0],
  );
const pressLabel = label =>
  press(tree.root.findAll(n => n.props.accessibilityLabel === label)[0]);
const current = () => ref.getCurrentRoute().name;

it.each([
  ['Tableau de bord', 'Tableau de bord '],
  ['Mes prêts', 'Mes prêts'],
  ['Statistiques', 'Statistiques de la Collection'],
  ['Critiques', 'Comments'],
  ['Scan code-barre', 'BarcodeScanner'],
  ['Se connecter', 'Login'],
])('ouvre « %s » depuis le menu Plus', async (title, routeName) => {
  await pressText('Plus');
  await pressText(title);
  expect(current()).toBe(routeName);
});

it('revient du scanner à la recherche', async () => {
  await pressText('Plus');
  await pressText('Scan code-barre');
  await act(async () => ref.goBack());
  expect(current()).toBe('Rechercher ');
});

it.each([
  ['Tableau de bord', 'Dashboard'],
  ['Statistiques', 'CollectionStat'],
])(
  "ouvre « %s » depuis l'en-tête de la collection, puis y revient",
  async (label, routeName) => {
    await pressLabel(label);
    expect(current()).toBe(routeName);
    await act(async () => ref.goBack());
    expect(current()).toBe('Ma collection ');
  },
);

it('transmet à la collection le genre choisi', async () => {
  expect(mockProps.collection.route.params.collectionGenre).toBe(0);
  const {OptionSheet} = require('../components/MenuSheet');
  await act(async () =>
    tree.root.findAllByType(OptionSheet)[0].props.onSelect(2),
  );
  expect(mockProps.collection.route.params.collectionGenre).toBe(2);
});

describe("surlignage de l'onglet Plus", () => {
  const isPlusHighlighted = () =>
    tree.root.findAll(
      n => n.props.name === 'dots-horizontal-circle' && n.props.size === 22,
    ).length > 0;

  it('suit un écran du menu', async () => {
    expect(isPlusHighlighted()).toBe(false);
    await pressText('Plus');
    expect(isPlusHighlighted()).toBe(true);
    await pressText('Critiques');
    expect(isPlusHighlighted()).toBe(true);
  });

  it("s'éteint au passage à un autre onglet, dont le scanner", async () => {
    await pressText('Plus');
    await pressText('Critiques');
    await pressText('Plus');
    await pressText('Scan code-barre');
    expect(isPlusHighlighted()).toBe(false);
  });
});
