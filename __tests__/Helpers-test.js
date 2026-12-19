/* Tests of the list helpers (Helpers).
 */

jest.mock('react-native-toast-message', () => ({show: jest.fn()}));

const Toast = require('react-native-toast-message');
const Helpers = require('../api/Helpers');

describe('opening a fetched item', () => {
  const navigation = {push: jest.fn()};
  beforeEach(() => jest.clearAllMocks());

  it('opens the screen of the item fetched', () => {
    expect(
      Helpers.openFetchedItem(navigation, 'Serie', {
        error: '',
        items: [{ID_SERIE: 1}],
      }),
    ).toBe(true);
    expect(navigation.push).toHaveBeenCalledWith('Serie', {
      item: {ID_SERIE: 1},
    });
  });

  it('tells that the item is unavailable instead of opening an empty screen', () => {
    expect(
      Helpers.openFetchedItem(navigation, 'Serie', {error: '', items: []}),
    ).toBe(false);
    expect(
      Helpers.openFetchedItem(
        navigation,
        'Auteur',
        {error: 'Erreur', items: []},
        'author',
      ),
    ).toBe(false);
    expect(navigation.push).not.toHaveBeenCalled();
    expect(Toast.show).toHaveBeenCalledTimes(2);
  });

  it('formats an author without name', () => {
    expect(Helpers.reverseAuteurName(undefined)).toBe('');
    expect(Helpers.reverseAuteurName('Hergé')).toBe('Hergé');
    expect(Helpers.reverseAuteurName('Remi, Georges')).toBe('Georges Remi');
  });
});

// Stand-in for a Realm object: reading a field of a deleted object throws
const realmObject = fields => {
  let deleted = false;
  const obj = {
    isValid: () => !deleted,
    delete: () => {
      deleted = true;
    },
  };
  Object.keys(fields).forEach(key =>
    Object.defineProperty(obj, key, {
      enumerable: true,
      get: () => {
        if (deleted) {
          throw new Error(
            'Accessing object which has been invalidated or deleted',
          );
        }
        return fields[key];
      },
    }),
  );
  return obj;
};

describe('search filters', () => {
  it('skips the albums deleted from the database meanwhile', () => {
    const kept = realmObject({
      TITRE_TOME: 'Le Lotus bleu',
      NOM_SERIE: 'Tintin',
    });
    const removed = realmObject({
      TITRE_TOME: 'Tintin au Tibet',
      NOM_SERIE: 'Tintin',
    });
    removed.delete();

    expect(
      Helpers.filterAlbumsWithSearchKeywords([kept, removed], 'tintin'),
    ).toEqual([kept]);
  });

  it('skips the series deleted from the database meanwhile', () => {
    const kept = realmObject({NOM_SERIE: 'Tintin'});
    const removed = realmObject({NOM_SERIE: 'Tintin (fac-similé)'});
    removed.delete();

    expect(
      Helpers.filterSeriesWithSearchKeywords([kept, removed], 'tintin'),
    ).toEqual([kept]);
  });

  it('accepts a list that is not loaded yet', () => {
    expect(Helpers.filterAlbumsWithSearchKeywords(null, 'tintin')).toBeNull();
    expect(Helpers.filterSeriesWithSearchKeywords(null, 'tintin')).toBeNull();
  });
});

describe('series sort', () => {
  const series = [
    {ID_SERIE: 1, NOM_SERIE: 'Lucky Luke'},
    {ID_SERIE: 2, NOM_SERIE: 'astérix'},
    {ID_SERIE: 3, NOM_SERIE: 'Blake et Mortimer'},
    {ID_SERIE: 4, NOM_SERIE: 'Aldebaran'},
  ];
  const albums = [
    // Lucky Luke: Goscinny is the most frequent scenarist
    {
      ID_SERIE: 1,
      scpseudo: 'Goscinny, René',
      depseudo: 'Morris',
      NOM_EDITEUR: 'Dupuis',
      DATE_AJOUT: '2020-01-01 10:00:00',
    },
    {
      ID_SERIE: 1,
      scpseudo: 'Goscinny, René',
      depseudo: 'Morris',
      NOM_EDITEUR: 'Dargaud',
      DATE_AJOUT: '2024-06-01 10:00:00',
    },
    {
      ID_SERIE: 1,
      scpseudo: 'Morris',
      depseudo: 'Morris',
      NOM_EDITEUR: 'Dargaud',
      DATE_AJOUT: '2021-01-01 10:00:00',
    },
    // Astérix: the placeholder is skipped
    {
      ID_SERIE: 2,
      scpseudo: '<Indéterminé>',
      depseudo: 'Uderzo, Albert',
      NOM_EDITEUR: 'Hachette',
      DATE_AJOUT: '2023-01-01 10:00:00',
    },
    {
      ID_SERIE: 2,
      scpseudo: 'Goscinny, René',
      depseudo: '<n&b>',
      NOM_EDITEUR: 'Dargaud',
      DATE_AJOUT: '2019-01-01 10:00:00',
    },
    // Blake et Mortimer: the scenarist is unknown
    {
      ID_SERIE: 3,
      scpseudo: '<n&b>',
      depseudo: 'Jacobs, Edgar P.',
      NOM_EDITEUR: 'Blake et Mortimer',
      DATE_AJOUT: '2025-01-01 10:00:00',
    },
    // Aldebaran: no album in the collection
  ];
  const titles = (mode, items = albums, reversed = false) =>
    Helpers.sliceSortSeries(
      series,
      mode,
      Helpers.getSerieSortValues(items, mode),
      reversed,
    ).map(s => s.NOM_SERIE);

  it('sorts by title regardless of case and accents', () => {
    expect(titles(0)).toEqual([
      'Aldebaran',
      'astérix',
      'Blake et Mortimer',
      'Lucky Luke',
    ]);
    // The given list is not modified
    expect(series[0].NOM_SERIE).toBe('Lucky Luke');
  });

  it('sorts numbers in natural order', () => {
    const tomes = [
      {ID_SERIE: 1, NOM_SERIE: 'XIII 10'},
      {ID_SERIE: 2, NOM_SERIE: 'XIII 2'},
    ];
    expect(Helpers.sliceSortSeries(tomes).map(s => s.ID_SERIE)).toEqual([2, 1]);
  });

  it('sorts by most frequent scenarist, series without one at the end', () => {
    // Goscinny for both Astérix and Lucky Luke: sorted by title
    expect(titles(1)).toEqual([
      'astérix',
      'Lucky Luke',
      'Aldebaran',
      'Blake et Mortimer',
    ]);
  });

  it('sorts by artist and by publisher', () => {
    expect(titles(2)).toEqual([
      'Blake et Mortimer',
      'Lucky Luke',
      'astérix',
      'Aldebaran',
    ]);
    // Lucky Luke: Dargaud (2) before Dupuis (1); Astérix: Dargaud and
    // Hachette (1 each), Dargaud first alphabetically
    expect(titles(3)).toEqual([
      'Blake et Mortimer',
      'astérix',
      'Lucky Luke',
      'Aldebaran',
    ]);
  });

  it('sorts in reversed order, series without value still at the end', () => {
    expect(titles(0, albums, true)).toEqual([
      'Lucky Luke',
      'Blake et Mortimer',
      'astérix',
      'Aldebaran',
    ]);
    // Same scenarist: still sorted by title
    expect(titles(1, albums, true)).toEqual([
      'astérix',
      'Lucky Luke',
      'Aldebaran',
      'Blake et Mortimer',
    ]);
    expect(titles(2, albums, true)).toEqual([
      'astérix',
      'Lucky Luke',
      'Blake et Mortimer',
      'Aldebaran',
    ]);
    // Oldest addition first
    expect(titles(4, albums, true)).toEqual([
      'astérix',
      'Lucky Luke',
      'Blake et Mortimer',
      'Aldebaran',
    ]);
  });

  it('breaks frequency ties alphabetically', () => {
    const values = Helpers.getSeriesAlbumValues(
      [
        {ID_SERIE: 1, NOM_EDITEUR: 'Dupuis'},
        {ID_SERIE: 1, NOM_EDITEUR: 'Casterman'},
      ],
      'NOM_EDITEUR',
    );
    expect(values.get(1)).toBe('Casterman');
  });

  it('sorts by last addition, most recent first', () => {
    expect(titles(4)).toEqual([
      'Blake et Mortimer',
      'Lucky Luke',
      'astérix',
      'Aldebaran',
    ]);
  });

  it('skips the series and albums deleted from the database meanwhile', () => {
    const kept = realmObject({ID_SERIE: 1, NOM_SERIE: 'Tintin'});
    const removed = realmObject({ID_SERIE: 2, NOM_SERIE: 'Spirou'});
    removed.delete();
    const album = realmObject({ID_SERIE: 1, scpseudo: 'Hergé'});
    album.delete();
    const values = Helpers.getSerieSortValues([album], 1);
    expect(values.size).toBe(0);
    expect(Helpers.sliceSortSeries([kept, removed], 1, values)).toEqual([kept]);
  });

  it('accepts a list that is not loaded yet', () => {
    expect(Helpers.getSerieSortValues(null, 1).size).toBe(0);
    expect(Helpers.sliceSortSeries(null, 1, null)).toEqual([]);
  });

  it('gives the displayed value of the sort criterion', () => {
    const label = mode =>
      Helpers.getSerieSortLabel(
        Helpers.getSerieSortValues(albums, mode),
        series[0],
        mode,
      );
    expect(label(0)).toBe('');
    expect(label(1)).toBe('Goscinny, René');
    expect(label(3)).toBe('Dargaud');
    expect(label(4)).toBe('01/06/2024');
    // No value for this serie
    expect(
      Helpers.getSerieSortLabel(
        Helpers.getSerieSortValues(albums, 1),
        series[3],
        1,
      ),
    ).toBe('');
  });
});
