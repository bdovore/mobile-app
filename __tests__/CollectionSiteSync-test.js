/* Tests of the sync of the collection screen when the collection was changed
 * outside the app (e.g. an album added from the website).
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import CollectionScreen from '../screens/CollectionScreen';
import CollectionManager from '../api/CollectionManager';
import * as AuthManager from '../api/AuthManager';
import {makeFocusEvents} from '../test-utils/FakeNavigation';

jest.mock('../api/CollectionManager', () => ({
  CollectionGenres: {0: ['Tout', '', ' albums', ' séries']},
  getAlbums: jest.fn(() => []),
  getSeries: jest.fn(() => []),
  isCollectionEmpty: jest.fn(() => true),
  numberOfSeries: jest.fn(() => 0),
  numberOfAlbums: jest.fn(() => 0),
  fetchCollection: jest.fn(),
}));
jest.mock('../api/AuthManager', () => {
  const listeners = new Set();
  return {
    listeners,
    addCollectionChangeListener: jest.fn(listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
  };
});
jest.mock('../api/APIManager', () => ({
  onConnected: jest.fn((navigation, success) => success()),
}));
jest.mock('../api/Helpers', () => ({
  sliceSortByDate: jest.fn(() => []),
  sliceSortSeries: jest.fn(items => [...(items ?? [])]),
  sliceSortAlbumsByTitle: jest.fn(items => [...(items ?? [])]),
  sliceSortAlbumsBySerie: jest.fn(items => [...(items ?? [])]),
  safeScrollToOffset: jest.fn(),
  pluralWord: jest.fn(() => ''),
}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {iconStyle: {color: 'black'}},
}));
jest.mock('../components/ProgressBar', () => ({ProgressBar: 'ProgressBar'}));
jest.mock('@react-native-vector-icons/ionicons/static', () => 'Ionicons');
jest.mock('../components/AlbumItem', () => ({AlbumItem: 'AlbumItem'}));
jest.mock('../components/SerieItem', () => ({SerieItem: 'SerieItem'}));
jest.mock('../components/BottomSheet', () => ({BottomSheet: () => null}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));

global.IS_REACT_ACT_ENVIRONMENT = true;

it('synchronise la collection affichée quand elle a été modifiée sur le site', async () => {
  const events = makeFocusEvents();
  const {focus} = events;
  global.isConnected = true;
  global.autoSync = true;
  global.forceOffline = false;
  global.collectionFetched = true;
  global.token = 'site-session';
  global.localTimestamp = '2026-12-17 18:55:57';
  global.serverTimestamp = '2026-12-17 18:55:57';
  CollectionManager.isCollectionEmpty.mockReturnValue(false);
  const navigation = {
    addListener: events.addListener,
    setOptions: jest.fn(),
  };
  let tree;
  await act(async () => {
    tree = renderer.create(
      <CollectionScreen
        route={{params: {collectionGenre: 0}}}
        navigation={navigation}
      />,
    );
  });
  await act(async () => {
    focus();
  });
  // Collection à jour au démarrage : pas de téléchargement
  expect(CollectionManager.fetchCollection).not.toHaveBeenCalled();

  // Le profil apporte l'horodatage d'un ajout fait sur le site
  global.serverTimestamp = '2026-12-19 10:12:00';
  await act(async () => {
    AuthManager.listeners.forEach(listener => listener());
  });
  expect(CollectionManager.fetchCollection).toHaveBeenCalledTimes(1);

  // Autre ajout sur le site pendant le téléchargement, qui s'est terminé
  // avec l'horodatage du début : un second téléchargement suit le premier
  const [, onResult] = CollectionManager.fetchCollection.mock.calls[0];
  global.localTimestamp = '2026-12-19 10:12:00';
  global.serverTimestamp = '2026-12-19 10:13:00';
  const result = {items: [], error: '', done: true, totalItems: 0};
  await act(async () => [0, 1, 2].forEach(step => onResult(result, step)));
  expect(CollectionManager.fetchCollection).toHaveBeenCalledTimes(2);

  // À jour : pas de troisième
  global.localTimestamp = global.serverTimestamp;
  const [, onNextResult] = CollectionManager.fetchCollection.mock.calls[1];
  await act(async () => [0, 1, 2].forEach(step => onNextResult(result, step)));
  expect(CollectionManager.fetchCollection).toHaveBeenCalledTimes(2);

  // Écran fermé : il n'est plus prévenu
  await act(async () => tree.unmount());
  expect(AuthManager.listeners.size).toBe(0);
});
