import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Dimensions, FlatList, Text} from 'react-native';
import {SearchField} from '../components/SearchField';
import {SegmentedControl} from '../components/SegmentedControl';
import CollectionScreen from '../screens/CollectionScreen';
import NewsScreen from '../screens/NewsScreen';
import {notifyUndone} from '../components/UndoToast';
import ToCompleteScreen from '../screens/ToCompleteScreen';
import WishlistScreen from '../screens/WishlistScreen';
import {PresentationToggle} from '../components/PresentationToggle';
import {IconButton} from '../components/IconButton';
import CollectionManager from '../api/CollectionManager';
import SettingsManager from '../api/SettingsManager';
import {getGridColumns, getGridListTuning} from '../hooks/useAlbumPresentation';
import {getGridItemHeight} from '../components/GridLayout';
import * as APIManager from '../api/APIManager';
import {comeBackFromAlbum, makeFocusEvents} from '../test-utils/FakeNavigation';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({
  fetch: () => Promise.resolve({}),
  addEventListener: jest.fn(),
}));
jest.mock('../components/AlbumGridItem', () => ({
  AlbumGridItem: 'AlbumGridItem',
}));

jest.mock('../components/ProgressBar', () => ({ProgressBar: 'ProgressBar'}));
jest.mock('@react-navigation/native', () => ({useFocusEffect: jest.fn()}));
jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('../components/LoadingIndicator', () => ({
  LoadingIndicator: 'LoadingIndicator',
}));
jest.mock('@react-native-vector-icons/ionicons/static', () => 'Ionicons');
jest.mock('../components/AlbumItem', () => ({AlbumItem: 'AlbumItem'}));
jest.mock('../components/SerieItem', () => ({SerieItem: 'SerieItem'}));
jest.mock('../components/BottomSheet', () => ({BottomSheet: 'BottomSheet'}));
jest.mock('../components/MenuSheet', () => ({
  OptionSheet: 'OptionSheet',
  ReverseOrderCard: 'ReverseOrderCard',
}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/AlphabetIndexWheel', () => ({
  AlphabetIndexWheel: 'AlphabetIndexWheel',
}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {
    iconStyle: {},
    iconEnabledStyle: {},
    switchStyle: {},
    markIconDisabled: {},
  },
  AlbumItemHeight: 100,
}));
jest.mock('../api/APIManager', () => ({
  fetchNews: () => Promise.resolve(),
  fetchSeriesManquants: jest.fn(() => Promise.resolve()),
  fetchAlbumsManquants: jest.fn(() => Promise.resolve()),
  // Connected: the action is done at once
  onConnected: jest.fn((navigation, callback) => callback()),
}));
jest.mock('../api/Helpers', () => ({
  stripNewsByOrigin: items => items,
  filterSeriesWithSearchKeywords: items => items,
  filterAlbumsWithSearchKeywords: items => items,
  setAndSaveGlobal: (name, value) => {
    global[name] = value;
  },
  lowerCaseNoAccentuatedChars: text => text.toLowerCase(),
  titleSortKey: title => title,
  sliceSortByDate: jest.fn(items => [...items].reverse()),
  sliceSortByUserRating: jest.fn(items => [...items]),
  sliceSortAlbumsByTitle: jest.fn(items => [...(items ?? [])]),
  sliceSortAlbumsBySerie: jest.fn((items, reversed) =>
    reversed ? [...items].reverse() : [...items],
  ),
  sliceSortSeries: jest.fn((items, mode) =>
    mode == 0 ? [...items] : [...items].reverse(),
  ),
  getSerieSortValues: jest.fn(
    (items, mode) =>
      new Map(items.map(item => [item.ID_SERIE, item.NOM_SERIE])),
  ),
  getSerieSortLabel: (values, serie) => values.get(serie.ID_SERIE),
  formatParutionDate: date => date ?? '',
  dateToString: date => date.substring(0, 10),
  SerieSortCriteria: {5: {fromSerie: true}},
  safeScrollToOffset: jest.fn(),
  pluralWord: () => '',
  showToast: jest.fn(),
  getAlbumUID: item => item.ID_TOME * 1000000 + item.ID_EDITION,
  isValid: () => true,
  toDict: item => item,
}));
jest.mock('../api/CollectionManager', () => ({
  getAlbums: jest.fn(),
  getSeries: jest.fn(),
  numberOfAlbums: () => 2,
  numberOfSeries: () => 2,
  isCollectionEmpty: () => false,
  isAlbumExcluded: () => false,
  isSerieExcluded: jest.fn(serie => serie.IS_EXCLU == 1),
  setSerieExcludeFlag: jest.fn((serie, value) => {
    serie.IS_EXCLU = value ? 1 : 0;
  }),
  isSerieComplete: item => item === 1,
  getWishes: jest.fn(() => []),
  numberOfWishAlbums: () => 2,
  getFirstAlbumEditionOfSerieInCollection: item => item,
  getSerieInCollection: jest.fn(() => null),
  isTomeInWishlist: jest.fn(() => false),
  CollectionGenres: [['Tout', '', ' albums', ' séries']],
}));

let screen;
let events;
const focus = () => events.focus();
let albums;

beforeEach(() => {
  events = makeFocusEvents();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.autoSync = false;
  global.listSorts = null; // no saved sort
  global.listFilters = null; // no saved filter
  global.albumGridMode = false;
  global.albumGridSize = 'medium';
  albums = [
    {
      ID_TOME: 1,
      ID_EDITION: 10,
      ID_SERIE: 1,
      NOM_SERIE: 'Alpha',
      TITRE_TOME: 'Premier',
      FLG_LU: 'N',
      FLG_PRET: 'O',
      FLG_NUM: 'O',
    },
    {
      ID_TOME: 2,
      ID_EDITION: 20,
      ID_SERIE: 2,
      NOM_SERIE: 'Beta',
      TITRE_TOME: 'Second',
      FLG_LU: 'O',
      FLG_PRET: 'N',
      FLG_NUM: 'N',
    },
  ];
  CollectionManager.getAlbums.mockImplementation(() => albums);
  CollectionManager.getSeries.mockImplementation(() => albums);
  act(() => {
    screen = renderer.create(
      <CollectionScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{
          addListener: events.addListener,
          setOptions: jest.fn(),
        }}
      />,
    );
  });
});

afterEach(() => {
  act(() => screen.unmount());
});

const data = () => screen.root.findByType(FlatList).props.data;
const columns = size => getGridColumns(Dimensions.get('window').width, size);
const fontScale = () => Dimensions.get('window').fontScale;
const selectFilter = (menu, mode) => {
  const sheet = screen.root.findAllByType('OptionSheet')[menu];
  act(() => sheet.props.onSelect(sheet.props.options[mode].key));
};
const showAlbums = () =>
  act(() => screen.root.findByType(SegmentedControl).props.onPress(1));

it.each([1, 2, 3])(
  'preserves album filter %s after returning from an album',
  mode => {
    showAlbums();
    selectFilter(1, mode);
    expect(data()).toEqual([albums[0]]);
    act(() => focus());
    expect(data()).toEqual([albums[0]]);
  },
);

it('tells in the search field what is searched', () => {
  const placeholder = () =>
    screen.root.findByType(SearchField).props.placeholder;
  expect(placeholder()).toBe('Rechercher dans mes séries...');
  selectFilter(0, 1);
  expect(placeholder()).toBe('Rechercher dans mes séries complètes...');
  showAlbums();
  expect(placeholder()).toBe('Rechercher dans mes albums...');
  selectFilter(1, 1);
  expect(placeholder()).toBe('Rechercher dans mes albums non lus...');
});

it('removes a newly read album while keeping the unread filter on focus', () => {
  showAlbums();
  selectFilter(1, 1);
  albums[0].FLG_LU = 'O';
  act(() => focus());
  expect(data()).toEqual([]);
});

it('preserves the series filter on focus', () => {
  selectFilter(0, 1);
  expect(data()).toEqual([albums[0]]);
  act(() => focus());
  expect(data()).toEqual([albums[0]]);
});

it('preserves search and album sort on focus', () => {
  showAlbums();
  selectFilter(2, 1);
  act(() => screen.root.findByType(SearchField).props.onChangeText('Alpha'));
  act(() => focus());
  expect(data()).toEqual([albums[0]]);
  act(() => screen.root.findByType(SearchField).props.onChangeText(''));
  expect(data()).toEqual(albums);
});

it('sorts albums by purchase date and keeps it on focus', () => {
  const Helpers = require('../api/Helpers');
  showAlbums();
  Helpers.sliceSortByDate.mockClear();
  selectFilter(2, 3);
  expect(Helpers.sliceSortByDate).toHaveBeenLastCalledWith(
    albums,
    'DATE_ACHAT',
    false,
  );
  expect(data()).toEqual([albums[1], albums[0]]);
  act(() => focus());
  expect(Helpers.sliceSortByDate).toHaveBeenLastCalledWith(
    albums,
    'DATE_ACHAT',
    false,
  );
});

it('sorts the series by title by default', () => {
  const Helpers = require('../api/Helpers');
  expect(Helpers.sliceSortSeries).toHaveBeenLastCalledWith(
    albums,
    0,
    null,
    false,
  );
  expect(data()).toEqual(albums);
  // No sort value displayed
  const row = screen.root
    .findByType(FlatList)
    .props.renderItem({item: albums[0], index: 0});
  expect(row.props.sortInfo).toBeNull();
});

it('sorts the series by scenarist and keeps it with filter and focus', () => {
  const Helpers = require('../api/Helpers');
  selectFilter(3, 1);
  // The criteria values are taken from the albums of the collection
  expect(Helpers.getSerieSortValues).toHaveBeenLastCalledWith(albums, '1');
  const values = Helpers.getSerieSortValues.mock.results.slice(-1)[0].value;
  expect(Helpers.sliceSortSeries).toHaveBeenLastCalledWith(
    albums,
    '1',
    values,
    false,
  );
  expect(data()).toEqual([albums[1], albums[0]]);
  act(() => focus());
  expect(data()).toEqual([albums[1], albums[0]]);
  // Combined with a filter
  selectFilter(0, 2);
  expect(Helpers.sliceSortSeries).toHaveBeenLastCalledWith(
    [albums[1]],
    '1',
    expect.any(Map),
    false,
  );
  expect(data()).toEqual([albums[1]]);
});

it('reverses the series order, kept when the criterion changes', () => {
  const Helpers = require('../api/Helpers');
  const sortButton = () =>
    screen.root
      .findAllByType(IconButton)
      .find(b => b.props.accessibilityLabel === 'Trier les séries');
  // Order card of the series sort sheet
  const orderCard = () => screen.root.findAllByType('ReverseOrderCard')[1];
  const order = () =>
    orderCard().props.orders[orderCard().props.reversed ? 1 : 0].label;
  expect(order()).toBe('Titres de A à Z');
  expect(sortButton().props.active).toBe(false);

  act(() => orderCard().props.onChange(true));
  expect(Helpers.sliceSortSeries).toHaveBeenLastCalledWith(
    albums,
    0,
    null,
    true,
  );
  expect(order()).toBe('Titres de Z à A');
  // Reversed title order is not the default one
  expect(sortButton().props.active).toBe(true);

  // The direction is kept: reversed date order is the oldest first
  selectFilter(3, 4);
  expect(Helpers.sliceSortSeries).toHaveBeenLastCalledWith(
    albums,
    '4',
    expect.any(Map),
    true,
  );
  expect(order()).toBe("Les plus anciens d'abord");

  act(() => orderCard().props.onChange(false));
  expect(order()).toBe("Les plus récents d'abord");
});

it('reverses the albums order, kept when the sort mode changes', () => {
  const Helpers = require('../api/Helpers');
  showAlbums();
  const sortButton = () =>
    screen.root
      .findAllByType(IconButton)
      .find(b => b.props.accessibilityLabel === 'Trier');
  const orderCard = () => screen.root.findAllByType('ReverseOrderCard')[0];
  const order = () =>
    orderCard().props.orders[orderCard().props.reversed ? 1 : 0].label;
  expect(order()).toBe("Les plus récents d'abord");
  expect(sortButton().props.active).toBe(false);

  act(() => orderCard().props.onChange(true));
  expect(Helpers.sliceSortByDate).toHaveBeenLastCalledWith(
    albums,
    'DATE_AJOUT',
    true,
  );
  expect(order()).toBe("Les plus anciens d'abord");
  expect(sortButton().props.active).toBe(true);

  selectFilter(2, 4); // By rating
  expect(Helpers.sliceSortByUserRating).toHaveBeenLastCalledWith(
    albums,
    'USER_NOTE',
    true,
  );
  expect(order()).toBe("Les moins bien notés d'abord");

  selectFilter(2, 1); // By serie
  expect(Helpers.sliceSortAlbumsBySerie).toHaveBeenLastCalledWith(albums, true);
  expect(order()).toBe('Séries de Z à A');
  expect(data()).toEqual([albums[1], albums[0]]);

  selectFilter(2, 0); // By title
  expect(Helpers.sliceSortAlbumsByTitle).toHaveBeenLastCalledWith(albums, true);
  expect(order()).toBe('Titres de Z à A');
});

it.each([false, true])(
  'displays the value of the sort criterion on the series (grid=%s)',
  gridMode => {
    if (gridMode) {
      act(() => SettingsManager.toggleAlbumGridMode());
    }
    try {
      selectFilter(3, 1);
      const row = screen.root
        .findByType(FlatList)
        .props.renderItem({item: albums[1], index: 0});
      expect(row.props.sortInfo).toEqual({
        icon: 'fountain-pen-tip',
        label: 'Beta',
      });
    } finally {
      if (gridMode) {
        act(() => SettingsManager.toggleAlbumGridMode());
      }
    }
  },
);

it('shows the series sort button only for series', () => {
  const labels = () =>
    screen.root
      .findAllByType(IconButton)
      .map(button => button.props.accessibilityLabel);
  expect(labels()).toContain('Trier les séries');
  showAlbums();
  expect(labels()).not.toContain('Trier les séries');
  expect(labels()).toContain('Trier');
});

it('reapplies filters when a row requests a refresh', () => {
  showAlbums();
  selectFilter(1, 1);
  const row = screen.root
    .findByType(FlatList)
    .props.renderItem({item: albums[0], index: 0});
  albums[0].FLG_LU = 'O';
  act(() => row.props.refreshCallback());
  expect(data()).toEqual([]);
});

it('switches collection albums and series to the shared grid mode', () => {
  act(() => SettingsManager.toggleAlbumGridMode());
  expect(screen.root.findByType(FlatList).props.numColumns).toBe(
    columns('medium'),
  );
  let row = screen.root
    .findByType(FlatList)
    .props.renderItem({item: albums[0], index: 0});
  expect(row.props.gridWidth).toBeGreaterThan(0);
  showAlbums();
  row = screen.root
    .findByType(FlatList)
    .props.renderItem({item: albums[0], index: 0});
  expect(row.type).toBe('AlbumGridItem');
  expect(row.props.getSiblings()).toBe(
    screen.root.findByType(FlatList).props.data,
  );
  selectFilter(1, 1);
  albums[0].FLG_LU = 'O';
  act(() => focus());
  expect(data()).toEqual([]);
  act(() => SettingsManager.toggleAlbumGridMode());
  expect(screen.root.findByType(FlatList).props.numColumns).toBe(1);
});

it('synchronizes list/grid changes in both directions between news and collection', () => {
  global.isConnected = true;
  let news;
  act(() => {
    news = renderer.create(
      <NewsScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
    );
  });
  try {
    act(() => news.root.findByType(PresentationToggle).props.onPress());
    expect(news.root.findByType(FlatList).props.numColumns).toBe(
      columns('medium'),
    );
    expect(screen.root.findByType(FlatList).props.numColumns).toBe(
      columns('medium'),
    );
    act(() => SettingsManager.setAlbumGridSize('large'));
    expect(columns('large')).toBeLessThan(columns('medium'));
    expect(news.root.findByType(FlatList).props.numColumns).toBe(
      columns('large'),
    );
    expect(screen.root.findByType(FlatList).props.numColumns).toBe(
      columns('large'),
    );
    act(() => SettingsManager.setAlbumGridSize('medium'));
    act(() => screen.root.findByType(PresentationToggle).props.onPress());
    expect(news.root.findByType(FlatList).props.numColumns).toBe(1);
    expect(screen.root.findByType(FlatList).props.numColumns).toBe(1);
  } finally {
    act(() => news.unmount());
  }
});

it.each([false, true])(
  'renders the presentation button without raw text (grid=%s)',
  gridMode => {
    const button = PresentationToggle({gridMode, onPress: jest.fn()});
    const children = React.Children.toArray(button.props.children);
    expect(children.every(child => React.isValidElement(child))).toBe(true);
  },
);

it('shares the grid mode with ToComplete for missing albums and incomplete series', () => {
  global.isConnected = true;
  let toComplete;
  act(() => {
    toComplete = renderer.create(
      <ToCompleteScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
    );
  });
  const list = () => toComplete.root.findByType(FlatList);
  try {
    act(() => screen.root.findByType(PresentationToggle).props.onPress());
    expect(list().props.numColumns).toBe(columns('medium'));
    let row = list().props.renderItem({item: albums[0], index: 0});
    expect(row.props.gridWidth).toBeGreaterThan(0);
    // Series cards have 2 detail lines, below the search bar
    const height = getGridItemHeight(row.props.gridWidth, 2, fontScale());
    expect(list().props.getItemLayout(null, 2)).toEqual({
      length: height,
      offset: 40 + 2 * height,
      index: 2,
    });
    expect(row.props.showExclude).toBe(true);
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(1));
    row = list().props.renderItem({item: albums[0], index: 0});
    expect(row.type).toBe('AlbumGridItem');
    expect(row.props.showExclude).toBe(true);
    // The album sheet goes through the list shown
    expect(row.props.getSiblings()).toBe(list().props.data);
    act(() => toComplete.root.findByType(PresentationToggle).props.onPress());
    expect(list().props.numColumns).toBe(1);
    expect(screen.root.findByType(FlatList).props.numColumns).toBe(1);
    expect(list().props.getItemLayout).toEqual(expect.any(Function));
    row = list().props.renderItem({item: albums[0], index: 0});
    expect(row.type).toBe('AlbumItem');
    expect(row.props.getSiblings()).toBe(list().props.data);
  } finally {
    act(() => toComplete.unmount());
  }
});

it('shows the album again in ToComplete once "Ignorer" is undone elsewhere', () => {
  global.isConnected = true;
  let toComplete;
  let ignored = [];
  CollectionManager.isAlbumExcluded = album => ignored.includes(album.ID_TOME);
  act(() => {
    toComplete = renderer.create(
      <ToCompleteScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: events.addListener, setOptions: jest.fn()}}
      />,
    );
  });
  const shown = () =>
    toComplete.root.findByType(FlatList).props.data.map(item => item.ID_TOME);
  const answer = (fetch, items) =>
    act(() => {
      fetch.mock.calls.slice(-1)[0][1]({items, error: '', done: true});
    });
  try {
    act(() =>
      toComplete.root
        .findByType(FlatList)
        .props.refreshControl.props.onRefresh(),
    );
    answer(APIManager.fetchSeriesManquants, []);
    answer(APIManager.fetchAlbumsManquants, [
      {ID_TOME: 1, ID_EDITION: 1},
      {ID_TOME: 2, ID_EDITION: 1},
    ]);
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(1));
    // Ignored from its sheet: not in the list any more on return
    ignored = [1];
    act(() => focus());
    expect(shown()).toEqual([2]);
    ignored = [];
    act(() => notifyUndone());
    expect(shown().sort()).toEqual([1, 2]);
  } finally {
    CollectionManager.isAlbumExcluded = () => false;
    act(() => toComplete.unmount());
  }
});

it('shows in ToComplete the series that are not ignored any more on the website', () => {
  global.isConnected = true;
  let toComplete;
  act(() => {
    toComplete = renderer.create(
      <ToCompleteScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
    );
  });
  const list = () => toComplete.root.findByType(FlatList);
  try {
    act(() => list().props.refreshControl.props.onRefresh());
    const onSeries = APIManager.fetchSeriesManquants.mock.calls.slice(-1)[0][1];
    // The flag of the local collection is out of date
    const items = [{ID_SERIE: 1, IS_EXCLU: 1}, {ID_SERIE: 2}];
    act(() => {
      onSeries({items, error: '', done: true});
    });
    expect(list().props.data.map(serie => serie.ID_SERIE)).toEqual([1, 2]);
    expect(CollectionManager.setSerieExcludeFlag.mock.calls).toEqual([
      [items[0], false],
    ]);
    // Ignored from its row: hidden when the list is refreshed
    items[1].IS_EXCLU = 1;
    act(() => notifyUndone());
    expect(list().props.data.map(serie => serie.ID_SERIE)).toEqual([1]);

    // Its albums are hidden too, even the wished ones
    act(() => {
      APIManager.fetchAlbumsManquants.mock.calls.slice(-1)[0][1]({
        items: [
          {ID_TOME: 1, ID_EDITION: 1, ID_SERIE: 1},
          {ID_TOME: 2, ID_EDITION: 1, ID_SERIE: 2},
        ],
        error: '',
        done: true,
      });
    });
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(1));
    expect(list().props.data).toHaveLength(2);
    CollectionManager.isSerieExcluded.mockImplementation(
      serie => serie.ID_SERIE === 2,
    );
    act(() => notifyUndone());
    expect(list().props.data.map(item => item.ID_TOME)).toEqual([1]);
  } finally {
    CollectionManager.isSerieExcluded.mockImplementation(
      serie => serie.IS_EXCLU == 1,
    );
    act(() => toComplete.unmount());
  }
});

it('has an index wheel on the long lists of ToComplete', () => {
  global.isConnected = true;
  let toComplete;
  const wheelScroll = jest.fn();
  act(() => {
    toComplete = renderer.create(
      <ToCompleteScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
      {
        createNodeMock: ({type}) =>
          type === 'AlphabetIndexWheel' ? {onScroll: wheelScroll} : null,
      },
    );
  });
  const wheel = () => toComplete.root.findAllByType('AlphabetIndexWheel')[0];
  const list = () => toComplete.root.findByType(FlatList);
  const scroll = () =>
    act(() => list().props.onScroll({nativeEvent: {contentOffset: {y: 90}}}));
  const items = Array.from({length: 40}, (_, i) => ({
    ID_SERIE: i + 1,
    ID_TOME: i + 1,
    ID_EDITION: 1,
    NOM_SERIE: 'ABCD'[Math.floor(i / 10)] + i,
    TITRE_TOME: 'Album ' + i,
    DTE_PARUTION: `${2023 + Math.floor(i / 10)}-05-01`,
  }));
  const answer = (fetch, result) =>
    act(() => {
      fetch.mock.calls.slice(-1)[0][1]({
        items: result,
        error: '',
        totalItems: result.length,
        done: true,
      });
    });
  try {
    act(() => list().props.refreshControl.props.onRefresh());
    answer(APIManager.fetchSeriesManquants, items);
    answer(APIManager.fetchAlbumsManquants, items);

    // Series, by title
    expect(wheel().props.letters).toEqual(['A', 'B', 'C', 'D']);
    expect(list().props.showsVerticalScrollIndicator).toBe(false);
    scroll();
    expect(wheelScroll).toHaveBeenCalledTimes(1);

    // Series, by number of missing albums (mocked values: 3 to 0)
    const Helpers = require('../api/Helpers');
    Helpers.getSerieSortValues.mockImplementationOnce(
      () => new Map(items.map((item, i) => [i + 1, Math.floor(i / 10)])),
    );
    act(() =>
      toComplete.root
        .findAllByType('OptionSheet')
        .find(sheet => sheet.props.title === 'Trier les séries')
        .props.onSelect('5'),
    );
    expect(wheel().props.letters).toEqual(['3', '2', '1']);

    // Albums, by publication date (mocked sort: reversed list)
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(1));
    expect(wheel().props.letters).toEqual(['2026', '2025', '2024', '2023']);
    scroll();
    expect(wheelScroll).toHaveBeenCalledTimes(2);
  } finally {
    act(() => toComplete.unmount());
  }
});

it('keeps all 2192 missing albums across pages and remounts when switching from series', () => {
  global.isConnected = true;
  let toComplete;
  act(() => {
    toComplete = renderer.create(
      <ToCompleteScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
    );
  });
  const list = () => toComplete.root.findByType(FlatList);
  try {
    act(() => SettingsManager.toggleAlbumGridMode());
    act(() => list().props.refreshControl.props.onRefresh());
    const onSeries = APIManager.fetchSeriesManquants.mock.calls.slice(-1)[0][1];
    act(() => {
      onSeries({items: [{ID_SERIE: 1}], error: '', totalItems: 1, done: true});
    });
    const onAlbums = APIManager.fetchAlbumsManquants.mock.calls.slice(-1)[0][1];
    const items = Array.from({length: 2192}, (_, i) => ({
      ID_TOME: i + 1,
      ID_EDITION: 1,
      TITRE_TOME: 'Album ' + i,
      NOM_SERIE: 'Série',
    }));
    // The final page can arrive before an intermediate page.
    for (const [start, end, done] of [
      [0, 1000, false],
      [2000, 2192, true],
      [1000, 2000, false],
    ]) {
      act(() => {
        onAlbums({
          items: items.slice(start, end),
          error: '',
          totalItems: 2192,
          done,
        });
      });
    }
    const seriesList = list();
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(1));
    expect(list()).not.toBe(seriesList);
    expect(list().props.data).toHaveLength(2192);
    expect(new Set(list().props.data.map(list().props.keyExtractor)).size).toBe(
      2192,
    );
    const albumList = list();
    act(() => toComplete.root.findByType(PresentationToggle).props.onPress());
    expect(list()).not.toBe(albumList);
    expect(list().props.data).toHaveLength(2192);
  } finally {
    act(() => toComplete.unmount());
  }
});

it('sorts the series to complete and displays the value of the criterion', () => {
  global.isConnected = true;
  const Helpers = require('../api/Helpers');
  let toComplete;
  act(() => {
    toComplete = renderer.create(
      <ToCompleteScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
    );
  });
  const list = () => toComplete.root.findByType(FlatList);
  const sheet = () =>
    toComplete.root
      .findAllByType('OptionSheet')
      .find(sh => sh.props.title === 'Trier les séries');
  const row = () => list().props.renderItem({item: albums[1], index: 0});
  try {
    act(() => list().props.refreshControl.props.onRefresh());
    const onSeries = APIManager.fetchSeriesManquants.mock.calls.slice(-1)[0][1];
    const incomplete = [
      {ID_SERIE: 1, NOM_SERIE: 'Alpha', nb_album: 2},
      {ID_SERIE: 2, NOM_SERIE: 'Beta', nb_album: 5},
    ];
    act(() => {
      onSeries({items: incomplete, error: '', totalItems: 2, done: true});
    });
    // By title by default, without displayed value
    expect(Helpers.sliceSortSeries).toHaveBeenLastCalledWith(
      incomplete,
      0,
      null,
      false,
    );
    expect(row().props.sortInfo).toBeNull();

    // By scenarist: the values are taken from the local collection
    act(() => sheet().props.onSelect('1'));
    expect(Helpers.getSerieSortValues).toHaveBeenLastCalledWith(
      albums,
      '1',
      incomplete,
    );
    expect(list().props.data).toEqual([incomplete[1], incomplete[0]]);
    expect(row().props.sortInfo).toEqual({
      icon: 'fountain-pen-tip',
      label: 'Beta',
    });

    // By number of missing albums: already displayed on the series
    act(() => sheet().props.onSelect('5'));
    expect(row().props.sortInfo).toBeNull();
  } finally {
    act(() => toComplete.unmount());
  }
});

it('ignores the late results of a missing albums fetch superseded by a refresh', () => {
  global.isConnected = true;
  let toComplete;
  act(() => {
    toComplete = renderer.create(
      <ToCompleteScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
    );
  });
  const list = () => toComplete.root.findByType(FlatList);
  try {
    // Two refreshes in a row: the first fetch is superseded by the second one
    act(() => list().props.refreshControl.props.onRefresh());
    const firstOnSeries =
      APIManager.fetchSeriesManquants.mock.calls.slice(-1)[0][1];
    act(() => list().props.refreshControl.props.onRefresh());
    const onSeries = APIManager.fetchSeriesManquants.mock.calls.slice(-1)[0][1];

    const page = [{ID_SERIE: 1}, {ID_SERIE: 2}];
    act(() => onSeries({items: page, error: '', totalItems: 2, done: true}));
    // The late answer of the first fetch must not add the series twice
    act(() =>
      firstOnSeries({items: page, error: '', totalItems: 2, done: true}),
    );

    expect(list().props.data).toHaveLength(2);
  } finally {
    act(() => toComplete.unmount());
  }
});

it('keeps the error of the missing series when the missing albums are fetched', () => {
  global.isConnected = true;
  let toComplete;
  act(() => {
    toComplete = renderer.create(
      <ToCompleteScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
    );
  });
  const list = () => toComplete.root.findByType(FlatList);
  const ERROR = 'Erreur de connexion au serveur.';
  const shown = () =>
    toComplete.root
      .findAllByType(Text)
      .some(text => text.props.children === ERROR);
  try {
    act(() => list().props.refreshControl.props.onRefresh());
    const onSeries = APIManager.fetchSeriesManquants.mock.calls.slice(-1)[0][1];
    act(() => onSeries({items: [], error: ERROR, totalItems: 0, done: true}));
    // The albums are fetched next, and succeed
    const onAlbums = APIManager.fetchAlbumsManquants.mock.calls.slice(-1)[0][1];
    act(() =>
      onAlbums({items: [albums[0]], error: '', totalItems: 1, done: true}),
    );

    // The series failed: an error, not an empty list of series
    expect(shown()).toBe(true);
    // ... and they are fetched again next time
    expect(global.collectionManquantsUpdated).toBe(false);

    // or at once from the error message
    const nbFetches = APIManager.fetchSeriesManquants.mock.calls.length;
    act(() =>
      toComplete.root
        .findAll(
          node =>
            node.props.accessibilityRole === 'button' &&
            node.props.onPress &&
            node.findAll(text => text.props.children === 'Réessayer').length,
        )[0]
        .props.onPress(),
    );
    expect(APIManager.fetchSeriesManquants.mock.calls.length).toBe(
      nbFetches + 1,
    );
  } finally {
    act(() => toComplete.unmount());
  }
});

it.each([false, true])(
  'hides ownership only in forthcoming news (grid=%s)',
  gridMode => {
    global.isConnected = true;
    global.albumGridMode = gridMode;
    let news;
    act(() => {
      news = renderer.create(
        <NewsScreen
          route={{params: {collectionGenre: 0}}}
          navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
        />,
      );
    });
    const row = () =>
      news.root
        .findByType(FlatList)
        .props.renderItem({item: albums[0], index: 0});
    try {
      expect(row().props.showOwn).toBe(true);
      act(() => news.root.findByType(SegmentedControl).props.onPress(2));
      expect(row().props.showOwn).toBe(false);
      act(() => news.root.findByType(SegmentedControl).props.onPress(1));
      expect(row().props.showOwn).toBe(true);
    } finally {
      act(() => news.unmount());
    }
  },
);

// --- Grid layout optimizations ---------------------------------------------

const ListDefaults = {
  initialNumToRender: 6,
  maxToRenderPerBatch: 10,
  windowSize: 10,
};
const windowHeight = () => Dimensions.get('window').height;

// Checks getItemLayout and the rendering settings of a grid list against the
// width of the rendered cells and their number of detail lines.
const expectGridLayout = (list, nbDetails, headerHeight) => {
  const row = list.props.renderItem({item: albums[0], index: 0});
  const width = row.props.width ?? row.props.gridWidth;
  expect(width).toBeGreaterThan(0);
  const height = getGridItemHeight(width, nbDetails, fontScale());
  expect(list.props.getItemLayout(null, 3)).toEqual({
    length: height,
    offset: headerHeight + 3 * height,
    index: 3,
  });
  const tuning = getGridListTuning(height, windowHeight());
  expect(list.props.initialNumToRender).toBe(tuning.initialNumToRender);
  expect(list.props.maxToRenderPerBatch).toBe(tuning.maxToRenderPerBatch);
  expect(list.props.windowSize).toBe(tuning.windowSize);
};

const renderScreen = Screen => {
  let tree;
  act(() => {
    tree = renderer.create(
      <Screen
        route={{params: {collectionGenre: 0}}}
        navigation={{
          addListener: () => () => {},
          setOptions: jest.fn(),
          push: jest.fn(),
        }}
      />,
    );
  });
  return tree;
};

it('provides the grid layout of the collection series and albums', () => {
  const list = () => screen.root.findByType(FlatList);
  // List mode keeps its historical settings
  expect(list().props).toMatchObject(ListDefaults);
  act(() => SettingsManager.toggleAlbumGridMode());
  expectGridLayout(list(), 2, 40);
  showAlbums();
  // Sorted by date of addition: the date takes a detail line
  expectGridLayout(list(), 2, 40);
  act(() =>
    screen.root
      .findAllByType('OptionSheet')
      .find(sh => sh.props.title === 'Trier')
      .props.onSelect('titre'),
  );
  expectGridLayout(list(), 1, 40);
  act(() => SettingsManager.toggleAlbumGridMode());
  expect(list().props).toMatchObject(ListDefaults);
  expect(list().props.getItemLayout(null, 3).length).toBe(100);
});

it('follows the grid size in the grid layout', () => {
  act(() => SettingsManager.toggleAlbumGridMode());
  const list = () => screen.root.findByType(FlatList);
  const medium = list().props.getItemLayout(null, 0).length;
  act(() => SettingsManager.setAlbumGridSize('large'));
  expect(list().props.getItemLayout(null, 0).length).toBeGreaterThan(medium);
  expectGridLayout(list(), 2, 40);
  act(() => SettingsManager.setAlbumGridSize('medium'));
  act(() => SettingsManager.toggleAlbumGridMode());
});

it('provides the grid layout of the news albums (with edition date)', () => {
  global.isConnected = true;
  const news = renderScreen(NewsScreen);
  try {
    const list = () => news.root.findByType(FlatList);
    expect(list().props).toMatchObject(ListDefaults);
    act(() => SettingsManager.toggleAlbumGridMode());
    expectGridLayout(list(), 2, 40);
  } finally {
    act(() => SettingsManager.toggleAlbumGridMode());
    act(() => news.unmount());
  }
});

it('provides the grid layout of the albums to complete', () => {
  global.isConnected = true;
  const toComplete = renderScreen(ToCompleteScreen);
  try {
    const list = () => toComplete.root.findByType(FlatList);
    act(() => SettingsManager.toggleAlbumGridMode());
    expectGridLayout(list(), 2, 40);
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(1));
    // Sorted by publication date: the date takes a detail line
    expectGridLayout(list(), 2, 40);
  } finally {
    act(() => SettingsManager.toggleAlbumGridMode());
    act(() => toComplete.unmount());
  }
});

it('provides the grid layout of the wishlist', () => {
  CollectionManager.getWishes.mockImplementation(() =>
    albums.map((album, i) => ({...album, ID_TOME: i + 1, ID_EDITION: 1})),
  );
  const wishlist = renderScreen(WishlistScreen);
  try {
    const list = () => wishlist.root.findByType(FlatList);
    // The wishlist uses the FlatList default for initialNumToRender
    expect(list().props.initialNumToRender).toBeUndefined();
    act(() => SettingsManager.toggleAlbumGridMode());
    // Sorted by date of addition: the date takes a detail line
    expectGridLayout(list(), 2, 40);
  } finally {
    act(() => SettingsManager.toggleAlbumGridMode());
    act(() => wishlist.unmount());
  }
});

describe('filters of ToComplete', () => {
  const lastYear = new Date();
  lastYear.setMonth(lastYear.getMonth() - 3);
  const recent = lastYear.toISOString().slice(0, 10);
  const incomplete = [
    {ID_SERIE: 1, NOM_SERIE: 'Série en cours'},
    {ID_SERIE: 2, NOM_SERIE: 'Série finie'},
    {ID_SERIE: 3, NOM_SERIE: 'Série interrompue'},
  ];
  const status = {1: 'En cours', 2: 'Fini', 3: 'Interrompue'};
  const missing = [
    // FLG_FINI of the serie: 0 finished, 1 ongoing
    {ID_TOME: 11, ID_SERIE: 1, FLG_FINI: '1', DTE_PARUTION: recent},
    {ID_TOME: 12, ID_SERIE: 1, FLG_FINI: '1', DTE_PARUTION: '2010-05-01'},
    {ID_TOME: 21, ID_SERIE: 2, FLG_FINI: '0', DTE_PARUTION: '2001-01-01'},
    {ID_TOME: 99, ID_SERIE: 9, FLG_FINI: '0', DTE_PARUTION: null},
  ].map(album => ({
    ...album,
    ID_EDITION: 1,
    TITRE_TOME: 'Album ' + album.ID_TOME,
    NOM_SERIE: 'Série ' + album.ID_SERIE,
  }));
  let toComplete;
  const list = () => toComplete.root.findByType(FlatList);
  const sheet = () =>
    toComplete.root
      .findAllByType('OptionSheet')
      .find(node => /^Filtrer/.test(node.props.title));
  const filterButton = () =>
    toComplete.root.find(
      node =>
        /^Filtrer les/.test(node.props.accessibilityLabel) &&
        node.props.onPress,
    );
  const choose = mode => act(() => sheet().props.onSelect(mode));

  beforeEach(() => {
    global.isConnected = true;
    CollectionManager.getSerieInCollection.mockImplementation(id =>
      status[id] ? {LIB_FLG_FINI_SERIE: status[id]} : null,
    );
    CollectionManager.isTomeInWishlist.mockImplementation(
      album => album.ID_TOME === 12,
    );
    act(() => {
      toComplete = renderer.create(
        <ToCompleteScreen
          route={{params: {collectionGenre: 0}}}
          navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
        />,
      );
    });
    act(() => list().props.refreshControl.props.onRefresh());
    const onSeries = APIManager.fetchSeriesManquants.mock.calls.slice(-1)[0][1];
    act(() => {
      onSeries({items: incomplete, error: '', totalItems: 3, done: true});
    });
    const onAlbums = APIManager.fetchAlbumsManquants.mock.calls.slice(-1)[0][1];
    act(() => {
      onAlbums({items: missing, error: '', totalItems: 4, done: true});
    });
  });

  afterEach(() => {
    act(() => toComplete.unmount());
    CollectionManager.getSerieInCollection.mockReset();
    CollectionManager.isTomeInWishlist.mockReset();
  });

  it('keeps the series of the chosen status', () => {
    const ids = () =>
      list()
        .props.data.map(serie => serie.ID_SERIE)
        .sort();
    expect(ids()).toEqual([1, 2, 3]);
    expect(filterButton().props.active).toBe(false);
    act(() => filterButton().props.onPress());
    expect(sheet().props.isVisible).toBe(true);
    expect(sheet().props.title).toBe('Filtrer les séries');

    choose('1');
    expect(sheet().props.isVisible).toBe(false);
    expect(ids()).toEqual([1]);
    expect(filterButton().props.active).toBe(true);
    choose('2');
    expect(ids()).toEqual([2]);
    choose('3');
    expect(ids()).toEqual([3]);
  });

  it.each([
    ['0', [11, 12, 21, 99]],
    ['1', [12]],
    ['2', [11, 21, 99]],
    ['3', [11]],
    ['4', [11, 12]],
    ['5', [21, 99]],
  ])('keeps the missing albums of the filter %s', (mode, tomes) => {
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(1));
    expect(sheet().props.title).toBe('Filtrer les albums');
    choose(mode);
    expect(
      list()
        .props.data.map(album => album.ID_TOME)
        .sort(),
    ).toEqual(tomes);
  });

  it('keeps a filter for the series and another for the albums, saved', () => {
    choose('2');
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(1));
    expect(sheet().props.selectedKey).toBe(0);
    choose('1');
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(0));
    expect(String(sheet().props.selectedKey)).toBe('2');
    expect(JSON.parse(global.listFilters)).toEqual({
      'tocomplete.series': '2',
      'tocomplete.albums': '1',
    });
  });
});

describe('every sort mode', () => {
  const Helpers = require('../api/Helpers');
  const {SerieSortModes} = require('../components/SerieSortSheet');

  // Common order of the sort menus of the albums and of the series
  const menuOrder = [
    'titre',
    'serie',
    'scenariste',
    'dessinateur',
    'editeur',
    'manquants',
    'ajout',
    'achat',
    'parution',
    'note',
    'moyenne',
    'popularite',
  ];
  const serieModeNames = {
    0: 'titre',
    1: 'scenariste',
    2: 'dessinateur',
    3: 'editeur',
    4: 'ajout',
    5: 'manquants',
  };
  const expectInMenuOrder = names => {
    const positions = names.map(name => menuOrder.indexOf(name));
    expect(positions).not.toContain(-1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  };

  // Sort function and arguments (after the albums) expected for each mode
  const albumSortCalls = {
    titre: ['sliceSortAlbumsByTitle'],
    serie: ['sliceSortAlbumsBySerie'],
    ajout: ['sliceSortByDate', 'DATE_AJOUT'],
    achat: ['sliceSortByDate', 'DATE_ACHAT'],
    parution: ['sliceSortByDate', ['DATE_PARUTION_EDITION', 'DTE_PARUTION']],
    note: ['sliceSortByUserRating', 'USER_NOTE'],
    moyenne: ['sliceSortByUserRating', 'MOYENNE_NOTE_TOME'],
  };
  const lastCallArgs = name => Helpers[name].mock.calls.slice(-1)[0];

  const sheetOf = (root, title) =>
    root.findAllByType('OptionSheet').find(sh => sh.props.title === title);
  const keysOf = sheet => sheet.props.options.map(option => option.key);
  // Chooses the mode then the direction in a sort menu
  const choose = (root, title, key, reversed) => {
    act(() => sheetOf(root, title).props.onSelect(key));
    act(() =>
      sheetOf(root, title)
        .findByType('ReverseOrderCard')
        .props.onChange(reversed),
    );
  };

  describe('collection', () => {
    it('lists the album and series modes in the common order', () => {
      const albumKeys = keysOf(sheetOf(screen.root, 'Trier'));
      expect(albumKeys).toEqual(['titre', 'serie', 'ajout', 'achat', 'note']);
      expectInMenuOrder(albumKeys);
      const serieKeys = keysOf(sheetOf(screen.root, 'Trier les séries'));
      expect(serieKeys).toEqual(['0', '1', '2', '3', '4']);
      expectInMenuOrder(serieKeys.map(key => serieModeNames[key]));
    });

    describe.each(['titre', 'serie', 'ajout', 'achat', 'note'])(
      'albums by %s',
      mode => {
        it.each([false, true])('sorts the albums (reversed=%s)', reversed => {
          showAlbums();
          const [name, ...args] = albumSortCalls[mode];
          // The other direction first: the list is sorted again
          choose(screen.root, 'Trier', mode, !reversed);
          Helpers[name].mockClear();
          choose(screen.root, 'Trier', mode, reversed);
          expect(lastCallArgs(name)).toEqual([albums, ...args, reversed]);
        });
      },
    );

    describe.each(['0', '1', '2', '3', '4'])('series by mode %s', mode => {
      it.each([false, true])('sorts the series (reversed=%s)', reversed => {
        Helpers.getSerieSortValues.mockClear();
        choose(screen.root, 'Trier les séries', mode, !reversed);
        choose(screen.root, 'Trier les séries', mode, reversed);
        const [items, sortMode, values, sortReversed] =
          lastCallArgs('sliceSortSeries');
        expect([items, String(sortMode), sortReversed]).toEqual([
          albums,
          mode,
          reversed,
        ]);
        // No value needed to sort by title; otherwise computed once for the
        // mode (not again when only the direction changes)
        if (mode === '0') {
          expect(values).toBeNull();
          expect(Helpers.getSerieSortValues).not.toHaveBeenCalled();
        } else {
          expect(Helpers.getSerieSortValues).toHaveBeenCalledTimes(1);
          expect(lastCallArgs('getSerieSortValues')).toEqual([albums, mode]);
        }
        // The value of the criterion is displayed with the icon of the mode
        const row = screen.root
          .findByType(FlatList)
          .props.renderItem({item: albums[0], index: 0});
        expect(row.props.sortInfo).toEqual(
          mode === '0'
            ? null
            : {icon: SerieSortModes[mode].icon, label: 'Alpha'},
        );
      });
    });
  });

  describe('series and albums to complete', () => {
    let toComplete;
    const incomplete = [
      {ID_SERIE: 1, NOM_SERIE: 'Alpha', nb_album: 2},
      {ID_SERIE: 2, NOM_SERIE: 'Beta', nb_album: 5},
    ];
    const missing = [
      {ID_TOME: 1, ID_EDITION: 1, TITRE_TOME: 'Un', NOM_SERIE: 'Alpha'},
      {ID_TOME: 2, ID_EDITION: 1, TITRE_TOME: 'Deux', NOM_SERIE: 'Beta'},
    ];

    beforeEach(() => {
      global.isConnected = true;
      act(() => {
        toComplete = renderer.create(
          <ToCompleteScreen
            route={{params: {collectionGenre: 0}}}
            navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
          />,
        );
      });
      const list = toComplete.root.findByType(FlatList);
      act(() => list.props.refreshControl.props.onRefresh());
      const onSeries =
        APIManager.fetchSeriesManquants.mock.calls.slice(-1)[0][1];
      act(() => {
        onSeries({items: incomplete, error: '', totalItems: 2, done: true});
      });
      const onAlbums =
        APIManager.fetchAlbumsManquants.mock.calls.slice(-1)[0][1];
      act(() => {
        onAlbums({items: missing, error: '', totalItems: 2, done: true});
      });
    });

    afterEach(() => {
      act(() => toComplete.unmount());
    });

    it('lists the album and series modes in the common order', () => {
      const albumKeys = keysOf(sheetOf(toComplete.root, 'Trier'));
      expect(albumKeys).toEqual(['titre', 'serie', 'parution', 'moyenne']);
      expectInMenuOrder(albumKeys);
      const serieKeys = keysOf(sheetOf(toComplete.root, 'Trier les séries'));
      expect(serieKeys).toEqual(['0', '1', '2', '3', '5', '4']);
      expectInMenuOrder(serieKeys.map(key => serieModeNames[key]));
    });

    describe.each(['titre', 'serie', 'parution', 'moyenne'])(
      'albums by %s',
      mode => {
        it.each([false, true])('sorts the albums (reversed=%s)', reversed => {
          act(() =>
            toComplete.root.findByType(SegmentedControl).props.onPress(1),
          );
          const [name, ...args] = albumSortCalls[mode];
          // The other direction first: the list is sorted again
          choose(toComplete.root, 'Trier', mode, !reversed);
          Helpers[name].mockClear();
          choose(toComplete.root, 'Trier', mode, reversed);
          expect(lastCallArgs(name)).toEqual([missing, ...args, reversed]);
        });
      },
    );

    describe.each(['0', '1', '2', '3', '5', '4'])('series by mode %s', mode => {
      it.each([false, true])('sorts the series (reversed=%s)', reversed => {
        choose(toComplete.root, 'Trier les séries', mode, !reversed);
        Helpers.getSerieSortValues.mockClear();
        choose(toComplete.root, 'Trier les séries', mode, reversed);
        const [items, sortMode, values, sortReversed] =
          lastCallArgs('sliceSortSeries');
        expect([items, String(sortMode), sortReversed]).toEqual([
          incomplete,
          mode,
          reversed,
        ]);
        // The values are taken from the collection, or from the series (no
        // value needed to sort by title)
        if (mode === '0') {
          expect(values).toBeNull();
        } else {
          expect(lastCallArgs('getSerieSortValues')).toEqual([
            albums,
            mode,
            incomplete,
          ]);
        }
      });
    });
  });
});

it('gives a label and an icon to each series and album filter', () => {
  const sheet = title =>
    screen.root
      .findAllByType('OptionSheet')
      .find(sh => sh.props.title === title);
  for (const title of ['Filtrer les séries', 'Filtrer les albums']) {
    const options = sheet(title).props.options;
    expect(options.length).toBeGreaterThan(1);
    options.forEach(option => {
      expect(option.label).toEqual(expect.any(String));
      expect(option.icon).toEqual(expect.any(String));
    });
  }
  expect(sheet('Filtrer les albums').props.options.map(o => o.label)).toEqual([
    'Tous',
    'Non lus',
    'Prêtés',
    'Numériques',
  ]);
});

it('keeps the sorts when the collection is downloaded again', () => {
  global.isConnected = true;
  CollectionManager.fetchCollection = jest.fn();
  const sheet = title =>
    screen.root
      .findAllByType('OptionSheet')
      .find(sh => sh.props.title === title);
  act(() => sheet('Trier').props.onSelect('titre'));
  act(() => sheet('Trier les séries').props.onSelect('2'));
  act(() =>
    screen.root.findByType(FlatList).props.refreshControl.props.onRefresh(),
  );
  expect(CollectionManager.fetchCollection).toHaveBeenCalled();
  expect(sheet('Trier').props.selectedKey).toBe('titre');
  expect(sheet('Trier les séries').props.selectedKey).toBe('2');
  delete CollectionManager.fetchCollection;
});

it('reports a failed download of the collection', () => {
  const Helpers = require('../api/Helpers');
  global.isConnected = true;
  CollectionManager.fetchCollection = jest.fn();
  act(() =>
    screen.root.findByType(FlatList).props.refreshControl.props.onRefresh(),
  );
  const onFetched = CollectionManager.fetchCollection.mock.calls[0][1];
  act(() => onFetched({items: [], done: true, error: 'Connexion perdue'}, 1));
  expect(Helpers.showToast).toHaveBeenCalledWith(
    true,
    'Erreur lors de la synchronisation de la collection.',
    'Connexion perdue',
  );

  // The sync can be retried from the error message
  const retry = () =>
    screen.root.findAll(
      node =>
        node.props.accessibilityRole === 'button' &&
        node.props.onPress &&
        node.findAll(text => text.props.children === 'Réessayer').length,
    );
  act(() => retry()[0].props.onPress());
  expect(CollectionManager.fetchCollection).toHaveBeenCalledTimes(2);
  // The error is hidden while synchronizing again
  expect(retry().length).toBe(0);
  delete CollectionManager.fetchCollection;
});

it('shows the beginning of the list after a change of sort', () => {
  const Helpers = require('../api/Helpers');
  const sheet = title =>
    screen.root
      .findAllByType('OptionSheet')
      .find(sh => sh.props.title === title);
  const expectAtTop = () =>
    expect(Helpers.safeScrollToOffset).toHaveBeenLastCalledWith(
      expect.anything(),
      {offset: 40, animated: false},
    );
  Helpers.safeScrollToOffset.mockClear();
  act(() => sheet('Trier les séries').props.onSelect('1'));
  expectAtTop();
  Helpers.safeScrollToOffset.mockClear();
  act(() =>
    sheet('Trier les séries')
      .findByType('ReverseOrderCard')
      .props.onChange(true),
  );
  expectAtTop();

  showAlbums();
  Helpers.safeScrollToOffset.mockClear();
  act(() => sheet('Trier').props.onSelect('note'));
  expectAtTop();
  // Same sort: the list does not move
  Helpers.safeScrollToOffset.mockClear();
  act(() => sheet('Trier').props.onSelect('note'));
  expect(Helpers.safeScrollToOffset).not.toHaveBeenCalled();
});

it('computes the values of the serie sort once while searching', () => {
  const Helpers = require('../api/Helpers');
  act(() =>
    screen.root
      .findAllByType('OptionSheet')
      .find(sh => sh.props.title === 'Trier les séries')
      .props.onSelect('1'),
  );
  Helpers.getSerieSortValues.mockClear();
  const search = text =>
    act(() => screen.root.findByType(SearchField).props.onChangeText(text));
  search('A');
  search('Al');
  search('Alp');
  expect(Helpers.getSerieSortValues).not.toHaveBeenCalled();

  // The collection may have changed in another screen
  act(() => focus());
  expect(Helpers.getSerieSortValues).toHaveBeenCalled();
});

it('restores the series and album filters at the next display', () => {
  const sheet = title =>
    screen.root
      .findAllByType('OptionSheet')
      .find(sh => sh.props.title === title);
  act(() => sheet('Filtrer les séries').props.onSelect('2'));
  act(() => sheet('Filtrer les albums').props.onSelect('1'));
  expect(JSON.parse(global.listFilters)).toEqual({
    'collection.series': '2',
    'collection.albums': '1',
  });

  // The screen is displayed again (e.g. at the next launch)
  act(() => screen.unmount());
  act(() => {
    screen = renderer.create(
      <CollectionScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
    );
  });
  expect(sheet('Filtrer les séries').props.selectedKey).toBe('2');
  expect(sheet('Filtrer les albums').props.selectedKey).toBe('1');
  showAlbums();
  expect(data()).toEqual([albums[0]]); // not read
});

it('ignores a saved filter that no longer exists', () => {
  global.listFilters = JSON.stringify({'collection.albums': '42'});
  act(() => screen.unmount());
  act(() => {
    screen = renderer.create(
      <CollectionScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
      />,
    );
  });
  const sheet = screen.root
    .findAllByType('OptionSheet')
    .find(sh => sh.props.title === 'Filtrer les albums');
  expect(sheet.props.selectedKey).toBe(0);
});

describe('alphabetical index', () => {
  // 60 series or albums: '1 Bis', then 'Ax…' to 'Ex…' (none in 'B'), and 'Zz'
  const longList = () => {
    const names = ['1 Bis'];
    'ACDE'.split('').forEach(letter => {
      for (let i = 0; i < 14; i++) {
        names.push(`${letter}x ${i}`);
      }
    });
    names.push('Zz', 'Zz 2', 'Zz 3');
    return names.map((name, i) => ({
      ID_TOME: i + 1,
      ID_EDITION: i + 1,
      ID_SERIE: i + 1,
      NOM_SERIE: name,
      TITRE_TOME: name,
      FLG_LU: 'O',
      FLG_PRET: 'N',
      FLG_NUM: 'N',
    }));
  };
  const renderList = items => {
    albums = items;
    act(() => screen.unmount());
    act(() => {
      screen = renderer.create(
        <CollectionScreen
          route={{params: {collectionGenre: 0}}}
          navigation={{addListener: () => () => {}, setOptions: jest.fn()}}
        />,
      );
    });
  };
  const indexWheel = () => screen.root.findAllByType('AlphabetIndexWheel')[0];
  const sheet = title =>
    screen.root
      .findAllByType('OptionSheet')
      .find(sh => sh.props.title === title);

  it('is shown on the long lists of series sorted by title', () => {
    renderList(longList());
    // Only the letters with series
    expect(indexWheel().props.letters).toEqual(['#', 'A', 'C', 'D', 'E', 'Z']);
    expect(indexWheel().props.top).toBe(40);
    // Letter of the series at the top of the list for a scroll offset
    expect(indexWheel().props.letterAt(0)).toBe('#');
    expect(indexWheel().props.letterAt(40 + 100 * 14)).toBe('A');
    expect(indexWheel().props.letterAt(40 + 100 * 15)).toBe('C');
    expect(indexWheel().props.letterAt(40 + 100 * 15 + 99)).toBe('C');
    expect(indexWheel().props.letterAt(40 + 100 * 59)).toBe('Z');
  });

  it('is hidden on the short lists, while searching and for other sorts', () => {
    expect(indexWheel()).toBeUndefined(); // 2 series

    renderList(longList());
    act(() => screen.root.findByType(SearchField).props.onChangeText('A'));
    expect(indexWheel()).toBeUndefined();
    act(() => screen.root.findByType(SearchField).props.onChangeText(''));
    expect(indexWheel()).toBeDefined();

    // Sorted by date of addition or number of albums
    act(() => sheet('Trier les séries').props.onSelect('4'));
    expect(indexWheel()).toBeUndefined();
    act(() => sheet('Trier les séries').props.onSelect('5'));
    expect(indexWheel()).toBeUndefined();

    // Albums sorted by date of addition (default), then by title or serie
    showAlbums();
    expect(indexWheel()).toBeUndefined();
    act(() => sheet('Trier').props.onSelect('titre'));
    expect(indexWheel()).toBeDefined();
    act(() => sheet('Trier').props.onSelect('serie'));
    expect(indexWheel()).toBeDefined();
    act(() => sheet('Trier').props.onSelect('note'));
    expect(indexWheel()).toBeUndefined();
  });

  it('indexes the lists sorted by date on the years', () => {
    // From 2026 to 2022, 12 albums a year
    const items = longList().map((item, i) => ({
      ...item,
      DATE_AJOUT: `${2026 - Math.floor(i / 12)}-01-01 10:00:00`,
    }));
    renderList(items);
    // Series sorted by date of addition: mocked values of the criterion
    const Helpers = require('../api/Helpers');
    Helpers.getSerieSortValues.mockImplementation(
      series =>
        new Map(series.map(serie => [serie.ID_SERIE, serie.DATE_AJOUT])),
    );
    try {
      act(() => sheet('Trier les séries').props.onSelect('4'));
      // Mocked sort: reversed list
      expect(indexWheel().props.letters).toEqual([
        '2022',
        '2023',
        '2024',
        '2025',
        '2026',
      ]);
      expect(indexWheel().props.accessibilityLabel).toBe('Index des années');
    } finally {
      Helpers.getSerieSortValues.mockImplementation(
        series =>
          new Map(series.map(serie => [serie.ID_SERIE, serie.NOM_SERIE])),
      );
    }

    // Albums sorted by date of addition (default)
    showAlbums();
    expect(indexWheel().props.letters).toEqual([
      '2022',
      '2023',
      '2024',
      '2025',
      '2026',
    ]);
    expect(indexWheel().props.accessibilityLabel).toBe('Index des années');
  });

  it('indexes the lists sorted by rating on the stars', () => {
    const items = longList().map((item, i) => ({
      ...item,
      USER_NOTE: i < 50 ? 10 - Math.floor(i / 10) * 2 : null,
    }));
    renderList(items);
    showAlbums();
    act(() => sheet('Trier').props.onSelect('note'));
    // Mocked sort: list order; not rated albums have no label
    expect(indexWheel().props.letters).toEqual(['5★', '4★', '3★', '2★', '1★']);
    expect(indexWheel().props.accessibilityLabel).toBe('Index des notes');
    act(() => sheet('Trier').props.onSelect('titre'));
    expect(indexWheel().props.accessibilityLabel).toBe('Index alphabétique');
  });

  it('indexes the series on the value of the sort criterion', () => {
    renderList(longList());
    // The mocked values of the criterion are the names, in reversed order
    act(() => sheet('Trier les séries').props.onSelect('1'));
    expect(indexWheel().props.letters).toEqual(['Z', 'E', 'D', 'C', 'A', '#']);
    expect(indexWheel().props.letterAt(40 + 100 * 17)).toBe('D');
    // Unknown letter: the list does not move
    const Helpers = require('../api/Helpers');
    Helpers.safeScrollToOffset.mockClear();
    act(() => indexWheel().props.onSelect('B'));
    expect(Helpers.safeScrollToOffset).not.toHaveBeenCalled();
  });

  it('shows the first item of a letter at the top of the list', () => {
    const Helpers = require('../api/Helpers');
    renderList(longList());
    const scrolledTo = () =>
      Helpers.safeScrollToOffset.mock.calls.slice(-1)[0][1];
    Helpers.safeScrollToOffset.mockClear();
    act(() => indexWheel().props.onSelect('C'));
    // Below the search header, an item of 100 per line
    expect(scrolledTo()).toEqual({offset: 40 + 100 * 15, animated: false});
    act(() => indexWheel().props.onSelect('#'));
    expect(scrolledTo()).toEqual({offset: 40, animated: false});
  });

  it('goes to the line of the letter in grid mode', () => {
    const Helpers = require('../api/Helpers');
    global.albumGridMode = true;
    renderList(longList());
    const numColumns = screen.root.findByType(FlatList).props.numColumns;
    const layout = screen.root.findByType(FlatList).props.getItemLayout;
    expect(numColumns).toBeGreaterThan(1);
    const row = Math.floor(29 / numColumns);
    expect(indexWheel().props.letterAt(layout(null, row).offset)).toBe(
      row * numColumns >= 29 ? 'D' : 'C',
    );
    Helpers.safeScrollToOffset.mockClear();
    act(() => indexWheel().props.onSelect('D'));
    expect(Helpers.safeScrollToOffset).toHaveBeenLastCalledWith(
      expect.anything(),
      {
        offset: layout(null, row).offset,
        animated: false,
      },
    );
  });
});

it.each([false, true])(
  'shows the last album reached from the album sheets (grid: %s)',
  async grid => {
    // Enough albums for several rows in a grid
    albums = Array.from({length: 9}, (_, i) => ({
      ...albums[0],
      ID_TOME: i + 1,
      ID_EDITION: i + 1,
      ID_SERIE: i + 1,
      TITRE_TOME: 'Album ' + i,
    }));
    act(() => focus());
    showAlbums();
    if (grid) {
      act(() => SettingsManager.toggleAlbumGridMode());
    }
    const list = screen.root.findByType(FlatList);
    const {getSiblings} = list.props.renderItem({
      item: albums[0],
      index: 0,
    }).props;
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex');
    try {
      await comeBackFromAlbum(getSiblings, data()[0], data()[7], focus);
      expect(scroll.mock.calls).toEqual([
        [
          {
            index: grid ? Math.floor(7 / columns('medium')) : 7,
            viewPosition: 0.5,
            animated: false,
          },
        ],
      ]);
    } finally {
      scroll.mockRestore();
    }
  },
);

it('shows the last missing album reached from the album sheets', async () => {
  const toCompleteEvents = makeFocusEvents();
  let toComplete;
  act(() => {
    toComplete = renderer.create(
      <ToCompleteScreen
        route={{params: {collectionGenre: 0}}}
        navigation={{
          addListener: toCompleteEvents.addListener,
          setOptions: jest.fn(),
        }}
      />,
    );
  });
  const scroll = jest
    .spyOn(FlatList.prototype, 'scrollToIndex')
    .mockImplementation(() => {});
  try {
    act(() => toComplete.root.findByType(SegmentedControl).props.onPress(1));
    act(() => toCompleteEvents.focus());
    const fetched = APIManager.fetchAlbumsManquants.mock.calls.at(-1)[1];
    act(() =>
      fetched({
        items: albums,
        error: '',
        totalItems: albums.length,
        done: true,
      }),
    );
    const {data: shown, renderItem} =
      toComplete.root.findByType(FlatList).props;
    const {getSiblings} = renderItem({item: shown[0], index: 0}).props;
    await comeBackFromAlbum(
      getSiblings,
      shown[0],
      shown[1],
      toCompleteEvents.focus,
    );
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({index: 1}));
  } finally {
    scroll.mockRestore();
    act(() => toComplete.unmount());
  }
});

it('gives the series shown to their sheet', () => {
  const series = Array.from({length: 9}, (_, i) => ({
    ID_SERIE: i + 1,
    NOM_SERIE: 'Série ' + i,
  }));
  CollectionManager.getSeries.mockImplementation(() => series);
  act(() => focus());
  const shown = data();
  expect(shown).toHaveLength(9);
  const {getSiblings} = screen.root
    .findByType(FlatList)
    .props.renderItem({item: shown[0], index: 0}).props;
  expect(getSiblings()).toBe(shown);
});
