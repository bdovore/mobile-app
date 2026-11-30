/**
 * Tests for the connection error handling on the app side:
 * - CollectionManager.fetchCollection stops at the first failing step but
 *   still reports all the steps as done,
 * - LoginScreen displays the error passed by an automatic relogin failure.
 */

import React from 'react';
import {Text} from 'react-native';
import renderer, {act} from 'react-test-renderer';

jest.spyOn(console, 'debug').mockImplementation(() => {});

jest.mock('realm', () => ({
  open: jest.fn(() => Promise.resolve({objects: () => []})),
  deleteFile: jest.fn(),
}));
jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(() => Promise.resolve({isConnected: true})),
  addEventListener: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../components/SmallLoadingIndicator', () => ({
  SmallLoadingIndicator: 'SmallLoadingIndicator',
}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {defaultText: {}, linkText: {}, errorTextStyle: {}},
}));
jest.mock('../api/APIManager', () => ({
  isValidToken: jest.fn(() => false),
  bdovoreBaseURL: 'https://www.bdovore.com',
}));
jest.mock('../api/Helpers', () => ({
  showToast: jest.fn(),
  setAndSaveGlobal: jest.fn(),
}));

const CollectionManager = require('../api/CollectionManager').default;
const LoginScreen = require('../screens/LoginScreen').default;
const APIManager = require('../api/APIManager');

describe('CollectionManager.fetchCollection', () => {
  const ok = {items: [1], error: '', done: true};
  const failed = {
    items: [],
    error: 'Erreur du serveur (HTTP 500).',
    done: true,
  };

  let callback;

  beforeEach(() => {
    callback = jest.fn();
    jest.spyOn(CollectionManager, 'clearDatabase').mockImplementation(() => {});
    jest.spyOn(CollectionManager, 'fetchSeries');
    jest.spyOn(CollectionManager, 'fetchAlbums');
    jest.spyOn(CollectionManager, 'fetchWishlist');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const mockStep = (method, result) => {
    CollectionManager[method].mockImplementation((navigation, cb) =>
      cb(result),
    );
  };

  it('fetches all the steps on success', () => {
    mockStep('fetchSeries', ok);
    mockStep('fetchAlbums', ok);
    mockStep('fetchWishlist', ok);

    CollectionManager.fetchCollection(null, callback);

    expect(CollectionManager.fetchWishlist).toHaveBeenCalled();
    expect(callback.mock.calls).toEqual([
      [ok, 0],
      [ok, 1],
      [ok, 2],
    ]);
  });

  it('aborts the next steps when fetching series fails', () => {
    mockStep('fetchSeries', failed);

    CollectionManager.fetchCollection(null, callback);

    expect(CollectionManager.fetchAlbums).not.toHaveBeenCalled();
    expect(CollectionManager.fetchWishlist).not.toHaveBeenCalled();
    const aborted = {items: [], error: failed.error, done: true};
    expect(callback.mock.calls).toEqual([
      [failed, 0],
      [aborted, 1],
      [aborted, 2],
    ]);
  });

  it('aborts the wishlist when fetching albums fails', () => {
    mockStep('fetchSeries', ok);
    mockStep('fetchAlbums', failed);

    CollectionManager.fetchCollection(null, callback);

    expect(CollectionManager.fetchWishlist).not.toHaveBeenCalled();
    const aborted = {items: [], error: failed.error, done: true};
    expect(callback.mock.calls).toEqual([
      [ok, 0],
      [failed, 1],
      [aborted, 2],
    ]);
  });

  it('waits for the last page before going to the next step', () => {
    let seriesCb;
    CollectionManager.fetchSeries.mockImplementation((navigation, cb) => {
      seriesCb = cb;
    });
    mockStep('fetchAlbums', ok);
    mockStep('fetchWishlist', ok);

    CollectionManager.fetchCollection(null, callback);
    seriesCb({items: [1], error: '', done: false});
    expect(CollectionManager.fetchAlbums).not.toHaveBeenCalled();

    seriesCb(ok);
    expect(CollectionManager.fetchAlbums).toHaveBeenCalledTimes(1);
    expect(CollectionManager.fetchWishlist).toHaveBeenCalledTimes(1);
  });
});

describe('LoginScreen', () => {
  const makeNavigation = () => ({
    addListener: jest.fn(() => () => {}),
    setParams: jest.fn(),
    navigate: jest.fn(),
    goBack: jest.fn(),
  });

  const texts = tree =>
    tree.root
      .findAllByType(Text)
      .map(node => [].concat(node.props.children).join(''));

  beforeEach(() => {
    global.login = 'user';
    global.passwd = 'secret';
    global.token = null;
    global.forceOffline = false;
  });

  const render = (navigation, route) => {
    let tree;
    act(() => {
      tree = renderer.create(
        <LoginScreen navigation={navigation} route={route} />,
      );
    });
    return tree;
  };

  it('shows the error passed by the caller and clears the param', () => {
    const navigation = makeNavigation();
    const error =
      'Impossible de se reconnecter au serveur : Trop de tentatives';
    const tree = render(navigation, {params: {error}});

    expect(texts(tree)).toContain(error);
    expect(navigation.setParams).toHaveBeenCalledWith({error: undefined});
  });

  it('shows the error even when a session is still active', () => {
    APIManager.isValidToken.mockReturnValue(true);
    global.token = '123-abcdef';
    const navigation = makeNavigation();
    const error = 'Impossible de se reconnecter au serveur : Compte inconnu';
    const tree = render(navigation, {params: {error}});

    const shown = texts(tree);
    expect(shown).toContain('Vous êtes connecté en tant que user');
    expect(shown).toContain(error);
    APIManager.isValidToken.mockReturnValue(false);
  });

  it('shows no error without route param', () => {
    const navigation = makeNavigation();
    const tree = render(navigation, undefined);

    expect(navigation.setParams).not.toHaveBeenCalled();
    expect(texts(tree).some(t => t.startsWith('Impossible'))).toBe(false);
  });
});
