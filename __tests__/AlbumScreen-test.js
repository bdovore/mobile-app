/* Tests of the album sheet (AlbumScreen): the attributes of the album in the
 * collection typed by the user (borrower, price) show the saved value again
 * when they could not be saved. The text typed (memo...) is saved when the
 * keyboard is closed without leaving the field, and is not replaced by a
 * refresh (marker change) before.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Keyboard, Text, TextInput} from 'react-native';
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

// Keyboard events, sent by the tests
const keyboardListeners = new Map();
jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
  keyboardListeners.set(event, listener);
  return {remove: () => keyboardListeners.delete(event)};
});
const closeKeyboard = () =>
  act(() => keyboardListeners.get('keyboardDidHide')?.());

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
  act(() =>
    tree.root.findByProps({testID: 'copy-details-toggle'}).props.onPress(),
  );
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

describe('text typed and not saved yet', () => {
  const showMemo = () =>
    act(() =>
      tree.root
        .findAllByType(Text)
        .find(text => text.props.children === 'Ajouter un mémo privé')
        .props.onPress(),
    );
  const typeOnly = (placeholder, text) =>
    act(() => input(placeholder).props.onChangeText(text));

  it('saves the memo when the keyboard is closed without leaving the field', () => {
    showMemo();
    typeOnly('Entrez vos remarques ici', 'Très bon état');
    expect(CollectionManager.setAlbumComment).not.toHaveBeenCalled();

    closeKeyboard();
    expect(CollectionManager.setAlbumComment).toHaveBeenCalledWith(
      album,
      'Très bon état',
      expect.any(Function),
    );
  });

  it('saves the borrower and the price the same way', () => {
    typeOnly('Nom', 'Jacques');
    typeOnly('0,00', '12,50');
    closeKeyboard();
    expect(CollectionManager.setAlbumBorrower).toHaveBeenCalledWith(
      album,
      'Jacques',
      expect.any(Function),
    );
    expect(CollectionManager.setAlbumPrice).toHaveBeenCalledWith(
      album,
      '12.50',
      expect.any(Function),
    );
  });

  it('keeps the memo typed when a marker is changed meanwhile', () => {
    showMemo();
    typeOnly('Entrez vos remarques ici', 'Très bon état');
    // Lu, Prêt...: the screen shows the saved values again
    act(() => tree.root.findByType('AlbumMarkers').props.refreshCallback());
    expect(input('Entrez vos remarques ici').props.value).toBe('Très bon état');
    // and still saves it
    closeKeyboard();
    expect(CollectionManager.setAlbumComment).toHaveBeenCalledTimes(1);
  });

  it('shows the saved values again on refresh once saved', () => {
    typeOnly('Nom', 'Jacques');
    act(() => input('Nom').props.onEndEditing());
    saved.NOM_PRET = 'Jacques';
    const callback = CollectionManager.setAlbumBorrower.mock.calls[0][2];
    act(() => callback({error: ''}));
    act(() => tree.root.findByType('AlbumMarkers').props.refreshCallback());
    expect(input('Nom').props.value).toBe('Jacques');
    // Already saved: closing the keyboard sends nothing more
    closeKeyboard();
    expect(CollectionManager.setAlbumBorrower).toHaveBeenCalledTimes(1);
  });

  it('saves the memo typed when leaving the screen', () => {
    showMemo();
    typeOnly('Entrez vos remarques ici', 'Très bon état');
    act(() => tree.unmount());
    expect(CollectionManager.setAlbumComment).toHaveBeenCalledTimes(1);
    // afterEach unmounts it again
    tree = {unmount: () => {}};
  });

  it('keeps the memo to send it again when it could not be saved', () => {
    showMemo();
    typeOnly('Entrez vos remarques ici', 'Très bon état');
    closeKeyboard();
    const callback = CollectionManager.setAlbumComment.mock.calls[0][2];
    act(() => callback({error: 'Erreur de connexion au serveur.'}));
    act(() => tree.root.findByType('AlbumMarkers').props.refreshCallback());
    expect(input('Entrez vos remarques ici').props.value).toBe('Très bon état');
    closeKeyboard();
    expect(CollectionManager.setAlbumComment).toHaveBeenCalledTimes(2);
  });
});

describe('saving feedback of the price', () => {
  const message = () =>
    tree.root.findAllByProps({testID: 'price-message'})[0]?.props.children;
  const isShown = props => tree.root.findAllByProps(props).length > 0;

  it('shows a spinner while saving, then a check that disappears', () => {
    jest.useFakeTimers();
    type('0,00', '12,5');
    expect(input('0,00').props.value).toBe('12,50');
    expect(input('0,00').props.editable).toBe(false);
    expect(isShown({testID: 'price-saving'})).toBe(true);

    const callback = CollectionManager.setAlbumPrice.mock.calls[0][2];
    saved.cote = '12.50';
    act(() => callback({error: ''}));
    expect(isShown({testID: 'price-saving'})).toBe(false);
    expect(isShown({name: 'check-circle'})).toBe(true);
    expect(input('0,00').props.editable).toBe(true);

    act(() => jest.advanceTimersByTime(2000));
    expect(isShown({name: 'check-circle'})).toBe(false);
    jest.useRealTimers();
  });

  it('keeps an invalid price typed and tells how to fix it', () => {
    type('0,00', '12,5x');
    expect(CollectionManager.setAlbumPrice).not.toHaveBeenCalled();
    expect(input('0,00').props.value).toBe('12,5x');
    expect(message()).toBe('Prix invalide, exemple : 12,50');

    // The message disappears as soon as the price is fixed
    act(() => input('0,00').props.onChangeText('12,5'));
    expect(message()).toBeUndefined();
    act(() => input('0,00').props.onEndEditing());
    expect(CollectionManager.setAlbumPrice).toHaveBeenCalledWith(
      album,
      '12.50',
      expect.any(Function),
    );
  });

  it('does not replace an invalid price typed on refresh', () => {
    type('0,00', '12,5x');
    act(() => tree.root.findByType('AlbumMarkers').props.refreshCallback());
    expect(input('0,00').props.value).toBe('12,5x');
  });

  it('shows the saved price again and tells it when the server refuses it', () => {
    type('0,00', '12,50');
    const callback = CollectionManager.setAlbumPrice.mock.calls[0][2];
    act(() => callback({error: 'Erreur de connexion au serveur.'}));
    expect(input('0,00').props.value).toBe('');
    expect(message()).toBe("Le prix n'a pas pu être enregistré");
    expect(isShown({name: 'check-circle'})).toBe(false);
  });

  it('keeps the spinner when the end of editing is reported twice', () => {
    // onEndEditing and onSubmitEditing are both called by the "done" key
    act(() => input('0,00').props.onChangeText('12,50'));
    act(() => input('0,00').props.onSubmitEditing());
    saved.cote = '12.50';
    act(() => input('0,00').props.onEndEditing());
    expect(CollectionManager.setAlbumPrice).toHaveBeenCalledTimes(1);
    expect(isShown({testID: 'price-saving'})).toBe(true);
  });
});
