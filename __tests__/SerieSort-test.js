/* Tests of the sort modes of the series lists (SerieSortModes): each mode
 * sorts the series in both directions, the series without value at the end.
 */

jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('../components/MenuSheet', () => ({
  OptionSheet: 'OptionSheet',
  ReverseOrderCard: 'ReverseOrderCard',
}));

const Helpers = require('../api/Helpers');
const {
  SerieSortModes,
  SerieSortSheet,
} = require('../components/SerieSortSheet');

// Aldebaran has no album in the collection and no number of missing albums:
// it has no value for any criterion but the title
const series = [
  {ID_SERIE: 1, NOM_SERIE: 'Lucky Luke', nb_album: '3'},
  {ID_SERIE: 2, NOM_SERIE: 'astérix', nb_album: '10'},
  {ID_SERIE: 3, NOM_SERIE: 'Blake et Mortimer', nb_album: '1'},
  {ID_SERIE: 4, NOM_SERIE: 'Aldebaran'},
];
const albums = [
  {
    ID_SERIE: 1,
    scpseudo: 'Morris',
    depseudo: 'Morris',
    NOM_EDITEUR: 'Lombard',
    DATE_AJOUT: '2024-01-01 10:00:00',
  },
  {
    ID_SERIE: 2,
    scpseudo: 'Goscinny',
    depseudo: 'Albert Uderzo',
    NOM_EDITEUR: 'Hachette',
    DATE_AJOUT: '2023-01-01 10:00:00',
  },
  {
    ID_SERIE: 3,
    scpseudo: 'Van Hamme',
    depseudo: 'Jacobs',
    NOM_EDITEUR: 'Blake et Mortimer',
    DATE_AJOUT: '2025-01-01 10:00:00',
  },
];

const sortedIds = (mode, reversed) =>
  Helpers.sliceSortSeries(
    series,
    mode,
    Helpers.getSerieSortValues(albums, mode, series),
    reversed,
  ).map(serie => serie.ID_SERIE);

// Expected order of each mode: natural one, then reversed one
const expectedOrders = {
  0: [
    [4, 2, 3, 1],
    [1, 3, 2, 4],
  ], // Title
  1: [
    [2, 1, 3, 4],
    [3, 1, 2, 4],
  ], // Scenarist
  2: [
    [2, 3, 1, 4],
    [1, 3, 2, 4],
  ], // Artist
  3: [
    [3, 2, 1, 4],
    [1, 2, 3, 4],
  ], // Publisher
  4: [
    [3, 1, 2, 4],
    [2, 1, 3, 4],
  ], // Last addition, most recent first
  5: [
    [2, 1, 3, 4],
    [3, 1, 2, 4],
  ], // Number of missing albums, most first
};

// Displayed value of each mode for Lucky Luke ('' if not displayed)
const expectedLabels = {
  0: '',
  1: 'Morris',
  2: 'Morris',
  3: 'Lombard',
  4: '01/01/2024',
  5: '', // Already displayed on the series to complete
};

it('has an expected order for each sort mode', () => {
  expect(Object.keys(expectedOrders)).toEqual(Object.keys(SerieSortModes));
  expect(Object.keys(expectedLabels)).toEqual(Object.keys(SerieSortModes));
});

describe.each(Object.keys(expectedOrders))('sort mode %s', mode => {
  const [natural, reversed] = expectedOrders[mode];

  it('sorts in the natural order', () => {
    expect(sortedIds(mode, false)).toEqual(natural);
  });

  it('sorts in the reversed order', () => {
    expect(sortedIds(mode, true)).toEqual(reversed);
  });

  it('breaks ties by title, in both directions', () => {
    // Two series with the same value: alphabetical order of the titles
    const twins = [
      {ID_SERIE: 1, NOM_SERIE: 'Zorro', nb_album: '2'},
      {ID_SERIE: 2, NOM_SERIE: 'Alix', nb_album: '2'},
    ];
    const sameAlbums = twins.map(serie => ({
      ID_SERIE: serie.ID_SERIE,
      scpseudo: 'Martin',
      depseudo: 'Martin',
      NOM_EDITEUR: 'Casterman',
      DATE_AJOUT: '2024-01-01 10:00:00',
    }));
    const values = Helpers.getSerieSortValues(sameAlbums, mode, twins);
    const ids = rev =>
      Helpers.sliceSortSeries(twins, mode, values, rev).map(s => s.ID_SERIE);
    expect(ids(false)).toEqual([2, 1]);
    // The title is the criterion itself for the mode 0
    expect(ids(true)).toEqual(mode === '0' ? [1, 2] : [2, 1]);
  });

  it('does not modify the given list', () => {
    sortedIds(mode, true);
    expect(series.map(serie => serie.ID_SERIE)).toEqual([1, 2, 3, 4]);
  });

  it('gives the displayed value of the criterion', () => {
    const values = Helpers.getSerieSortValues(albums, mode, series);
    expect(Helpers.getSerieSortLabel(values, series[0], mode)).toBe(
      expectedLabels[mode],
    );
    // No value: nothing displayed
    expect(Helpers.getSerieSortLabel(values, series[3], mode)).toBe('');
  });

  it('describes the mode and its two orders', () => {
    const {label, icon, orders} = SerieSortModes[mode];
    expect(label).toMatch(/^Tri par /);
    expect(icon).toEqual(expect.any(String));
    expect(orders).toHaveLength(2);
    // Down arrow for the natural order, up arrow for the reversed one
    expect(orders[0].icon).toMatch(/-ascending$/);
    expect(orders[1].icon).toMatch(/-descending$/);
  });

  it('shows the order of the mode in the sort menu', () => {
    const sheet = SerieSortSheet({
      modes: [Number(mode)],
      sort: {
        sortMode: Number(mode),
        setSortMode: jest.fn(),
        reversed: true,
        setReversed: jest.fn(),
        showSortSheet: true,
        setShowSortSheet: jest.fn(),
      },
    });
    expect(sheet.props.options).toEqual([
      expect.objectContaining({key: mode, label: SerieSortModes[mode].label}),
    ]);
    expect(sheet.props.children.props.orders).toBe(SerieSortModes[mode].orders);
  });
});

it('sorts the series by title with the same icon and orders as the albums', () => {
  const {AlbumSortModes} = require('../api/AlbumSort');
  expect(SerieSortModes[0].icon).toBe(AlbumSortModes.titre.icon);
  expect(SerieSortModes[0].orders).toBe(AlbumSortModes.titre.orders);
});
