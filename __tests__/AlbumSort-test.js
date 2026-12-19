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

it('sorts by publication date, from the album or edition date', () => {
  const albums = [
    album(1, {DTE_PARUTION: '2026-01-01'}),
    album(2, {DATE_PARUTION_EDITION: '2026-05-01'}),
    album(3, {}),
    album(4, {DTE_PARUTION: '2026-03-01', DATE_PARUTION_EDITION: '2020-01-01'}),
  ];
  expect(ids(sortAlbums(albums, 'parution'))).toEqual([2, 4, 1, 3]);
  expect(ids(sortAlbums(albums, 'parution', true))).toEqual([1, 4, 2, 3]);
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
