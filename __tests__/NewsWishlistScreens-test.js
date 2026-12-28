/* Tests of the Actualité and Wishlist screens: the displayed lists follow the
 * current genre and sort, and are refreshed after a change made from a row or
 * when the screen gets the focus again.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {FlatList, RefreshControl, Share, Text} from 'react-native';
import NewsScreen from '../screens/NewsScreen';
import WishlistScreen from '../screens/WishlistScreen';
import {IconButton} from '../components/IconButton';
import {SearchField} from '../components/SearchField';
import {OptionSheet} from '../components/MenuSheet';
import {AlbumSortSheet} from '../components/AlbumSortSheet';
import {SegmentedControl} from '../components/SegmentedControl';
import CollectionManager from '../api/CollectionManager';
import * as APIManager from '../api/APIManager';
import {comeBackFromAlbum, makeFocusEvents} from '../test-utils/FakeNavigation';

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
jest.mock('../components/AlphabetIndexWheel', () => ({
  AlphabetIndexWheel: 'AlphabetIndexWheel',
}));
// The wheel is told of the scrolls of the list through its ref
const wheelScroll = jest.fn();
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
let events;
const onFocus = () => events.focus();
const navigation = {
  addListener: (...args) => events.addListener(...args),
  setOptions: jest.fn(),
};

beforeEach(() => {
  events = makeFocusEvents();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isConnected = true;
  global.forceOffline = false;
  global.albumGridMode = false;
  global.listSorts = null; // no saved sort
  jest.clearAllMocks();
});

afterEach(() => {
  act(() => tree.unmount());
});

const render = element => {
  act(() => {
    tree = renderer.create(element, {
      createNodeMock: ({type}) =>
        type === 'AlphabetIndexWheel' ? {onScroll: wheelScroll} : null,
    });
  });
};
const displayed = () =>
  tree.root.findByType(FlatList).props.data.map(item => item.ID_TOME);
// Chooses a sort mode, or the reversed order, in the sort menu
const selectSort = mode =>
  act(() => {
    const sheet = tree.root
      .findAllByType(OptionSheet)
      .find(sh => sh.props.title === 'Trier');
    sheet.props.onSelect(mode);
  });
// The switch is displayed only when the menu is open
const reverseSort = reversed =>
  act(() =>
    tree.root.findByType(AlbumSortSheet).props.sort.setReversed(reversed),
  );
// The album sheet goes through the list shown, in its order
const expectSiblingsShown = () => {
  const {data, renderItem} = tree.root.findByType(FlatList).props;
  const card = renderItem({item: data[0], index: 0});
  expect(card.props.getSiblings()).toEqual(data);
};
// Back from the album sheets, the list shows the last one reached
const expectReturnToAlbum = async () => {
  const {data, renderItem} = tree.root.findByType(FlatList).props;
  const {getSiblings} = renderItem({item: data[0], index: 0}).props;
  const scroll = jest
    .spyOn(FlatList.prototype, 'scrollToIndex')
    .mockImplementation(() => {});
  await comeBackFromAlbum(getSiblings, data[0], data[1], onFocus);
  expect(scroll.mock.calls).toEqual([
    [{index: 1, viewPosition: 0.5, animated: false}],
  ]);
  scroll.mockRestore();
};
const sortButton = () =>
  tree.root
    .findAllByType(IconButton)
    .find(b => b.props.accessibilityLabel === 'Trier');

describe('Actualité', () => {
  // The news of the current user, in the server order
  const userNews = [
    album(1, {ORIGINE: 'BD', DTE_PARUTION: '2026-10-01'}),
    album(2, {ORIGINE: 'BD', DTE_PARUTION: '2026-11-01'}),
    album(3, {ORIGINE: 'Mangas', DTE_PARUTION: '2026-09-01'}),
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

  it('shows the last album reached from the sheets of the news', async () => {
    global.token = 'token-return';
    render(renderNews(1));
    act(() => onFocus());
    answerUserNews();
    await expectReturnToAlbum();
  });

  it('sorts the user news of the current genre according to the sort menu', () => {
    global.token = 'token-sort';
    render(renderNews(1));
    act(() => onFocus());
    answerUserNews();

    // Most recent publication first by default (BD news only)
    expect(displayed()).toEqual([2, 1]);
    expect(sortButton().props.active).toBe(false);
    expectSiblingsShown();
    reverseSort(true);
    expect(displayed()).toEqual([1, 2]);
    expect(sortButton().props.active).toBe(true);
    // The reversed order is kept when the sort mode changes
    selectSort('serie');
    expect(displayed()).toEqual([2, 1]);
    reverseSort(false);
    expect(displayed()).toEqual([1, 2]);
  });

  it('fetches the user news again once rebuilt (theme change)', () => {
    global.token = 'token-theme';
    render(renderNews(1));
    act(() => onFocus());
    answerUserNews();
    expect(displayed()).toEqual([2, 1]);
    act(() => onFocus());
    expect(APIManager.fetchUserNews).toHaveBeenCalledTimes(1);

    // Rebuilt while it is shown: it gets no focus event
    act(() => tree.unmount());
    navigation.isFocused = () => true;
    render(renderNews(1));
    delete navigation.isFocused;
    expect(APIManager.fetchUserNews).toHaveBeenCalledTimes(2);
    answerUserNews();
    expect(displayed()).toEqual([2, 1]);
  });

  it('sorts a new edition at the date of the edition', () => {
    global.token = 'token-reissue';
    render(renderNews(1));
    act(() => onFocus());
    const callback = APIManager.fetchUserNews.mock.calls.slice(-1)[0][1];
    act(() => {
      callback({
        items: [
          album(1, {ORIGINE: 'BD', DTE_PARUTION: '2026-10-01'}),
          // Album of 1968, new edition of 2026
          album(2, {
            ORIGINE: 'BD',
            DTE_PARUTION: '1968-01-01',
            DATE_PARUTION_EDITION: '2026-11-01',
          }),
        ],
        error: '',
      });
    });
    expect(displayed()).toEqual([2, 1]);
  });

  it('keeps a sort for each tab', () => {
    global.token = 'token-tabs';
    render(renderNews(1));
    const trendsCallback = APIManager.fetchNews.mock.calls.find(
      call => !call[3],
    )[2];
    act(() => {
      trendsCallback({
        items: [
          album(5, {DTE_PARUTION: '2026-01-01'}),
          album(6, {DTE_PARUTION: '2026-06-01'}),
          album(4, {DTE_PARUTION: '2026-03-01'}),
        ],
        error: '',
      });
    });
    act(() => tree.root.findByType(SegmentedControl).props.onPress(1));
    // Server order (popularity) by default
    expect(displayed()).toEqual([5, 6, 4]);
    selectSort('parution');
    expect(displayed()).toEqual([6, 4, 5]);
    // The sort of the other tabs is unchanged
    act(() => tree.root.findByType(SegmentedControl).props.onPress(0));
    expect(sortButton().props.active).toBe(false);
    act(() => tree.root.findByType(SegmentedControl).props.onPress(1));
    expect(displayed()).toEqual([6, 4, 5]);
    expect(sortButton().props.active).toBe(true);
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

  describe('errors', () => {
    const ERROR = 'Erreur de connexion au serveur.';
    const shownError = () =>
      tree.root
        .findAllByType(Text)
        .map(text => text.props.children)
        .find(children => children === ERROR) ?? null;
    const refreshing = () =>
      tree.root.findByType(RefreshControl).props.refreshing;
    const selectTab = tab =>
      act(() => tree.root.findByType(SegmentedControl).props.onPress(tab));
    const answerNews = (mode, result) => {
      const call = APIManager.fetchNews.mock.calls
        .filter(c => (c[3]?.mode === 2) === (mode === 'forthcoming'))
        .slice(-1)[0];
      act(() => {
        call[2](result);
      });
    };

    it('shows the error of each tab on its own tab', () => {
      global.token = 'token-errors';
      render(renderNews(1));
      act(() => onFocus());
      // My news fail, then the trends and the forthcoming albums succeed
      act(() => {
        APIManager.fetchUserNews.mock.calls.slice(-1)[0][1]({
          items: [],
          error: ERROR,
        });
      });
      answerNews('trends', {items: [album(5)], error: ''});
      answerNews('forthcoming', {items: [album(6)], error: ''});

      expect(shownError()).toBe(ERROR);
      selectTab(1);
      expect(shownError()).toBeNull();
      selectTab(0);
      expect(shownError()).toBe(ERROR);
    });

    it('fetches the news of the tab again from the error message', () => {
      global.token = 'token-retry-button';
      render(renderNews(1));
      act(() => onFocus());
      act(() => {
        APIManager.fetchUserNews.mock.calls.slice(-1)[0][1]({
          items: [],
          error: ERROR,
        });
      });
      answerNews('trends', {items: [], error: ERROR});
      answerNews('forthcoming', {items: [album(6)], error: ''});
      // The fetch functions are async: act must not receive their promise
      const pressRetry = () =>
        act(() => {
          tree.root
            .findAll(
              node =>
                node.props.accessibilityRole === 'button' &&
                node.props.onPress &&
                node.findAll(text => text.props.children === 'Réessayer')
                  .length,
            )[0]
            .props.onPress();
        });

      // My news
      const nbUserNews = APIManager.fetchUserNews.mock.calls.length;
      const nbNews = APIManager.fetchNews.mock.calls.length;
      pressRetry();
      expect(APIManager.fetchUserNews.mock.calls.length).toBe(nbUserNews + 1);
      expect(APIManager.fetchNews.mock.calls.length).toBe(nbNews);

      // The trends (and the forthcoming albums, fetched with them)
      selectTab(1);
      pressRetry();
      expect(APIManager.fetchNews.mock.calls.length).toBe(nbNews + 2);
      answerNews('trends', {items: [album(5)], error: ''});
      expect(shownError()).toBeNull();
    });

    it('shows the loading of each tab on its own tab', () => {
      global.token = 'token-loading';
      render(renderNews(1));
      act(() => onFocus());
      // The trends arrive first: my news are still loading
      answerNews('trends', {items: [album(5)], error: ''});
      expect(refreshing()).toBe(true);
      selectTab(1);
      expect(refreshing()).toBe(false);
      selectTab(0);
      answerUserNews();
      expect(refreshing()).toBe(false);
    });

    it('fetches my news again on the next focus after a failure', () => {
      global.token = 'token-retry';
      render(renderNews(1));
      act(() => onFocus());
      expect(APIManager.fetchUserNews).toHaveBeenCalledTimes(1);
      act(() => {
        APIManager.fetchUserNews.mock.calls[0][1]({items: [], error: ERROR});
      });

      act(() => onFocus());
      expect(APIManager.fetchUserNews).toHaveBeenCalledTimes(2);
      answerUserNews();
      expect(shownError()).toBeNull();

      // Once fetched, they are not fetched again at each focus
      act(() => onFocus());
      expect(APIManager.fetchUserNews).toHaveBeenCalledTimes(2);
    });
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

  it('shows the last album reached from the sheets of the wishes', async () => {
    CollectionManager.getWishes.mockReturnValue(wishes);
    renderWishlist();
    await expectReturnToAlbum();
  });

  it('tells that the wishlist of a genre is empty', () => {
    CollectionManager.getWishes.mockReturnValue([]);
    // Albums of the other genres
    CollectionManager.numberOfWishAlbums.mockImplementation(genre =>
      genre === 2 ? 0 : 46,
    );
    render(
      <WishlistScreen
        route={{params: {collectionGenre: 2}}}
        navigation={navigation}
      />,
    );
    CollectionManager.numberOfWishAlbums.mockImplementation(() => 1);
    expect(
      tree.root
        .findAllByType(Text)
        .some(text => [text.props.children].flat().includes('Aucun album')),
    ).toBe(true);
    expect(tree.root.findAllByType(FlatList)).toHaveLength(0);
  });

  it('refreshes the list once an album is removed from a row', () => {
    CollectionManager.getWishes.mockReturnValue(wishes);
    renderWishlist();
    expect(displayed()).toEqual([2, 3, 1]); // most recent first
    expectSiblingsShown();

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
    selectSort('serie');
    expect(displayed()).toEqual([1, 2, 3]);
    reverseSort(true);
    expect(displayed()).toEqual([3, 2, 1]);

    act(() => onFocus());

    expect(displayed()).toEqual([3, 2, 1]);
  });

  describe('share', () => {
    const shareSheet = () =>
      tree.root.find(
        node =>
          node.props.title === 'Partager ma wishlist' && node.props.onSelect,
      );
    // The share button set in the header by the screen
    const pressShare = () => {
      const options = navigation.setOptions.mock.calls.at(-1)[0];
      act(() => options.headerRight().props.onPress());
    };

    beforeEach(() => {
      jest.useFakeTimers();
      jest.spyOn(Share, 'share').mockResolvedValue({});
    });

    afterEach(() => {
      delete global.openCollection;
      Share.share.mockRestore();
      jest.useRealTimers();
    });

    it('sends the list of the albums shown', () => {
      CollectionManager.getWishes.mockReturnValue(wishes);
      renderWishlist();
      expect(shareSheet().props.isVisible).toBe(false);
      pressShare();
      expect(shareSheet().props.isVisible).toBe(true);

      act(() => shareSheet().props.onSelect('list'));
      expect(shareSheet().props.isVisible).toBe(false);
      act(() => jest.runAllTimers());
      const {message} = Share.share.mock.calls[0][0];
      expect(message).toMatch(/^Ma wishlist BDovore : 3 albums/);
      expect(message).toContain('Série 2\n• Album 2');
    });

    it('shares the link of the public page', () => {
      global.openCollection = true;
      CollectionManager.getWishes.mockReturnValue(wishes);
      renderWishlist();
      pressShare();
      act(() => shareSheet().props.onSelect('link'));
      act(() => jest.runAllTimers());
      expect(Share.share.mock.calls[0][0].message).toContain(
        '/guest/wishlist?user=',
      );
    });
  });
});

describe('index wheel of the long lists', () => {
  const indexWheel = () => tree.root.findAllByType('AlphabetIndexWheel')[0];
  const list = () => tree.root.findByType(FlatList);
  // 'count' albums, 10 a month from December 2026, titles from A to Z
  const longList = (count = 60) =>
    Array.from({length: count}, (_, i) => {
      const month = String(12 - Math.floor(i / 10)).padStart(2, '0');
      return album(i + 1, {
        TITRE_TOME: String.fromCharCode(65 + (i % 26)) + i,
        ORIGINE: 'BD',
        DTE_PARUTION: `2026-${month}-01`,
        DATE_AJOUT: `${2026 - Math.floor(i / 20)}-01-01 10:00:00`,
      });
    });
  const months = ['12/26', '11/26', '10/26', '09/26', '08/26', '07/26'];
  const renderWishlist = albums => {
    CollectionManager.getWishes.mockReturnValue(albums);
    render(
      <WishlistScreen
        route={{params: {collectionGenre: 0}}}
        navigation={navigation}
      />,
    );
  };
  const expectFollowsScroll = () => {
    wheelScroll.mockClear();
    act(() =>
      list().props.onScroll({
        nativeEvent: {
          contentOffset: {y: 340},
          contentSize: {height: 6040},
          layoutMeasurement: {height: 600},
        },
      }),
    );
    expect(wheelScroll.mock.calls).toEqual([
      [{offset: 340, contentHeight: 6040, viewHeight: 600}],
    ]);
  };
  const expectSelectScrollsTo = (label, position) => {
    const scroll = jest
      .spyOn(FlatList.prototype, 'scrollToOffset')
      .mockImplementation(() => {});
    act(() => indexWheel().props.onSelect(label));
    const {getItemLayout, numColumns} = list().props;
    expect(scroll.mock.calls).toEqual([
      [
        {
          offset: getItemLayout(null, Math.floor(position / numColumns)).offset,
          animated: false,
        },
      ],
    ]);
    scroll.mockRestore();
  };

  it.each([false, true])('goes through the wishlist (grid: %p)', gridMode => {
    global.albumGridMode = gridMode;
    renderWishlist(longList());
    expect(indexWheel().props.letters).toEqual(['2026', '2025', '2024']);
    expect(indexWheel().props.accessibilityLabel).toBe('Index des années');
    expectSelectScrollsTo('2025', 20);
    expectFollowsScroll();
    // It replaces the scroll indicator
    expect(list().props.showsVerticalScrollIndicator).toBe(false);

    selectSort('titre');
    expect(indexWheel().props.letters).toHaveLength(26);
    expect(indexWheel().props.accessibilityLabel).toBe('Index alphabétique');
    // Not while searching
    act(() => tree.root.findByType(SearchField).props.onChangeText('A'));
    expect(indexWheel()).toBeUndefined();
    expect(list().props.showsVerticalScrollIndicator).toBe(true);
  });

  it('is not shown on a short wishlist', () => {
    renderWishlist(longList(19));
    selectSort('titre');
    expect(indexWheel()).toBeUndefined();
  });

  it('goes through each tab of the news', () => {
    global.token = 'token-wheel';
    render(
      <NewsScreen
        route={{params: {collectionGenre: 1}}}
        navigation={navigation}
      />,
    );
    act(() => onFocus());
    const result = {items: longList(), error: ''};
    act(() => {
      APIManager.fetchUserNews.mock.calls.slice(-1)[0][1](result);
      APIManager.fetchNews.mock.calls.forEach(call => call[2](result));
    });
    const showTab = tab =>
      act(() => tree.root.findByType(SegmentedControl).props.onPress(tab));

    expect(indexWheel().props.letters).toEqual(months);
    expect(indexWheel().props.accessibilityLabel).toBe('Index des mois');
    expectSelectScrollsTo('10/26', 20);
    expectFollowsScroll();

    // Trends: ranks
    showTab(1);
    expect(indexWheel().props.letters).toEqual([
      '10',
      '20',
      '30',
      '40',
      '50',
      '60',
    ]);
    expect(indexWheel().props.accessibilityLabel).toBe('Index du classement');
    expectSelectScrollsTo('30', 20);

    showTab(2);
    expect(indexWheel().props.letters).toEqual(months);
  });
});

describe('every sort mode', () => {
  // The sort functions are not mocked: the displayed order is checked
  const items = [
    album(1, {
      ORIGINE: 'BD',
      TITRE_TOME: 'Zorglub',
      NOM_SERIE: 'Spirou',
      NUM_TOME: '3',
      DATE_AJOUT: '2026-02-01 10:00:00',
      DTE_PARUTION: '2010-01-01',
      MOYENNE_NOTE_TOME: '4.9',
    }),
    album(2, {
      ORIGINE: 'BD',
      TITRE_TOME: 'astérix chez les Belges',
      NOM_SERIE: 'Astérix',
      NUM_TOME: '24',
      DATE_AJOUT: '2026-03-01 10:00:00',
      DATE_PARUTION_EDITION: '2015-01-01',
      MOYENNE_NOTE_TOME: '2.0',
    }),
    album(3, {
      ORIGINE: 'BD',
      TITRE_TOME: 'Le Bouclier arverne',
      NOM_SERIE: 'Astérix',
      NUM_TOME: '11',
      DATE_AJOUT: '2026-01-01 10:00:00',
      DTE_PARUTION: '2020-01-01',
      MOYENNE_NOTE_TOME: '3.0',
    }),
  ];
  // Natural order, then reversed order of each mode
  const expectedOrders = {
    titre: [
      [2, 3, 1],
      [1, 3, 2],
    ],
    // Only the series are reversed: the volumes stay in ascending order
    serie: [
      [3, 2, 1],
      [1, 3, 2],
    ],
    ajout: [
      [2, 1, 3],
      [3, 1, 2],
    ],
    parution: [
      [3, 2, 1],
      [1, 2, 3],
    ],
    moyenne: [
      [1, 3, 2],
      [2, 3, 1],
    ],
    // Server order
    popularite: [
      [1, 2, 3],
      [3, 2, 1],
    ],
  };
  const menuModes = () => tree.root.findByType(AlbumSortSheet).props.modes;
  const expectSorted = mode => {
    selectSort(mode);
    reverseSort(false);
    expect(displayed()).toEqual(expectedOrders[mode][0]);
    reverseSort(true);
    expect(displayed()).toEqual(expectedOrders[mode][1]);
  };

  describe('Wishlist', () => {
    const modes = ['titre', 'serie', 'ajout', 'parution', 'moyenne'];
    const renderWishlist = () => {
      CollectionManager.getWishes.mockReturnValue(items);
      render(
        <WishlistScreen
          route={{params: {collectionGenre: 0}}}
          navigation={navigation}
        />,
      );
    };

    it('lists the sort modes in the common order', () => {
      renderWishlist();
      expect(menuModes()).toEqual(modes);
    });

    it.each(modes)('sorts by %s in both directions', mode => {
      renderWishlist();
      expectSorted(mode);
    });

    it('displays the date used by the sort on the albums', () => {
      renderWishlist();
      const sortInfo = () =>
        tree.root
          .findByType(FlatList)
          .props.renderItem({item: items[0], index: 0}).props.sortInfo;
      // By date of addition by default
      expect(sortInfo()).toEqual(
        expect.objectContaining({label: '01/02/2026'}),
      );
      selectSort('parution');
      expect(sortInfo()).toEqual(
        expect.objectContaining({label: '2010', isPublicationDate: true}),
      );
      // The title is already displayed
      selectSort('titre');
      expect(sortInfo()).toBeNull();
    });
  });

  describe('Actualité', () => {
    const tabModes = {
      0: ['titre', 'serie', 'parution', 'moyenne'],
      1: ['titre', 'serie', 'parution', 'moyenne', 'popularite'],
      2: ['titre', 'serie', 'parution'],
    };
    // Displays the given tab, its albums received from the server
    const renderTab = tab => {
      global.token = 'token-every-sort-' + tab + '-' + Math.random();
      render(
        <NewsScreen
          route={{params: {collectionGenre: 1}}}
          navigation={navigation}
        />,
      );
      if (tab === 0) {
        act(() => onFocus());
        const callback = APIManager.fetchUserNews.mock.calls.slice(-1)[0][1];
        act(() => {
          callback({items, error: ''});
        });
      } else {
        const callback = APIManager.fetchNews.mock.calls
          .filter(call => (tab === 2) === (call[3]?.mode === 2))
          .slice(-1)[0][2];
        act(() => {
          callback({items, error: ''});
        });
      }
      act(() => tree.root.findByType(SegmentedControl).props.onPress(tab));
    };

    describe.each([0, 1, 2])('tab %s', tab => {
      it('lists the sort modes in the common order', () => {
        renderTab(tab);
        expect(menuModes()).toEqual(tabModes[tab]);
      });

      it.each(tabModes[tab])('sorts by %s in both directions', mode => {
        renderTab(tab);
        expectSorted(mode);
      });
    });
  });
});
