/* Tests of the Actualité and Wishlist screens: the displayed lists follow the
 * current genre and sort, and are refreshed after a change made from a row or
 * when the screen gets the focus again.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {FlatList} from 'react-native';
import NewsScreen from '../screens/NewsScreen';
import WishlistScreen from '../screens/WishlistScreen';
import {IconButton} from '../components/IconButton';
import {SegmentedControl} from '../components/SegmentedControl';
import CollectionManager from '../api/CollectionManager';
import * as APIManager from '../api/APIManager';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({
  fetch: () => Promise.resolve({}),
  addEventListener: jest.fn(),
}));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('../styles/CommonStyles', () => {
  // Any style is an empty object
  const styles = new Proxy({}, {get: () => ({})});
  return {
    CommonStyles: styles,
    AlbumItemHeight: 100,
    bdovored: 'red',
    bdovorlightred: 'red',
  };
});
jest.mock('../components/AlbumItem', () => ({AlbumItem: 'AlbumItem'}));
jest.mock('../components/AlbumGridItem', () => ({
  AlbumGridItem: 'AlbumGridItem',
}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../api/APIManager', () => ({
  onConnected: jest.fn((navigation, callback) => callback()),
  fetchUserNews: jest.fn(() => Promise.resolve()),
  fetchNews: jest.fn(() => Promise.resolve()),
}));
jest.mock('../api/CollectionManager', () => ({
  getWishes: jest.fn(() => []),
  numberOfWishAlbums: jest.fn(() => 1),
  CollectionGenres: [
    ['', '', '', ''],
    ['BD', '', '', ''],
    ['Mangas', '', '', ''],
    ['Comics', '', '', ''],
  ],
}));

const album = (ID_TOME, extra = {}) => ({
  ID_TOME,
  ID_EDITION: 1,
  ID_SERIE: ID_TOME,
  TITRE_TOME: 'Album ' + ID_TOME,
  NOM_SERIE: 'Série ' + ID_TOME,
  ...extra,
});

let tree;
let onFocus;
const navigation = {
  addListener: (event, callback) => {
    onFocus = callback;
    return () => {};
  },
  setOptions: jest.fn(),
};

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isConnected = true;
  global.forceOffline = false;
  global.albumGridMode = false;
  jest.clearAllMocks();
});

afterEach(() => {
  act(() => tree.unmount());
});

const render = element => {
  act(() => {
    tree = renderer.create(element);
  });
};
const displayed = () =>
  tree.root.findByType(FlatList).props.data.map(item => item.ID_TOME);
const pressIcon = label =>
  act(() =>
    tree.root
      .findAllByType(IconButton)
      .find(b => b.props.accessibilityLabel === label)
      .props.onPress(),
  );

describe('Actualité', () => {
  // The news of the current user, in the server order
  const userNews = [
    album(1, {ORIGINE: 'BD'}),
    album(2, {ORIGINE: 'BD'}),
    album(3, {ORIGINE: 'Mangas'}),
  ];
  const renderNews = collectionGenre => (
    <NewsScreen route={{params: {collectionGenre}}} navigation={navigation} />
  );
  // The screen callbacks are async functions: act must not receive their promise
  const answerUserNews = () => {
    const callback = APIManager.fetchUserNews.mock.calls.slice(-1)[0][1];
    act(() => {
      callback({items: userNews, error: ''});
    });
  };

  it('sorts the user news of the current genre according to the sort button', () => {
    global.token = 'token-sort';
    render(renderNews(1));
    act(() => onFocus());
    answerUserNews();

    // Ascending sort by default: the server order is reversed (BD news only)
    expect(displayed()).toEqual([2, 1]);
    pressIcon('Inverser le tri');
    expect(displayed()).toEqual([1, 2]);
    pressIcon('Inverser le tri');
    expect(displayed()).toEqual([2, 1]);
  });

  it('filters the user news fetched again with the current genre', () => {
    global.token = 'token-genre';
    render(renderNews(1));
    act(() => onFocus());
    answerUserNews();
    act(() => tree.update(renderNews(2)));
    expect(displayed()).toEqual([3]);

    // New login: the news are fetched again when the screen gets the focus
    // (listener created at the first render, with the BD genre)
    global.token = 'token-genre-2';
    act(() => onFocus());
    answerUserNews();

    expect(displayed()).toEqual([3]);
  });

  it('ignores the late news of a previous genre', () => {
    global.token = 'token-late';
    render(renderNews(1));
    const forthcomingOf = call => call[2];
    const forthcomingCalls = () =>
      APIManager.fetchNews.mock.calls.filter(call => call[3]?.mode === 2);
    const bdForthcoming = forthcomingOf(forthcomingCalls().slice(-1)[0]);

    act(() => tree.update(renderNews(2)));
    const mangasForthcoming = forthcomingOf(forthcomingCalls().slice(-1)[0]);
    act(() => {
      mangasForthcoming({items: [album(30)], error: ''});
    });
    // The answer for the BD genre arrives after the one for Mangas
    act(() => {
      bdForthcoming({items: [album(10)], error: ''});
    });

    act(() => tree.root.findByType(SegmentedControl).props.onPress(2));
    expect(displayed()).toEqual([30]);
  });
});

describe('Wishlist', () => {
  const wishes = [
    album(1, {DATE_AJOUT: '2026-01-01 10:00:00'}),
    album(2, {DATE_AJOUT: '2026-03-01 10:00:00'}),
    album(3, {DATE_AJOUT: '2026-02-01 10:00:00'}),
  ];
  const renderWishlist = () =>
    render(
      <WishlistScreen
        route={{params: {collectionGenre: 0}}}
        navigation={navigation}
      />,
    );

  it('refreshes the list once an album is removed from a row', () => {
    CollectionManager.getWishes.mockReturnValue(wishes);
    renderWishlist();
    expect(displayed()).toEqual([2, 3, 1]); // most recent first

    // Album 3 is removed from the wishlist from its row
    CollectionManager.getWishes.mockReturnValue(
      wishes.filter(w => w.ID_TOME !== 3),
    );
    const row = tree.root
      .findByType(FlatList)
      .props.renderItem({item: wishes[2], index: 2});
    act(() => row.props.refreshCallback());

    expect(displayed()).toEqual([2, 1]);
  });

  it('keeps the current sort when the screen gets the focus again', () => {
    CollectionManager.getWishes.mockReturnValue(wishes);
    renderWishlist();
    pressIcon("Tri par date d'ajout"); // sort by date off: database order
    expect(displayed()).toEqual([1, 2, 3]);

    act(() => onFocus());

    expect(displayed()).toEqual([1, 2, 3]);
  });
});
