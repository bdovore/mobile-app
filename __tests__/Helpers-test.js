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

// Stand-in for an entry of the local database: the fields of a deleted entry
// must not be read
const databaseObject = fields => {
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
    const kept = databaseObject({
      TITRE_TOME: 'Le Lotus bleu',
      NOM_SERIE: 'Tintin',
    });
    const removed = databaseObject({
      TITRE_TOME: 'Tintin au Tibet',
      NOM_SERIE: 'Tintin',
    });
    removed.delete();

    expect(
      Helpers.filterAlbumsWithSearchKeywords([kept, removed], 'tintin'),
    ).toEqual([kept]);
  });

  it('skips the series deleted from the database meanwhile', () => {
    const kept = databaseObject({NOM_SERIE: 'Tintin'});
    const removed = databaseObject({NOM_SERIE: 'Tintin (fac-similé)'});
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
    const kept = databaseObject({ID_SERIE: 1, NOM_SERIE: 'Tintin'});
    const removed = databaseObject({ID_SERIE: 2, NOM_SERIE: 'Spirou'});
    removed.delete();
    const album = databaseObject({ID_SERIE: 1, scpseudo: 'Hergé'});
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

describe('albums sort', () => {
  const album = (id, serie, num, fields = {}) => ({
    ID_TOME: id,
    NOM_SERIE: serie,
    NUM_TOME: num,
    TITRE_TOME: serie + ' ' + num,
    ...fields,
  });
  const ids = items => items.map(item => item.ID_TOME);

  it('sorts by serie, then by volume number in both directions', () => {
    const albums = [
      album(1, 'Spirou', '10'),
      album(2, 'astérix', '2'),
      album(3, 'Spirou', '2'),
      album(4, 'Astérix', '1'),
      album(5, 'Spirou', null),
    ];
    expect(ids(Helpers.sliceSortAlbumsBySerie(albums))).toEqual([
      4, 2, 3, 1, 5,
    ]);
    // Only the series are reversed: volumes stay in ascending order
    expect(ids(Helpers.sliceSortAlbumsBySerie(albums, true))).toEqual([
      3, 1, 5, 4, 2,
    ]);
    // The given list is not modified
    expect(ids(albums)).toEqual([1, 2, 3, 4, 5]);
  });

  it('sorts by title in both directions, albums without title at the end', () => {
    const albums = [
      album(1, 'Spirou', '2', {TITRE_TOME: 'Le Prisonnier du Bouddha'}),
      album(2, 'Astérix', '1', {TITRE_TOME: 'astérix le Gaulois'}),
      album(3, 'Spirou', '1', {TITRE_TOME: ''}),
      album(4, 'Blake', '3', {TITRE_TOME: 'Le Prisonnier du Bouddha'}),
      album(5, 'Tintin', '9', {TITRE_TOME: "Le Crabe aux pinces d'or"}),
    ];
    // Same titles are ordered by series
    expect(ids(Helpers.sliceSortAlbumsByTitle(albums))).toEqual([
      2, 5, 4, 1, 3,
    ]);
    expect(ids(Helpers.sliceSortAlbumsByTitle(albums, true))).toEqual([
      4, 1, 5, 2, 3,
    ]);
    expect(ids(albums)).toEqual([1, 2, 3, 4, 5]);
  });

  it('sorts by date in both directions, albums without date at the end', () => {
    const albums = [
      album(1, 'A', '1', {DATE_AJOUT: '2024-01-01 10:00:00'}),
      album(2, 'A', '2', {}),
      album(3, 'A', '3', {DATE_AJOUT: '2025-01-01 10:00:00'}),
    ];
    expect(ids(Helpers.sliceSortByDate(albums))).toEqual([3, 1, 2]);
    expect(ids(Helpers.sliceSortByDate(albums, 'DATE_AJOUT', true))).toEqual([
      1, 3, 2,
    ]);
  });

  it('sorts by rating in both directions, albums without rating at the end', () => {
    const albums = [
      album(1, 'A', '1', {USER_NOTE: 3}),
      album(2, 'A', '2', {USER_NOTE: 0}),
      album(3, 'A', '3', {USER_NOTE: 8}),
      album(4, 'A', '4', {}),
    ];
    expect(ids(Helpers.sliceSortByUserRating(albums)).slice(0, 2)).toEqual([
      3, 1,
    ]);
    expect(
      ids(Helpers.sliceSortByUserRating(albums, 'USER_NOTE', true)).slice(0, 2),
    ).toEqual([1, 3]);
    expect(
      ids(Helpers.sliceSortByUserRating(albums, 'USER_NOTE', true))
        .slice(2)
        .sort(),
    ).toEqual([2, 4]);
  });
});

describe('sort without leading article', () => {
  it.each([
    ['Les Tuniques bleues', 'Tuniques bleues'],
    ["L'Incal", 'Incal'],
    ['L’Épervier', 'Épervier'],
    ["D'Artagnan", 'Artagnan'],
    ['La Quête de l’oiseau du temps', 'Quête de l’oiseau du temps'],
    ['Un homme est mort', 'homme est mort'],
    ['Une nuit à Rome', 'nuit à Rome'],
    ['Des dieux et des hommes', 'dieux et des hommes'],
    ['Du côté de chez Poje', 'côté de chez Poje'],
    ['Aux portes de Babylone', 'portes de Babylone'],
    ['The Walking Dead', 'Walking Dead'],
    ['(As) comics', 'As) comics'],
    ['« Le Pirate »', 'Pirate »'],
    // Kept: no article, or nothing would remain
    ['Lefranc', 'Lefranc'],
    ['Lanfeust de Troy', 'Lanfeust de Troy'],
    ['A la recherche de Sir Malcolm', 'A la recherche de Sir Malcolm'],
    ['Les', 'Les'],
    ['', ''],
    [null, ''],
  ])('sorts "%s" as "%s"', (title, key) => {
    expect(Helpers.titleSortKey(title)).toBe(key);
  });

  it('sorts the series regardless of their article', () => {
    const series = [
      'Les Tuniques bleues',
      "L'Incal",
      'Spirou et Fantasio',
      'Le Scorpion',
      'Astérix',
      'Tintin',
    ].map((name, index) => ({ID_SERIE: index + 1, NOM_SERIE: name}));
    expect(Helpers.sliceSortSeries(series).map(s => s.NOM_SERIE)).toEqual([
      'Astérix',
      "L'Incal",
      'Le Scorpion',
      'Spirou et Fantasio',
      'Tintin',
      'Les Tuniques bleues',
    ]);
    expect(
      Helpers.sliceSortSeries(series, 0, null, true).map(s => s.NOM_SERIE)[0],
    ).toBe('Les Tuniques bleues');
  });

  it('sorts the albums by title and by serie regardless of the article', () => {
    const albums = [
      {ID_TOME: 1, TITRE_TOME: 'Le Pirate', NOM_SERIE: 'Les Pieds Nickelés'},
      {ID_TOME: 2, TITRE_TOME: 'Pirate', NOM_SERIE: 'Barbe-Rouge'},
      {ID_TOME: 3, TITRE_TOME: "L'Ange", NOM_SERIE: 'Maus'},
    ];
    expect(Helpers.sliceSortAlbumsByTitle(albums).map(a => a.ID_TOME)).toEqual([
      3, 1, 2,
    ]);
    expect(Helpers.sliceSortAlbumsBySerie(albums).map(a => a.ID_TOME)).toEqual([
      2, 3, 1,
    ]);
  });

  it('keeps titles with the same key in a stable order', () => {
    expect(Helpers.compareTitles('Le Pirate', 'Pirate')).toBeLessThan(0);
    expect(Helpers.compareTitles('Pirate', 'Le Pirate')).toBeGreaterThan(0);
  });
});

describe('series to complete sort', () => {
  it('sorts by number of missing albums, taken from the series', () => {
    const series = [
      {ID_SERIE: 1, NOM_SERIE: 'Alpha', nb_album: '2'},
      {ID_SERIE: 2, NOM_SERIE: 'Beta', nb_album: '5'},
      {ID_SERIE: 3, NOM_SERIE: 'Gamma', nb_album: '2'},
    ];
    const values = Helpers.getSerieSortValues([], 5, series);
    const titles = reversed =>
      Helpers.sliceSortSeries(series, 5, values, reversed).map(
        s => s.NOM_SERIE,
      );
    expect(titles(false)).toEqual(['Beta', 'Alpha', 'Gamma']);
    // Same number: still sorted by title
    expect(titles(true)).toEqual(['Alpha', 'Gamma', 'Beta']);
    // Already displayed on the series
    expect(Helpers.getSerieSortLabel(values, series[0], 5)).toBe('');
  });
});

describe('current date', () => {
  it('is given in local time, like the dates of the server', () => {
    const spy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(new Date(2026, 0, 2, 0, 30, 5).getTime());
    expect(Helpers.getNowDateString()).toBe('2026-01-02 00:30:05');
    spy.mockRestore();
  });
});

describe('connection needed to change the collection', () => {
  const Alert = require('react-native').Alert;

  beforeEach(() => {
    Toast.show.mockClear();
    global.isConnected = true;
    global.localTimestamp = global.serverTimestamp = '2026-12-20 10:00:00';
  });

  it('allows the change when connected and synchronized', () => {
    expect(Helpers.checkConnectionToEdit()).toBe(true);
    expect(Toast.show).not.toHaveBeenCalled();
  });

  it('tells why the change is not possible offline', () => {
    global.isConnected = false;
    expect(Helpers.checkConnectionToEdit()).toBe(false);
    expect(Toast.show).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        text1: 'Connexion nécessaire',
        text2: 'La collection ne peut pas être modifiée hors connexion.',
      }),
    );
    expect(Helpers.checkConnectionToEdit('Autre message')).toBe(false);
    expect(Toast.show).toHaveBeenLastCalledWith(
      expect.objectContaining({text2: 'Autre message'}),
    );
  });

  it('only shows the alert of a desynchronized collection', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    global.serverTimestamp = '2026-12-20 11:00:00';
    expect(Helpers.checkConnectionToEdit()).toBe(false);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(Toast.show).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

it('accepts the albums and the series without title', () => {
  const albums = [
    {TITRE_TOME: null, NOM_SERIE: 'Été'},
    {TITRE_TOME: 'Été', NOM_SERIE: null},
    {TITRE_TOME: null, NOM_SERIE: null},
  ];
  expect(Helpers.filterAlbumsWithSearchKeywords(albums, 'ete')).toEqual(
    albums.slice(0, 2),
  );
  expect(
    Helpers.filterSeriesWithSearchKeywords([{NOM_SERIE: null}], 'ete'),
  ).toEqual([]);
  expect(Helpers.getAlbumName({TITRE_TOME: null})).toBe('');
  expect(Helpers.getAlbumName({TITRE_TOME: null, NUM_TOME: 2})).toBe('T2');
  expect(Helpers.getAlbumName({TITRE_TOME: 'X, Tome 2', NUM_TOME: 2})).toBe(
    'T2 - X',
  );
});
