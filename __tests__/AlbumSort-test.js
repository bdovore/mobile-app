/* Tests of the sort modes of the album lists (AlbumSort).
 */

jest.mock('react-native-toast-message', () => ({show: jest.fn()}));

const {AlbumSortModes, sortAlbums} = require('../api/AlbumSort');

const album = (id, fields = {}) => ({
  ID_TOME: id,
  NOM_SERIE: 'Série ' + id,
  TITRE_TOME: 'Album ' + id,
  ...fields,
});
const ids = items => items.map(item => item.ID_TOME);

// One list for every sort mode. Album 4 has no value for any criterion: it
// stays at the end in both directions (except for the server order).
const allAlbums = [
  album(1, {
    TITRE_TOME: 'Zorglub',
    NOM_SERIE: 'Spirou',
    NUM_TOME: '3',
    USER_NOTE: 7,
    MOYENNE_NOTE_TOME: '4.9',
    DATE_AJOUT: '2024-01-01 10:00:00',
    DATE_ACHAT: '2023-05-01 10:00:00',
    DTE_PARUTION: '2010-01-01',
  }),
  album(2, {
    TITRE_TOME: 'astérix chez les Belges',
    NOM_SERIE: 'Astérix',
    NUM_TOME: '24',
    USER_NOTE: 9,
    MOYENNE_NOTE_TOME: '4.8',
    DATE_AJOUT: '2025-06-01 10:00:00',
    DATE_ACHAT: '2020-01-01 10:00:00',
    DATE_PARUTION_EDITION: '2015-03-01',
  }),
  album(3, {
    TITRE_TOME: 'Le Bouclier arverne',
    NOM_SERIE: 'Astérix',
    NUM_TOME: '11',
    USER_NOTE: 4,
    MOYENNE_NOTE_TOME: '2.1',
    DATE_AJOUT: '2022-02-01 10:00:00',
    DATE_ACHAT: '2024-08-01 10:00:00',
    DTE_PARUTION: '1968-01-01',
  }),
  album(4, {TITRE_TOME: '', NOM_SERIE: 'Blake', NUM_TOME: null}),
];

// Expected order of each mode: natural one, then reversed one
const expectedOrders = {
  titre: [
    [2, 3, 1, 4],
    [1, 3, 2, 4],
  ],
  // The volumes stay in ascending order: only the series are reversed
  serie: [
    [3, 2, 4, 1],
    [1, 4, 3, 2],
  ],
  note: [
    [2, 1, 3, 4],
    [3, 1, 2, 4],
  ],
  moyenne: [
    [1, 2, 3, 4],
    [3, 2, 1, 4],
  ],
  ajout: [
    [2, 1, 3, 4],
    [3, 1, 2, 4],
  ],
  achat: [
    [3, 1, 2, 4],
    [2, 1, 3, 4],
  ],
  // Album 2 has only the date of its edition
  parution: [
    [2, 1, 3, 4],
    [3, 1, 2, 4],
  ],
  // Server order
  popularite: [
    [1, 2, 3, 4],
    [4, 3, 2, 1],
  ],
};

it('has an expected order for each sort mode', () => {
  expect(Object.keys(expectedOrders).sort()).toEqual(
    Object.keys(AlbumSortModes).sort(),
  );
});

describe.each(Object.keys(expectedOrders))('sort mode %s', mode => {
  const [natural, reversed] = expectedOrders[mode];

  it('sorts in the natural order', () => {
    expect(ids(sortAlbums(allAlbums, mode))).toEqual(natural);
  });

  it('sorts in the reversed order', () => {
    expect(ids(sortAlbums(allAlbums, mode, true))).toEqual(reversed);
  });

  it('does not modify the given list', () => {
    sortAlbums(allAlbums, mode, true);
    expect(ids(allAlbums)).toEqual([1, 2, 3, 4]);
  });

  it('accepts an empty list', () => {
    expect(sortAlbums([], mode)).toEqual([]);
  });

  it('describes the mode and its two orders', () => {
    const {label, icon, orders} = AlbumSortModes[mode];
    expect(label).toMatch(/^Tri par /);
    expect(icon).toEqual(expect.any(String));
    expect(orders).toHaveLength(2);
    orders.forEach(order => {
      expect(order.label).toEqual(expect.any(String));
      expect(order.icon).toEqual(expect.any(String));
    });
    // Down arrow for the natural order, up arrow for the reversed one
    expect(orders[0].icon).toMatch(/-ascending$/);
    expect(orders[1].icon).toMatch(/-descending$/);
  });
});

it('sorts by publication date, of the edition first (e.g. a new edition)', () => {
  const albums = [
    album(1, {DTE_PARUTION: '2026-01-01'}),
    album(2, {DATE_PARUTION_EDITION: '2026-05-01'}),
    album(3, {}),
    album(4, {DTE_PARUTION: '2026-03-01', DATE_PARUTION_EDITION: '2020-01-01'}),
  ];
  // Album 4: its edition of 2020, not the album of 2026
  expect(ids(sortAlbums(albums, 'parution'))).toEqual([2, 1, 4, 3]);
  expect(ids(sortAlbums(albums, 'parution', true))).toEqual([4, 1, 2, 3]);
});

it('sorts by average rating given as strings', () => {
  const albums = [
    album(1, {MOYENNE_NOTE_TOME: '3.8'}),
    album(2, {MOYENNE_NOTE_TOME: '0.0'}),
    album(3, {MOYENNE_NOTE_TOME: '10.0'}),
    album(4, {MOYENNE_NOTE_TOME: '4.25'}),
  ];
  expect(ids(sortAlbums(albums, 'moyenne'))).toEqual([3, 4, 1, 2]);
  // Albums without rating stay at the end
  expect(ids(sortAlbums(albums, 'moyenne', true))).toEqual([1, 4, 3, 2]);
});

it('keeps or reverses the server order for the popularity', () => {
  const albums = [album(2), album(1), album(3)];
  expect(ids(sortAlbums(albums, 'popularite'))).toEqual([2, 1, 3]);
  expect(ids(sortAlbums(albums, 'popularite', true))).toEqual([3, 1, 2]);
  // The given list is not modified
  expect(ids(albums)).toEqual([2, 1, 3]);
});

it('gives a label, an icon and two orders for each mode', () => {
  Object.values(AlbumSortModes).forEach(mode => {
    expect(mode.label).toEqual(expect.any(String));
    expect(mode.icon).toEqual(expect.any(String));
    expect(mode.orders).toHaveLength(2);
  });
});

it('leaves the albums unchanged with an unknown mode', () => {
  const albums = [album(1)];
  expect(sortAlbums(albums, 'inconnu')).toBe(albums);
  expect(sortAlbums(null, 'serie')).toBeNull();
});

it('displays no order card for an unknown sort mode', () => {
  const {ReverseOrderCard} = require('../components/MenuSheet');
  expect(
    ReverseOrderCard({orders: undefined, reversed: false, onChange: jest.fn()}),
  ).toBeNull();
  const {AlbumSortSheet} = require('../components/AlbumSortSheet');
  const sheet = AlbumSortSheet({
    modes: ['serie'],
    sort: {sortMode: 'inconnu', reversed: false},
  });
  expect(sheet.props.children).toBeNull();
});
