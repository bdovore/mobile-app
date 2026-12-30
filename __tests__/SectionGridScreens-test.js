import React, {useState} from 'react';
import renderer, {act} from 'react-test-renderer';
import {
  Alert,
  Dimensions,
  ScrollView,
  SectionList,
  Text,
  TouchableOpacity,
} from 'react-native';
import {State} from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import {openSerie, takeLastItem} from '../components/BrowsedLists';
import SerieScreen from '../screens/SerieScreen';
import AuteurScreen from '../screens/AuteurScreen';
import {AlphabetIndexWheel} from '../components/AlphabetIndexWheel';
import {SectionHeaderHeight} from '../components/SectionHeader';
import SettingsManager from '../api/SettingsManager';
import {notifyUndone} from '../components/UndoToast';
import CollectionManager from '../api/CollectionManager';
import * as APIManager from '../api/APIManager';
import {getGridColumns, getGridListTuning} from '../hooks/useAlbumPresentation';
import {
  albumGridDetailCount,
  getGridItemHeight,
} from '../components/GridLayout';
import {comeBackFromAlbum, makeFocusEvents} from '../test-utils/FakeNavigation';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({
  fetch: () => Promise.resolve({}),
  addEventListener: jest.fn(),
}));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('@react-navigation/native', () => ({useFocusEffect: jest.fn()}));
jest.mock('../styles/CommonStyles', () => {
  // Any style is an empty object
  const styles = new Proxy({}, {get: () => ({})});
  return {
    CommonStyles: styles,
    AlbumImageHeight: 100,
    AlbumImageWidth: 90,
    SeparatorHeight: 1,
  };
});
jest.mock('../components/AlbumGridItem', () => ({
  AlbumGridItem: 'AlbumGridItem',
}));
jest.mock('../components/AlbumItem', () => ({AlbumItem: 'AlbumItem'}));
jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));
jest.mock('../components/CollapsableSection', () => ({
  CollapsableSection: ({right, children}) => [right, children],
}));
jest.mock('../components/LoadingIndicator', () => ({
  LoadingIndicator: 'LoadingIndicator',
}));
jest.mock('../components/RatingStars', () => ({RatingStars: 'RatingStars'}));
jest.mock('../components/SerieMarkers', () => ({SerieMarkers: 'SerieMarkers'}));
jest.mock('../components/BottomSheet', () => ({BottomSheet: 'BottomSheet'}));
jest.mock('../components/MenuSheet', () => ({
  OptionSheet: 'OptionSheet',
  ReverseOrderCard: 'ReverseOrderCard',
  MenuCard: 'MenuCard',
  MenuRow: 'MenuRow',
}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../api/APIManager', () => ({
  fetchSerieAlbums: jest.fn(),
  fetchExcludeStatusOfSerieAlbums: jest.fn(),
  fetchAlbum: jest.fn(),
  fetchSerie: jest.fn(),
  getSerieCoverURL: () => '',
  getAuteurCoverURL: () => '',
}));
jest.mock('../api/CollectionManager', () => ({
  getAlbumType: () => 0,
  getNbOfUserAlbumsInSerie: () => 1,
  getNbOfTomesInCollection: () => 1,
  getFirstAlbumEditionOfSerieInCollection: album => album,
  isAlbumExcluded: jest.fn(() => false),
  isAlbumInWishlist: jest.fn(() => false),
  getAlbumEditionsInCollection: jest.fn(() => []),
  isSerieExcluded: jest.fn(() => false),
  applySerieExclusions: jest.fn(),
  getAlbumsInSerie: () => [],
  refreshAlbumSeries: jest.fn(),
  getNbOfUserAlbumsByAuthor: () => 0,
}));

const makeAlbums = (count, serieId = 1) =>
  Array.from({length: count}, (_, i) => ({
    ID_TOME: serieId * 100 + i + 1,
    ID_EDITION: serieId * 100 + i + 1,
    ID_SERIE: serieId,
    NUM_TOME: i + 1,
    TITRE_TOME: `Tome ${i + 1}`,
    NOM_SERIE: `Série ${serieId}`,
    DTE_PARUTION: `2020-01-${String(i + 1).padStart(2, '0')}`,
  }));

const {width, height, fontScale} = Dimensions.get('window');
const columns = () => getGridColumns(width, 'medium');
let events;
const navigation = {
  addListener: (...args) => events.addListener(...args),
  setOptions: jest.fn(),
  push: jest.fn(),
};

let tree;
const list = () => tree.root.findByType(SectionList);
const sections = () => list().props.sections;
// Albums displayed by a grid row
const rowAlbums = row =>
  list()
    .props.renderItem({item: row})
    .props.items.map(album => album.ID_TOME);
// Props of the card rendered for an album of a grid row
const cellProps = (row, album) => {
  const element = list().props.renderItem({item: row});
  return element.props.renderCell(album).props;
};

const setGridMode = enabled => {
  if (SettingsManager.getAlbumGridMode() !== enabled) {
    act(() => SettingsManager.toggleAlbumGridMode());
  }
};

beforeEach(() => {
  events = makeFocusEvents();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isConnected = true;
  global.albumGridMode = false;
  global.albumGridSize = 'medium';
  global.showExcludedAlbums = false;
  global.listSorts = null; // no saved sort
  jest.clearAllMocks();
  CollectionManager.isAlbumExcluded.mockImplementation(() => false);
});

afterEach(() => {
  if (tree) {
    act(() => tree.unmount());
    tree = null;
  }
});

const expectGridTuning = nbDetails => {
  const itemWidth = Math.floor(width / columns());
  const tuning = getGridListTuning(
    getGridItemHeight(itemWidth, nbDetails, fontScale),
    height,
  );
  expect(list().props).toMatchObject(tuning);
};

// Back from the album sheets, the list shows the last one reached
const expectReturnToAlbum = async events => {
  const [card] = tree.root.findAll(
    node => typeof node.props.getSiblings === 'function',
  );
  const {getSiblings} = card.props;
  const shown = getSiblings();
  const scroll = jest
    .spyOn(SectionList.prototype, 'scrollToLocation')
    .mockImplementation(() => {});
  await comeBackFromAlbum(getSiblings, shown[0], shown.at(-1), events.focus);
  expect(scroll).toHaveBeenCalledWith({
    sectionIndex: sections().length - 1,
    itemIndex: sections().at(-1).data.length - 1,
    viewPosition: 0.5,
    animated: false,
  });
  scroll.mockRestore();
  // The rows not laid out yet can be reached
  expect(
    list().props.getItemLayout ?? list().props.onScrollToIndexFailed,
  ).toEqual(expect.any(Function));
};

const ERROR = 'Erreur de connexion au serveur.';
const shownTexts = () =>
  tree.root.findAllByType(Text).map(text => text.props.children);
// The 'Réessayer' button of the error message
const pressRetry = () =>
  act(() =>
    tree.root
      .findAll(
        node =>
          node.props.accessibilityRole === 'button' &&
          node.props.onPress &&
          node.findAll(text => text.props.children === 'Réessayer').length,
      )[0]
      .props.onPress(),
  );

describe('SerieScreen', () => {
  let albums;

  const renderSerie = (
    result = {items: albums, error: ''},
    serieFields = {},
  ) => {
    APIManager.fetchSerieAlbums.mockImplementation((id, callback) =>
      callback(result),
    );
    act(() => {
      tree = renderer.create(
        <SerieScreen
          route={{
            params: {
              item: {
                ID_SERIE: 1,
                NOM_SERIE: 'Série 1',
                HISTOIRE_SERIE: 'Il était une fois',
                ...serieFields,
              },
            },
          }}
          navigation={navigation}
        />,
      );
    });
  };

  beforeEach(() => {
    albums = makeAlbums(7);
  });

  it.each([
    ['Collectif', 'AUTEURS'],
    ['Peyo', 'AUTEUR'],
  ])('labels the author %s: %s', (name, label) => {
    albums = albums.map(album => ({
      ...album,
      ID_SCENAR: 5,
      ID_DESSIN: 5,
      ID_COLOR: 5,
      scpseudo: name,
      depseudo: name,
      copseudo: name,
    }));
    renderSerie();
    const labels = tree.root
      .findAllByType(Text)
      .map(text => text.props.children)
      .filter(text => /^AUTEURS?$/.test(text));
    expect(labels).toEqual([label]);
  });

  it.each([false, true])(
    'gives the albums shown to their sheet, in their order (grid: %s)',
    grid => {
      setGridMode(grid);
      CollectionManager.isAlbumExcluded.mockImplementation(
        album => album.ID_TOME === 102,
      );
      global.showExcludedAlbums = false;
      renderSerie();
      const [card] = tree.root.findAll(
        node => typeof node.props.getSiblings === 'function',
      );
      expect(card.props.getSiblings().map(album => album.ID_TOME)).toEqual([
        101, 103, 104, 105, 106, 107,
      ]);
      CollectionManager.isAlbumExcluded.mockImplementation(() => false);
      setGridMode(false);
    },
  );

  it.each([false, true])(
    'shows the last album reached from the sheets (grid: %s)',
    async grid => {
      setGridMode(grid);
      renderSerie();
      await expectReturnToAlbum(events);
      setGridMode(false);
    },
  );

  it('tells how many albums of the serie are owned', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    renderSerie(undefined, {NB_TOME: 7, NB_ALBUM: 7});
    const [button] = tree.root
      .findAllByType(TouchableOpacity)
      .filter(node => node.props.onPress?.name === 'onShowNumberOfAlbums');
    act(() => button.props.onPress());
    expect(alert).toHaveBeenCalledWith(
      'Série 1',
      '1 album possédé sur un total de 7 parus.\n1 tome possédé sur 7.',
    );
    alert.mockRestore();
  });

  it('loads the serie again from the error message', () => {
    renderSerie({items: [], error: ERROR});
    expect(shownTexts()).toContain(ERROR);
    APIManager.fetchSerieAlbums.mockImplementation((id, callback) =>
      callback({items: albums, error: ''}),
    );
    pressRetry();
    expect(APIManager.fetchSerieAlbums).toHaveBeenCalledTimes(2);
    expect(shownTexts()).not.toContain(ERROR);
  });

  it('displays one album per item in list mode', () => {
    renderSerie();
    expect(sections()[0].data.map(a => a.ID_TOME)).toEqual(
      albums.map(a => a.ID_TOME),
    );
    expect(list().props.initialNumToRender).toBeUndefined();
    // Covers are only prefetched in grid mode
    expect(list().props.onViewableItemsChanged).toBeUndefined();
  });

  it('only keeps the albums around the visible ones in list mode', () => {
    jest.useFakeTimers();
    try {
      const count = 300;
      albums = makeAlbums(count);
      renderSerie();
      const drawn = () =>
        tree.root
          .findAllByType('AlbumItem')
          .map(row => row.props.item.NUM_TOME);
      const layout = {width, height: 700};
      // Rows of 100 and their separators of 1 (see CommonStyles above)
      const contentSize = {
        width,
        height: SectionHeaderHeight + count * 101 - 1,
      };
      const scrollView = () => tree.root.findByType(ScrollView).props;
      act(() => {
        scrollView().onLayout({nativeEvent: {layout}});
        scrollView().onContentSizeChange(width, contentSize.height);
      });
      act(() => jest.advanceTimersByTime(2000));
      expect(drawn()).toContain(1);
      // Down to the end of the list
      const end = contentSize.height - layout.height;
      for (let y = 0; y < end + 500; y += 500) {
        act(() => {
          scrollView().onScroll({
            timeStamp: y,
            nativeEvent: {
              contentOffset: {x: 0, y: Math.min(y, end)},
              contentSize,
              layoutMeasurement: layout,
            },
          });
          jest.advanceTimersByTime(200);
        });
      }
      act(() => jest.advanceTimersByTime(2000));
      expect(drawn()).toContain(count);
      expect(drawn()).not.toContain(100);
      expect(drawn().length).toBeLessThan(100);
    } finally {
      jest.useRealTimers();
    }
  });

  it('displays albums as virtualized rows of cards in grid mode', () => {
    setGridMode(true);
    renderSerie();
    expect(list().props.disableVirtualization).toBeFalsy();
    expectGridTuning(albumGridDetailCount(false));
    const rows = sections()[0].data;
    expect(rows).toHaveLength(Math.ceil(albums.length / columns()));
    expect(rows.flat().map(a => a.ID_TOME)).toEqual(albums.map(a => a.ID_TOME));
    expect(rows.slice(0, -1).every(row => row.length === columns())).toBe(true);
    expect(rowAlbums(rows[0])).toEqual(rows[0].map(a => a.ID_TOME));
    // The section header still counts albums, not rows
    const header = list().props.renderSectionHeader({section: sections()[0]});
    expect(header.props.count).toBe(albums.length);
    // The covers following the visible ones are prefetched: the list then
    // also gets the key of its visible section headers
    expect(list().props.onViewableItemsChanged).toEqual(expect.any(Function));
    expect(list().props.keyExtractor(sections()[0], null)).toBe('null');
  });

  it('hides the excluded albums once the server has told them', () => {
    let answer;
    APIManager.fetchExcludeStatusOfSerieAlbums.mockImplementation(
      (id, callback) => (answer = callback),
    );
    const excluded = new Set();
    CollectionManager.applySerieExclusions.mockImplementation(
      (serie, albums, tomes) =>
        tomes.forEach(id => excluded.add(parseInt(id, 10))),
    );
    CollectionManager.isAlbumExcluded.mockImplementation(album =>
      excluded.has(album.ID_TOME),
    );
    renderSerie();
    expect(sections()[0].data).toHaveLength(7);
    act(() => answer({items: ['102'], error: ''}));
    APIManager.fetchExcludeStatusOfSerieAlbums.mockReset();
    CollectionManager.applySerieExclusions.mockReset();
    expect(sections()[0].data.map(a => a.ID_TOME)).toEqual([
      101, 103, 104, 105, 106, 107,
    ]);
  });

  it('keeps showing the albums of a serie ignored as a whole', () => {
    CollectionManager.isAlbumExcluded.mockImplementation(() => true);
    CollectionManager.isSerieExcluded.mockReturnValue(true);
    try {
      renderSerie();
      expect(sections()[0].data).toHaveLength(7);
      // Not ignored any more, from one of its albums
      CollectionManager.isSerieExcluded.mockReturnValue(false);
      CollectionManager.isAlbumExcluded.mockImplementation(
        album => album.ID_TOME === 102,
      );
      act(() => notifyUndone());
      expect(sections()[0].data).toHaveLength(6);
    } finally {
      CollectionManager.isSerieExcluded.mockReturnValue(false);
    }
  });

  it('does not leave holes in the grid for hidden excluded albums', () => {
    setGridMode(true);
    CollectionManager.isAlbumExcluded.mockImplementation(
      album => album.ID_TOME === 102,
    );
    renderSerie();
    let ids = sections()[0]
      .data.flat()
      .map(a => a.ID_TOME);
    expect(ids).not.toContain(102);
    expect(ids).toHaveLength(albums.length - 1);
    // Showing excluded albums puts it back
    const toggle = tree.root.findByType('MenuRow');
    act(() => toggle.props.onPress());
    ids = sections()[0]
      .data.flat()
      .map(a => a.ID_TOME);
    expect(ids).toContain(102);
  });

  it('does not rebuild the grid rows on unrelated updates', () => {
    setGridMode(true);
    renderSerie();
    const before = sections();
    // Re-render the screen with the same parameters
    act(() =>
      tree.update(
        <SerieScreen
          route={{
            params: {
              item: {
                ID_SERIE: 1,
                NOM_SERIE: 'Série 1',
                HISTOIRE_SERIE: 'Il était une fois',
              },
            },
          }}
          navigation={navigation}
        />,
      ),
    );
    expect(sections()).toBe(before);
  });

  it('rebuilds the grid rows when a card changes an album', () => {
    setGridMode(true);
    renderSerie();
    const before = sections();
    const firstRow = before[0].data[0];
    // The card excludes the first album then asks for a refresh
    CollectionManager.isAlbumExcluded.mockImplementation(
      album => album.ID_TOME === 101,
    );
    act(() => cellProps(firstRow, firstRow[0]).refreshCallback());
    expect(sections()).not.toBe(before);
    expect(
      sections()[0]
        .data.flat()
        .map(a => a.ID_TOME),
    ).not.toContain(101);
  });

  it('does not count nor lay out the hidden excluded albums in list mode', () => {
    CollectionManager.isAlbumExcluded.mockImplementation(
      album => album.ID_TOME === 102,
    );
    renderSerie();
    // The rows follow the displayed albums only (getItemLayout counts them)
    expect(sections()[0].data.map(a => a.ID_TOME)).not.toContain(102);
    expect(sections()[0].data).toHaveLength(albums.length - 1);
    const header = list().props.renderSectionHeader({section: sections()[0]});
    expect(header.props.count).toBe(albums.length - 1);
  });

  it('keeps the button of the filters when all are hidden', () => {
    CollectionManager.isAlbumExcluded.mockImplementation(() => true);
    renderSerie();
    expect(sections()).toHaveLength(1);
    expect(sections()[0].data).toHaveLength(0);
    const header = list().props.renderSectionHeader({section: sections()[0]});
    expect(header.props.right).not.toBeNull();
  });

  describe('filters', () => {
    // Albums 101 and 103 are owned: 101 is lent and not read, 103 is digital
    const owned = {
      101: [{ID_EDITION: 1, FLG_PRET: 'O', FLG_LU: 'N', FLG_NUM: 'N'}],
      103: [{ID_EDITION: 1, FLG_PRET: 'N', FLG_LU: 'O', FLG_NUM: 'O'}],
    };
    const sheet = () => tree.root.findByType('OptionSheet');
    const chooseFilter = key => act(() => sheet().props.onSelect(key));
    const shownTomes = () => sections()[0].data.map(album => album.ID_TOME);
    // Texts of the message shown under the list, when no album is shown
    const footerLines = () =>
      [list().props.ListFooterComponent?.props.children].flat().filter(Boolean);
    const footerTexts = () => footerLines().map(line => line.props.children);

    beforeEach(() => {
      CollectionManager.getAlbumEditionsInCollection.mockImplementation(
        id_tome => owned[id_tome] ?? [],
      );
      CollectionManager.isAlbumInWishlist.mockImplementation(
        album => album.ID_TOME === 104,
      );
    });

    it('shows all the albums by default', () => {
      renderSerie();
      expect(shownTomes()).toHaveLength(albums.length);
      expect(sheet().props.selectedKey).toBe('all');
      expect(footerTexts()).toEqual([]);
    });

    it.each([
      ['missing', [102, 104, 105, 106, 107]],
      ['owned', [101, 103]],
      ['wishlist', [104]],
      ['notRead', [101]],
      ['lent', [101]],
      ['digital', [103]],
    ])('keeps only the albums of the filter %s', (key, tomes) => {
      renderSerie();
      chooseFilter(key);
      expect(shownTomes()).toEqual(tomes);
      const header = list().props.renderSectionHeader({section: sections()[0]});
      expect(header.props.count).toBe(tomes.length);
    });

    it('opens the filters from the header of the first section', () => {
      renderSerie();
      const header = list().props.renderSectionHeader({section: sections()[0]});
      expect(sheet().props.isVisible).toBe(false);
      act(() => header.props.right.props.onPress());
      expect(sheet().props.isVisible).toBe(true);
      chooseFilter('lent');
      expect(sheet().props.isVisible).toBe(false);
      const filtered = list().props.renderSectionHeader({
        section: sections()[0],
      });
      expect(filtered.props.right.props.accessibilityLabel).toBe(
        'Filtrer les albums : Prêtés',
      );
    });

    it('tells when no album matches, with a way to see them all', () => {
      CollectionManager.getAlbumEditionsInCollection.mockImplementation(
        () => [],
      );
      renderSerie();
      chooseFilter('lent');
      expect(sections()[0].data).toHaveLength(0);
      expect(footerTexts()).toEqual([
        'Aucun album prêté dans cette série',
        'Voir tous les albums',
      ]);
      act(() => footerLines()[1].props.onPress());
      expect(shownTomes()).toHaveLength(albums.length);
    });

    it('hides the excluded albums whatever the filter', () => {
      CollectionManager.isAlbumExcluded.mockImplementation(
        album => album.ID_TOME === 102,
      );
      renderSerie();
      chooseFilter('missing');
      expect(shownTomes()).toEqual([104, 105, 106, 107]);
    });

    it('shows the excluded albums from the sheet of the filters', () => {
      CollectionManager.isAlbumExcluded.mockImplementation(
        album => album.ID_TOME === 102,
      );
      renderSerie();
      const toggle = tree.root.findByType('MenuRow');
      expect(toggle.props.title).toBe('Voir les albums ignorés');
      act(() => toggle.props.onPress());
      expect(shownTomes()).toContain(102);
    });
  });

  it('switches between list and grid without losing albums', () => {
    renderSerie();
    setGridMode(true);
    expect(sections()[0].data.flat()).toHaveLength(albums.length);
    setGridMode(false);
    expect(sections()[0].data).toHaveLength(albums.length);
  });
});

describe('AuteurScreen', () => {
  let albums;

  const renderAuthor = (
    result = {items: albums, totalItems: albums.length, error: ''},
  ) => {
    APIManager.fetchAlbum.mockImplementation(callback => callback(result));
    act(() => {
      tree = renderer.create(
        <AuteurScreen
          route={{params: {author: {ID_AUTEUR: 9, PSEUDO: 'Auteur'}}}}
          navigation={navigation}
        />,
      );
    });
  };

  // Chooses a sort mode, or the reversed order, in the sort menu
  const selectSort = mode => {
    const sheet = tree.root.findByType('OptionSheet');
    act(() => sheet.props.onSelect(mode));
  };
  const reverseSort = reversed =>
    act(() =>
      tree.root.findByType('ReverseOrderCard').props.onChange(reversed),
    );

  beforeEach(() => {
    albums = [...makeAlbums(5, 1), ...makeAlbums(3, 2)];
  });

  it.each([false, true])('gives its albums to their sheet (grid: %s)', grid => {
    setGridMode(grid);
    renderAuthor();
    const [card] = tree.root.findAll(
      node => typeof node.props.getSiblings === 'function',
    );
    expect(card.props.getSiblings()).toEqual(
      sections()
        .flatMap(s => s.data)
        .flat(),
    );
    setGridMode(false);
  });

  it.each([false, true])(
    'shows the last album reached from the sheets (grid: %s)',
    async grid => {
      setGridMode(grid);
      renderAuthor();
      await expectReturnToAlbum(events);
      setGridMode(false);
    },
  );

  it('loads the author again from the error message', () => {
    renderAuthor({items: [], totalItems: 0, error: ERROR});
    expect(shownTexts()).toContain(ERROR);
    APIManager.fetchAlbum.mockImplementation(callback =>
      callback({items: albums, totalItems: albums.length, error: ''}),
    );
    pressRetry();
    expect(APIManager.fetchAlbum).toHaveBeenCalledTimes(2);
    expect(shownTexts()).not.toContain(ERROR);
  });

  it('displays an album per row in list mode, reached without drawing the others', () => {
    renderAuthor();
    // Without virtualization, the list only scrolls to the rows already drawn
    expect(list().props.disableVirtualization).toBeFalsy();
    expect(list().props.getItemLayout).toEqual(expect.any(Function));
    expect(sections()[0].data).toHaveLength(albums.length);
  });

  it('displays albums by date as virtualized rows of cards in grid mode', () => {
    setGridMode(true);
    renderAuthor();
    expect(list().props.disableVirtualization).toBeFalsy();
    expectGridTuning(albumGridDetailCount(true));
    expect(sections()[0].data.flat()).toHaveLength(albums.length);
    expect(sections()[0].data[0]).toHaveLength(
      Math.min(columns(), albums.length),
    );
    expect(list().props.onViewableItemsChanged).toEqual(expect.any(Function));
    // Also called for the visible section headers
    expect(list().props.keyExtractor(sections()[0], null)).toBe('null');
  });

  // The offsets add up over the rows: the slightest error shifts the list
  it('tells the height of the rows, with a separator between them', () => {
    renderAuthor();
    const layout = index => list().props.getItemLayout(sections(), index);
    expect(layout(1)).toMatchObject({length: 100, offset: SectionHeaderHeight});
    expect(layout(3).offset).toBe(SectionHeaderHeight + 2 * 101);
  });

  it('does not merge two series with the same name', () => {
    albums = [
      ...makeAlbums(2, 1).map(a => ({...a, NOM_SERIE: 'Spirou'})),
      ...makeAlbums(3, 2).map(a => ({...a, NOM_SERIE: 'Spirou'})),
    ];
    renderAuthor();
    selectSort('serie');
    expect(
      sections().map(section => section.data.map(a => a.ID_SERIE)),
    ).toEqual([
      [1, 1],
      [2, 2, 2],
    ]);
  });

  it('opens the serie from a grid section header', () => {
    setGridMode(true);
    renderAuthor();
    selectSort('serie');
    expect(sections()).toHaveLength(2);
    expect(
      sections()[1]
        .data.flat()
        .map(a => a.ID_SERIE),
    ).toEqual([2, 2, 2]);
    const header = list().props.renderSectionHeader({section: sections()[1]});
    act(() => header.props.onPress());
    expect(APIManager.fetchSerie).toHaveBeenCalledWith(2, expect.any(Function));
  });

  it('refreshes the loaded albums from a grid card (no stale callback)', () => {
    setGridMode(true);
    renderAuthor();
    selectSort('serie');
    CollectionManager.refreshAlbumSeries.mockClear();
    const row = sections()[0].data[0];
    act(() => cellProps(row, row[0]).refreshCallback());
    // The refresh must use the albums loaded after the first render
    const refreshed = CollectionManager.refreshAlbumSeries.mock.calls[0][0];
    expect(refreshed.flatMap(section => section.data)).toHaveLength(
      albums.length,
    );
  });

  it('refreshes the loaded albums when the screen gets the focus again', () => {
    const {addListener, focus: onFocus} = makeFocusEvents();
    const focusNavigation = {...navigation, addListener};
    APIManager.fetchAlbum.mockImplementation(callback =>
      callback({items: albums, totalItems: albums.length, error: ''}),
    );
    act(() => {
      tree = renderer.create(
        <AuteurScreen
          route={{params: {author: {ID_AUTEUR: 9, PSEUDO: 'Auteur'}}}}
          navigation={focusNavigation}
        />,
      );
    });
    CollectionManager.refreshAlbumSeries.mockClear();

    act(() => onFocus());

    // The listener was created at the first render, before the albums were loaded
    const refreshed = CollectionManager.refreshAlbumSeries.mock.calls[0][0];
    expect(refreshed.flatMap(section => section.data)).toHaveLength(
      albums.length,
    );
  });

  it('does not rebuild the grid rows on unrelated updates', () => {
    setGridMode(true);
    renderAuthor();
    const before = sections();
    // Opening the presentation panel (sort button of the first section header) re-renders the screen
    const header = list().props.renderSectionHeader({section: sections()[0]});
    act(() => header.props.right.props.onPress());
    expect(sections()).toBe(before);
  });

  describe('sort', () => {
    // Two series of the author, one whose name starts with a lowercase accent
    const serieAlbums = () => [
      ...makeAlbums(2, 1).map(a => ({...a, NOM_SERIE: 'Spirou'})),
      ...makeAlbums(2, 2).map(a => ({...a, NOM_SERIE: 'astérix'})),
    ];
    const ids = section => section.data.map(album => album.ID_TOME);

    beforeEach(() => {
      albums = serieAlbums();
      // Titles and publication dates in another order than the series
      albums[0].TITRE_TOME = 'album C';
      albums[1].TITRE_TOME = 'Album D';
      albums[2].TITRE_TOME = 'Album B';
      albums[3].TITRE_TOME = 'Album A';
      albums[0].DTE_PARUTION = '2021-01-01';
      albums[1].DTE_PARUTION = '2023-01-01';
      albums[2].DTE_PARUTION = '2020-01-01';
      albums[3].DTE_PARUTION = '2022-01-01';
    });

    it('lists the sort modes in the common order', () => {
      renderAuthor();
      const sheet = tree.root.findByType('OptionSheet');
      expect(sheet.props.options.map(o => o.key)).toEqual([
        'titre',
        'serie',
        'parution',
      ]);
      expect(sheet.props.title).toBe('Tri des albums');
    });

    it('sorts by publication date by default, in both directions', () => {
      renderAuthor();
      expect(sections()).toHaveLength(1);
      expect(sections()[0].title).toBe("Les plus récents d'abord");
      expect(ids(sections()[0])).toEqual([102, 202, 101, 201]);
      reverseSort(true);
      expect(sections()[0].title).toBe("Les plus anciens d'abord");
      expect(sections()[0].icon).toBe('sort-clock-descending');
      expect(ids(sections()[0])).toEqual([201, 101, 202, 102]);
    });

    it('sorts by title in both directions', () => {
      renderAuthor();
      selectSort('titre');
      expect(sections()[0].title).toBe('Titres de A à Z');
      expect(ids(sections()[0])).toEqual([202, 201, 101, 102]);
      reverseSort(true);
      expect(ids(sections()[0])).toEqual([102, 101, 201, 202]);
    });

    it('groups the albums by series, regardless of case and accents', () => {
      renderAuthor();
      selectSort('serie');
      expect(sections().map(section => section.title)).toEqual([
        'astérix',
        'Spirou',
      ]);
      // Only the series are reversed: the volumes stay in ascending order
      reverseSort(true);
      expect(sections().map(section => section.title)).toEqual([
        'Spirou',
        'astérix',
      ]);
      expect(ids(sections()[0])).toEqual([101, 102]);
    });

    describe('index wheel', () => {
      const wheel = () => tree.root.findAllByType(AlphabetIndexWheel)[0];
      const scrollTo = jest.fn();
      let responder;
      // Offset where the list goes for a letter
      const select = letter => {
        scrollTo.mockClear();
        act(() => wheel().props.onSelect(letter));
        return scrollTo.mock.calls[0][0].y;
      };
      // Layout of a row, at 'row' rows of the header of the section
      const layoutOf = (section, row) => {
        const before = sections()
          .slice(0, section)
          .reduce((sum, {data}) => sum + data.length + 2, 0);
        return list().props.getItemLayout(sections(), before + row);
      };

      beforeEach(() => {
        responder = jest
          .spyOn(SectionList.prototype, 'getScrollResponder')
          .mockReturnValue({scrollTo});
        albums = [
          ...makeAlbums(12, 1).map(a => ({...a, NOM_SERIE: 'Spirou'})),
          ...makeAlbums(7, 2).map(a => ({...a, NOM_SERIE: 'Les Astérix'})),
          ...makeAlbums(5, 3).map(a => ({...a, NOM_SERIE: 'Sambre'})),
        ];
        albums.forEach((album, i) => {
          album.TITRE_TOME = (i < 10 ? 'A' : 'B') + i;
          album.DTE_PARUTION = `${2020 - Math.floor(i / 5)}-01-01`;
        });
      });
      afterEach(() => {
        responder.mockRestore();
        setGridMode(false);
      });

      it.each([false, true])(
        'goes to the first serie of a letter, under its header (grid: %s)',
        grid => {
          setGridMode(grid);
          renderAuthor();
          selectSort('serie');
          expect(wheel().props.letters).toEqual(['A', 'S']);
          expect(select('A')).toBe(0);
          const offset = select('S');
          expect(offset).toBeCloseTo(layoutOf(1, 0).offset);
          expect(wheel().props.letterAt(offset)).toBe('S');
          expect(wheel().props.letterAt(offset - 40)).toBe('A');
          expect(wheel().props.letterAt(layoutOf(2, 1).offset)).toBe('S');
          reverseSort(true);
          expect(wheel().props.letters).toEqual(['S', 'A']);
          expect(select('A')).toBeCloseTo(layoutOf(2, 0).offset);
        },
      );

      it('goes to the first album of a letter, under the sticky header', () => {
        renderAuthor();
        selectSort('titre');
        expect(wheel().props.letters).toEqual(['A', 'B']);
        const offset = select('B');
        expect(offset).toBe(layoutOf(0, 11).offset - SectionHeaderHeight);
        expect(wheel().props.letterAt(offset)).toBe('B');
        expect(wheel().props.letterAt(offset - 10)).toBe('A');
      });

      it('goes to the row of the first album of a letter in the grid', () => {
        setGridMode(true);
        renderAuthor();
        selectSort('titre');
        const row = Math.floor(10 / columns());
        const offset = select('B');
        expect(offset).toBeCloseTo(
          layoutOf(0, row + 1).offset - SectionHeaderHeight,
        );
        // The letter is the one of the first album of the row
        expect(wheel().props.letterAt(offset)).toBe(
          10 % columns() === 0 ? 'B' : 'A',
        );
        expect(
          wheel().props.letterAt(
            layoutOf(0, row + 2).offset - SectionHeaderHeight,
          ),
        ).toBe('B');
      });

      it('shows the years by publication date', () => {
        renderAuthor();
        expect(wheel().props.letters).toEqual([
          '2020',
          '2019',
          '2018',
          '2017',
          '2016',
        ]);
      });

      it('is not shown for a few albums', () => {
        albums = albums.slice(0, 19);
        renderAuthor();
        expect(wheel()).toBeUndefined();
      });
    });

    it('makes a new list when the albums are grouped, or not, by series', () => {
      renderAuthor();
      const byDate = list().instance;
      selectSort('titre');
      expect(list().instance).toBe(byDate);
      selectSort('serie');
      const bySeries = list().instance;
      expect(bySeries).not.toBe(byDate);
      selectSort('titre');
      expect(list().instance).not.toBe(bySeries);
    });

    it('opens the sort menu from the section header', () => {
      renderAuthor();
      const header = list().props.renderSectionHeader({section: sections()[0]});
      act(() => header.props.onPress());
      expect(tree.root.findByType('OptionSheet').props.isVisible).toBe(true);
      expect(header.props.icon).toBe('sort-clock-ascending');
    });
  });
});

describe('Changement de série depuis sa fiche', () => {
  const series = [1, 2, 3].map(id => ({
    ID_SERIE: id,
    NOM_SERIE: 'Série ' + id,
    NB_TOME: 4,
    NB_ALBUM: 4,
  }));
  let getSiblings;
  let params;
  let browsing;

  // Keeps the params of the screen, as the navigation does
  function Screen({initial}) {
    const [current, setCurrent] = useState(initial);
    params = current;
    browsing.setParams = changes =>
      setCurrent(previous => ({...previous, ...changes}));
    return <SerieScreen route={{params: current}} navigation={browsing} />;
  }
  const open = (item, siblings = series) => {
    getSiblings = () => siblings;
    openSerie(browsing, item, getSiblings);
    act(() => {
      tree = renderer.create(
        <Screen initial={browsing.push.mock.calls[0][1]} />,
      );
    });
  };
  const wait = time => {
    for (let left = time; left > 0; left -= 20) {
      act(() => jest.advanceTimersByTime(20));
    }
  };
  const page = () => tree.root.findAllByProps({testID: 'pager-page'})[0];
  const press = label =>
    act(() =>
      page()
        .find(
          node => node.props.accessibilityLabel === label && node.props.onPress,
        )
        .props.onPress(),
    );
  const fetchedSeries = () =>
    APIManager.fetchSerieAlbums.mock.calls.map(([id]) => id);

  beforeEach(() => {
    jest.useFakeTimers({doNotFake: ['queueMicrotask']});
    browsing = {...navigation, push: jest.fn()};
    APIManager.fetchSerieAlbums.mockImplementation(() => {});
  });
  afterEach(() => {
    act(() => tree.unmount());
    tree = null;
    jest.useRealTimers();
  });

  it('shows the next serie with a swipe to the left', () => {
    open(series[0]);
    act(() =>
      fireGestureHandler(getByGestureTestId('pager-pan'), [
        {state: State.BEGAN, translationX: 0},
        {state: State.ACTIVE, translationX: 0},
        {translationX: -400},
        {state: State.END, translationX: -400, velocityX: 0},
      ]),
    );
    wait(1000);
    // Also changes the title of the screen
    expect(params.item).toEqual(series[1]);
    expect(fetchedSeries()).toEqual([1, 2]);
    expect(takeLastItem(getSiblings)).toEqual({item: series[1], type: 'serie'});
  });

  it('asks nothing for the series beside, nor the ones only passed by', () => {
    open(series[0]);
    wait(1000);
    expect(fetchedSeries()).toEqual([1]);
    press('Série suivante');
    wait(100);
    press('Série suivante');
    wait(1000);
    expect(params.item).toEqual(series[2]);
    expect(fetchedSeries()).toEqual([1, 3]);
  });

  it('keeps a serie already loaded when the user goes back to it', () => {
    open(series[0]);
    wait(1000);
    press('Série suivante');
    wait(1000);
    press('Série précédente');
    wait(1000);
    expect(fetchedSeries()).toEqual([1, 2]);
    expect(takeLastItem(getSiblings)).toBeNull();
  });

  it('asks the details missing in the list', () => {
    const [first] = series;
    const partial = {ID_SERIE: 2, NOM_SERIE: 'Série 2'};
    APIManager.fetchSerie.mockImplementation((id, callback) =>
      callback({items: [{...partial, NB_TOME: 7, NB_ALBUM: 9}], error: ''}),
    );
    open(first, [first, partial]);
    press('Série suivante');
    wait(1000);
    expect(APIManager.fetchSerie).toHaveBeenCalledTimes(1);
    const texts = page()
      .findAllByType(Text)
      .map(text => [].concat(text.props.children).join(''));
    expect(texts.some(text => text.endsWith(' / 9'))).toBe(true);
  });

  it('goes through the list from a serie fetched to be opened', () => {
    const partial = {ID_SERIE: 2, NOM_SERIE: 'Série 2'};
    APIManager.fetchSerie.mockImplementation((id, callback) =>
      callback({items: [series[1]], error: ''}),
    );
    openSerie(browsing, partial, () => [series[0], partial]);
    expect(browsing.push).toHaveBeenCalledWith('Serie', {
      item: series[1],
      listId: expect.any(Number),
      listIndex: 1,
    });
    open(series[0]);
  });
});
