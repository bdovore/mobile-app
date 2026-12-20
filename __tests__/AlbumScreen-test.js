/* Tests of the album sheet (AlbumScreen): the attributes of the album in the
 * collection typed by the user (borrower, price) show the saved value again
 * when they could not be saved.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {TextInput} from 'react-native';
import AlbumScreen from '../screens/AlbumScreen';
import CollectionManager from '../api/CollectionManager';

jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAwareScrollView: 'KeyboardAwareScrollView',
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: 'DateTimePicker',
  DateTimePickerAndroid: {open: jest.fn()},
}));
jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({
  fetch: () => Promise.resolve({}),
  addEventListener: jest.fn(),
}));
jest.mock('../components/AlbumMarkers', () => ({AlbumMarkers: 'AlbumMarkers'}));
jest.mock('../components/AchatSponsorIcon', () => ({
  AchatSponsorIcon: 'AchatSponsorIcon',
}));
jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/MenuSheet', () => ({OptionSheet: 'OptionSheet'}));
jest.mock('../panels/CommentsPanel', () => 'CommentsPanel');
jest.mock('../panels/UserCommentPanel', () => 'UserCommentPanel');
jest.mock('../api/APIManager', () => ({
  fetchSimilAlbums: jest.fn(),
  fetchAlbumComments: jest.fn(),
  fetchIsAlbumExcluded: jest.fn(),
  getAlbumCoverURL: () => 'cover',
  fetchSerie: jest.fn(),
}));
jest.mock('../api/CollectionManager', () => ({
  isAlbumInCollection: jest.fn(() => true),
  getAlbumInCollection: jest.fn(),
  getNbOfUserAlbumsInSerie: jest.fn(() => 1),
  fetchAlbumEditions: jest.fn(),
  getAlbumEditionsInCollection: jest.fn(() => []),
  setAlbumBorrower: jest.fn(),
  setAlbumBorrowerEmail: jest.fn(),
  setAlbumPrice: jest.fn(),
  setAlbumComment: jest.fn(),
  setAlbumPurchaseDate: jest.fn(),
  setAlbumExcludedFlag: jest.fn(),
  getSerieInCollection: jest.fn(),
  getUserRating: jest.fn(() => 0),
}));

const album = {
  ID_TOME: 1,
  ID_EDITION: 10,
  ID_SERIE: 100,
  TITRE_TOME: 'Tome 1',
  NOM_SERIE: 'Série',
};
let saved;
let tree;

beforeEach(() => {
  jest.clearAllMocks();
  global.isConnected = true;
  global.localTimestamp = global.serverTimestamp = '2026-12-20 10:00:00';
  saved = {...album, FLG_PRET: 'O', NOM_PRET: 'Paul', EMAIL_PRET: '', cote: ''};
  CollectionManager.getAlbumInCollection.mockImplementation(() => saved);
  act(() => {
    tree = renderer.create(
      <AlbumScreen
        route={{params: {item: album}}}
        navigation={{push: jest.fn(), addListener: () => () => {}}}
      />,
    );
  });
  // Shows the attributes of the album in the collection
  act(() => tree.root.findByType('AlbumMarkers').props.expandCallback(true));
});

afterEach(() => act(() => tree.unmount()));

const input = placeholder =>
  tree.root
    .findAllByType(TextInput)
    .find(field => field.props.placeholder === placeholder);
const type = (placeholder, text) => {
  act(() => input(placeholder).props.onChangeText(text));
  act(() => input(placeholder).props.onEndEditing());
};

it('shows the saved borrower again when the new one could not be saved', () => {
  type('Nom', 'Jacques');
  expect(CollectionManager.setAlbumBorrower).toHaveBeenCalledWith(
    album,
    'Jacques',
    expect.any(Function),
  );
  const callback = CollectionManager.setAlbumBorrower.mock.calls[0][2];
  act(() => callback({error: 'Erreur de connexion au serveur.'}));
  expect(input('Nom').props.value).toBe('Paul');
});

it('keeps the new borrower once saved', () => {
  type('Nom', 'Jacques');
  const callback = CollectionManager.setAlbumBorrower.mock.calls[0][2];
  saved.NOM_PRET = 'Jacques';
  act(() => callback({error: ''}));
  expect(input('Nom').props.value).toBe('Jacques');
});

it('shows the saved borrower again when the collection must be synchronized first', () => {
  // The app refuses changes before the sync (an alert tells it)
  global.serverTimestamp = '2026-12-20 11:00:00';
  type('Nom', 'Jacques');
  expect(CollectionManager.setAlbumBorrower).not.toHaveBeenCalled();
  expect(input('Nom').props.value).toBe('Paul');
});

it('shows the saved price again when the collection must be synchronized first', () => {
  global.serverTimestamp = '2026-12-20 11:00:00';
  type('0,00', '12,50');
  expect(CollectionManager.setAlbumPrice).not.toHaveBeenCalled();
  expect(input('0,00').props.value).toBe('');
});
