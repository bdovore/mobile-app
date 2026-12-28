/* Tests of the local collection management (CollectionManager): collection
 * synchronization with the server and local updates of the albums.
 */

import * as FakeSQLite from '../test-utils/FakeSQLite';

jest.mock('@op-engineering/op-sqlite', () =>
  require('../test-utils/FakeSQLite'),
);

jest.mock('../api/APIManager', () => ({
  fetchCollectionData: jest.fn(() => Promise.resolve()),
  fetchWishlist: jest.fn(() => Promise.resolve()),
  updateAlbumInCollection: jest.fn(() => Promise.resolve()),
  deleteAlbumInCollection: jest.fn(() => Promise.resolve()),
  addSerieInCollection: jest.fn(() => Promise.resolve()),
  fetchSerie: jest.fn(() => Promise.resolve()),
  wishlistSerieInCollection: jest.fn(() => Promise.resolve()),
}));

jest.mock('../api/Helpers', () => {
  const uid = album =>
    album
      ? parseInt(album.ID_TOME, 10) * 1000000 + parseInt(album.ID_EDITION, 10)
      : 0;
  return {
    getAlbumUID: uid,
    getNowDateString: () => '2026-11-30 12:00:00',
    saveTimestamp: jest.fn(),
    setAndSaveGlobal: jest.fn((name, value) => {
      global[name] = value;
    }),
    showToast: jest.fn(),
    toDict: item => ({...item}),
  };
});

const APIManager = require('../api/APIManager');
const AuthManager = require('../api/AuthManager');
const Helpers = require('../api/Helpers');
const {openLocalDatabase} = require('../api/LocalDatabase');
let CollectionManager;
let DatabaseSchemas;

const serie = (ID_SERIE, extra = {}) => ({
  ID_SERIE,
  NOM_SERIE: 'Serie ' + ID_SERIE,
  ...extra,
});
const album = (ID_TOME, ID_EDITION, ID_SERIE, extra = {}) => ({
  ID_TOME,
  ID_EDITION,
  ID_SERIE,
  TITRE_TOME: 'Album ' + ID_TOME,
  ...extra,
});
const uid = a => a.ID_TOME * 1000000 + a.ID_EDITION;

// Fill the local database (as if the collection was previously synchronized)
const addLocal = (table, entries) => {
  global.db.write(() => {
    entries.forEach(entry =>
      global.db.put(
        table,
        table === 'Series' ? entry : {...entry, _id: uid(entry)},
      ),
    );
  });
};

// Make the server answer the collection requests with the given pages
// (array of { items, error, done } per request)
const mockServer = ({series = [], albums = [], wishes = []}) => {
  const calls = [];
  APIManager.fetchCollectionData.mockImplementation(
    (request, context, callback) => {
      calls.push(request);
      (request === 'Userserie' ? series : albums).forEach(page =>
        callback(page),
      );
      return Promise.resolve();
    },
  );
  APIManager.fetchWishlist.mockImplementation((context, callback) => {
    calls.push('Wishlist');
    wishes.forEach(page => callback(page));
    return Promise.resolve();
  });
  return calls;
};

const page = (items, done = true, error = '') => ({
  items,
  done,
  error,
  totalItems: null,
});

// Make the next write transactions fail
const failWrites = () =>
  jest.spyOn(global.db, 'write').mockImplementation(() => {
    throw new Error('disk full');
  });

beforeAll(async () => {
  await FakeSQLite.load();
  // Opens the database when it is loaded
  ({
    default: CollectionManager,
    DatabaseSchemas,
  } = require('../api/CollectionManager'));
  await CollectionManager.whenDatabaseReady();
});

beforeEach(async () => {
  FakeSQLite.reset();
  global.db = await openLocalDatabase(DatabaseSchemas);
  jest.clearAllMocks();
  global.isConnected = true;
  global.collectionFetched = true;
});

describe('collection synchronization', () => {
  it('does not clear the local collection before downloading it', () => {
    addLocal('Albums', [album(1, 10, 100)]);
    let nbAlbumsWhenFetching = -1;
    APIManager.fetchCollectionData.mockImplementation(() => {
      nbAlbumsWhenFetching = global.db.objects('Albums').length;
      return Promise.resolve();
    });

    CollectionManager.fetchCollection(null, () => {});

    expect(nbAlbumsWhenFetching).toBe(1);
  });

  it('updates the local collection and removes the entries deleted on the server', () => {
    addLocal('Series', [serie(100), serie(200)]);
    addLocal('Albums', [
      album(1, 10, 100, {comment: 'old memo', FLG_LU: 'O'}),
      album(2, 20, 200),
    ]);
    addLocal('Wishes', [album(3, 30, 100)]);
    const calls = mockServer({
      series: [page([serie(100), serie(300)])],
      // Album 1 has no more memo, album 2 was removed, album 4 was added
      albums: [
        page([album(1, 10, 100, {FLG_LU: 'N'})], false),
        page([album(4, 40, 300)]),
      ],
      wishes: [page([album(5, 50, 100)])],
    });
    const steps = [];

    CollectionManager.fetchCollection(null, (result, type) =>
      steps.push([type, result.done, result.error]),
    );

    expect(calls).toEqual(['Userserie', 'Useralbum', 'Wishlist']);
    expect(steps).toEqual([
      [0, true, ''],
      [1, false, ''],
      [1, true, ''],
      [2, true, ''],
    ]);
    expect(
      global.db
        .objects('Series')
        .map(s => s.ID_SERIE)
        .sort(),
    ).toEqual([100, 300]);
    expect(
      global.db
        .objects('Albums')
        .map(a => a.ID_TOME)
        .sort(),
    ).toEqual([1, 4]);
    expect(global.db.objects('Wishes').map(a => a.ID_TOME)).toEqual([5]);

    // Fields are updated, and fields missing in the server data are cleared
    const album1 = global.db.objectForPrimaryKey('Albums', uid(album(1, 10)));
    expect(album1.FLG_LU).toBe('N');
    expect(album1.comment).toBeNull();

    expect(Helpers.saveTimestamp).toHaveBeenCalledTimes(1);
    expect(global.collectionFetched).toBe(true);
  });

  it('removes no entry when some entries announced by the server were not received', () => {
    // 3 albums announced, but album 2 never received: the pages, sorted by
    // serie name only, sent album 1 twice
    addLocal('Series', [serie(100)]);
    addLocal('Albums', [
      album(1, 10, 100),
      album(2, 20, 100),
      album(9, 90, 100),
    ]);
    mockServer({
      series: [page([serie(100)])],
      albums: [
        {...page([album(1, 10, 100), album(3, 30, 100)], false), totalItems: 3},
        {...page([album(1, 10, 100)]), totalItems: 3},
      ],
      wishes: [page([])],
    });
    const steps = [];

    CollectionManager.fetchCollection(null, (result, type) =>
      steps.push([type, result.done, result.error]),
    );

    // Album 2 (maybe still in the collection) is kept, and album 9 too
    expect(
      global.db
        .objects('Albums')
        .map(a => a.ID_TOME)
        .sort(),
    ).toEqual([1, 2, 3, 9]);
    // The sync goes on: the other tables are synchronized
    expect(steps[steps.length - 1]).toEqual([2, true, '']);
    expect(Helpers.saveTimestamp).toHaveBeenCalledTimes(1);
  });

  it('removes the deleted entries once all the announced entries are received', () => {
    addLocal('Albums', [album(1, 10, 100), album(2, 20, 100)]);
    mockServer({
      series: [page([])],
      albums: [
        {...page([album(1, 10, 100)], false), totalItems: 2},
        {...page([album(3, 30, 100)]), totalItems: 2},
      ],
      wishes: [page([])],
    });

    CollectionManager.fetchCollection(null, () => {});

    expect(
      global.db
        .objects('Albums')
        .map(a => a.ID_TOME)
        .sort(),
    ).toEqual([1, 3]);
  });

  it('keeps the local collection and stops the sync when a page fails', () => {
    addLocal('Series', [serie(100)]);
    addLocal('Albums', [album(1, 10, 100), album(2, 20, 100)]);
    addLocal('Wishes', [album(3, 30, 100)]);
    global.collectionFetched = false;
    const calls = mockServer({
      series: [page([serie(100)])],
      albums: [
        page([album(1, 10, 100)], false),
        page([], true, 'Erreur lors du téléchargement de la page 2/2.'),
      ],
      wishes: [page([])],
    });
    const steps = [];

    CollectionManager.fetchCollection(null, (result, type) =>
      steps.push([type, result.done, result.error]),
    );

    // The sync stops at the albums step (the wishlist is not fetched)
    expect(calls).toEqual(['Userserie', 'Useralbum']);
    expect(steps[steps.length - 1]).toEqual([
      1,
      true,
      'Erreur lors du téléchargement de la page 2/2.',
    ]);
    // Albums not received are not removed, the wishlist is untouched
    expect(
      global.db
        .objects('Albums')
        .map(a => a.ID_TOME)
        .sort(),
    ).toEqual([1, 2]);
    expect(global.db.objects('Wishes').map(a => a.ID_TOME)).toEqual([3]);
    // The collection is not marked as synchronized
    expect(Helpers.saveTimestamp).not.toHaveBeenCalled();
    expect(global.collectionFetched).toBe(false);
  });

  it('stores the boolean values of integer fields as 1 and 0', () => {
    mockServer({
      series: [
        page([serie(100, {IS_EXCLU: true}), serie(200, {IS_EXCLU: false})]),
      ],
      albums: [page([])],
      wishes: [page([])],
    });

    CollectionManager.fetchCollection(null, () => {});

    expect(global.db.objectForPrimaryKey('Series', 100).IS_EXCLU).toBe(1);
    expect(global.db.objectForPrimaryKey('Series', 200).IS_EXCLU).toBe(0);
  });

  it('ignores the late pages of a sync superseded by a new one', () => {
    addLocal('Series', [serie(100), serie(200)]);
    // The first sync receives its first page of series, then waits
    const firstSyncPages = [];
    APIManager.fetchCollectionData.mockImplementationOnce(
      (request, context, callback) => {
        firstSyncPages.push(callback);
        callback(page([serie(100)], false));
        return Promise.resolve();
      },
    );
    const firstSteps = [];
    CollectionManager.fetchCollection(null, (result, type) =>
      firstSteps.push(type),
    );

    // A second sync starts and completes (serie 200 was deleted on the server)
    mockServer({
      series: [page([serie(100), serie(300)])],
      albums: [page([])],
      wishes: [page([])],
    });
    CollectionManager.fetchCollection(null, () => {});
    expect(
      global.db
        .objects('Series')
        .map(s => s.ID_SERIE)
        .sort(),
    ).toEqual([100, 300]);

    // The last page of the first sync arrives late: it must not change anything
    firstSyncPages[0](page([serie(200)]));
    expect(
      global.db
        .objects('Series')
        .map(s => s.ID_SERIE)
        .sort(),
    ).toEqual([100, 300]);
    expect(firstSteps).toEqual([0]);
    expect(Helpers.saveTimestamp).toHaveBeenCalledTimes(1);
  });

  it('does not save the timestamp before the end of the whole sync', () => {
    const calls = mockServer({
      series: [page([serie(100)])],
      albums: [page([album(1, 10, 100)])],
      wishes: [], // the wishlist never answers
    });

    CollectionManager.fetchCollection(null, () => {});

    expect(calls).toEqual(['Userserie', 'Useralbum', 'Wishlist']);
    expect(Helpers.saveTimestamp).not.toHaveBeenCalled();
  });
});

describe('collection lookups', () => {
  it('does not find an album without edition that is not in the collection', () => {
    addLocal('Albums', [album(1, 10, 100)]);
    const other = {ID_TOME: 2, ID_SERIE: 100, TITRE_TOME: 'Album 2'};

    expect(CollectionManager.getAlbumInCollection(other)).toBeNull();
    expect(CollectionManager.isAlbumInCollection(other)).toBe(false);
    expect(
      CollectionManager.isAlbumInCollection({ID_TOME: 1, ID_SERIE: 100}),
    ).toBe(true);
  });
});

describe('wishlist', () => {
  it('finds a tome wished in another edition', () => {
    addLocal('Wishes', [album(1, 10, 100)]);
    expect(CollectionManager.isTomeInWishlist(album(1, 11, 100))).toBe(true);
    expect(CollectionManager.isTomeInWishlist(album(2, 10, 100))).toBe(false);
  });

  it('answers with an error when the album is already owned', () => {
    addLocal('Albums', [album(1, 10, 100)]);
    const callback = jest.fn();

    CollectionManager.addAlbumToWishlist(album(1, 10, 100), callback);
    expect(APIManager.updateAlbumInCollection).not.toHaveBeenCalled();
    expect(callback).toHaveBeenCalledWith({
      error: expect.stringContaining('collection'),
    });
  });
});

describe('album updates', () => {
  const serverAnswers = error => {
    APIManager.updateAlbumInCollection.mockImplementation(
      (id_tome, callback) => {
        callback({error});
        return Promise.resolve();
      },
    );
  };
  const sentParams = () => APIManager.updateAlbumInCollection.mock.calls[0][2];

  it('restores the previous memo when the server update fails', () => {
    addLocal('Albums', [album(1, 10, 100, {comment: 'mon mémo'})]);
    serverAnswers('Erreur serveur');
    const screenAlbum = album(1, 10, 100, {comment: 'mon mémo'});

    CollectionManager.setAlbumComment(screenAlbum, 'nouveau mémo');

    expect(
      global.db.objectForPrimaryKey('Albums', uid(screenAlbum)).comment,
    ).toBe('mon mémo');
    expect(screenAlbum.comment).toBe('mon mémo');
  });

  it('keeps the new memo when the server update succeeds', () => {
    addLocal('Albums', [album(1, 10, 100, {comment: 'mon mémo'})]);
    serverAnswers('');

    CollectionManager.setAlbumComment(album(1, 10, 100), 'nouveau mémo');

    expect(
      global.db.objectForPrimaryKey('Albums', uid(album(1, 10))).comment,
    ).toBe('nouveau mémo');
  });

  it('sends the up-to-date flags when the album given is a stale copy', () => {
    // The album was marked as lent and read (e.g. with the album markers)
    // after the album screen made its own copy
    addLocal('Albums', [album(1, 10, 100, {FLG_PRET: 'O', FLG_LU: 'O'})]);
    serverAnswers('');
    const staleScreenAlbum = album(1, 10, 100, {FLG_PRET: 'N', FLG_LU: 'N'});

    CollectionManager.setAlbumBorrower(staleScreenAlbum, 'Paul');

    expect(sentParams()).toMatchObject({
      id_edition: 10,
      flg_pret: 'O',
      flg_lu: 'O',
      nom_pret: 'Paul',
    });
  });

  it('sends the up-to-date flags when changing a flag from a stale copy', () => {
    addLocal('Albums', [album(1, 10, 100, {FLG_LU: 'O'})]);
    serverAnswers('');
    const staleScreenAlbum = album(1, 10, 100, {FLG_LU: 'N'});

    CollectionManager.setAlbumLendFlag(staleScreenAlbum, true);

    expect(sentParams()).toMatchObject({flg_pret: 'O', flg_lu: 'O'});
  });

  it('lends an album again with a single request', () => {
    addLocal('Albums', [album(1, 10, 100, {FLG_LU: 'O'})]);
    serverAnswers('');
    const callback = jest.fn();

    CollectionManager.lendAlbum(
      album(1, 10, 100),
      'Alice',
      'alice@example.org',
      callback,
    );

    expect(APIManager.updateAlbumInCollection).toHaveBeenCalledTimes(1);
    expect(sentParams()).toMatchObject({
      flg_pret: 'O',
      flg_lu: 'O',
      nom_pret: 'Alice',
      email_pret: 'alice@example.org',
    });
    expect(
      global.db.objectForPrimaryKey('Albums', uid(album(1, 10))),
    ).toMatchObject({FLG_PRET: 'O', NOM_PRET: 'Alice'});
    expect(callback).toHaveBeenCalledWith({error: ''});
    expect(CollectionManager.getLentAlbums().length).toBe(1);
  });

  it('restores the loan when lending again fails', () => {
    addLocal('Albums', [album(1, 10, 100, {FLG_PRET: 'N', NOM_PRET: ''})]);
    serverAnswers('Erreur serveur');

    CollectionManager.lendAlbum(album(1, 10, 100), 'Alice', '');

    expect(
      global.db.objectForPrimaryKey('Albums', uid(album(1, 10))),
    ).toMatchObject({FLG_PRET: 'N', NOM_PRET: ''});
    expect(CollectionManager.getLentAlbums().length).toBe(0);
  });

  describe('changes of the same album in a row', () => {
    // The server answers when the test decides
    let answers;
    beforeEach(() => {
      answers = [];
      APIManager.updateAlbumInCollection.mockImplementation(
        (id_tome, callback, params) => {
          answers.push({callback, params});
          return Promise.resolve();
        },
      );
    });
    afterEach(() => CollectionManager.editionUpdates.clear());
    const answer = (error = '') => answers.shift().callback({error});
    const sent = () =>
      APIManager.updateAlbumInCollection.mock.calls.map(call => call[2]);

    it('sends one request at a time, the latest state after', () => {
      addLocal('Albums', [album(1, 10, 100, {FLG_LU: 'N', FLG_PRET: 'N'})]);
      const done = jest.fn();

      CollectionManager.setAlbumReadFlag(album(1, 10, 100), true, done);
      CollectionManager.setAlbumLendFlag(album(1, 10, 100), true, done);
      CollectionManager.setAlbumBorrower(album(1, 10, 100), 'Alice', done);
      // Only the first change is sent while it is pending
      expect(sent()).toEqual([
        expect.objectContaining({flg_lu: 'O', flg_pret: 'N', nom_pret: ''}),
      ]);

      answer();
      // The next ones, merged: the latest state of the album
      expect(sent().length).toBe(2);
      expect(sent()[1]).toMatchObject({
        flg_lu: 'O',
        flg_pret: 'O',
        nom_pret: 'Alice',
      });
      answer();
      expect(sent().length).toBe(2);
      expect(done).toHaveBeenCalledTimes(3);

      // Nothing pending: the next change is sent at once
      CollectionManager.setAlbumReadFlag(album(1, 10, 100), false);
      expect(sent().length).toBe(3);
      answer();
    });

    it('sends the changes of different albums at once', () => {
      addLocal('Albums', [album(1, 10, 100), album(2, 20, 100)]);
      CollectionManager.setAlbumReadFlag(album(1, 10, 100), true);
      CollectionManager.setAlbumReadFlag(album(2, 20, 100), true);
      expect(sent().map(params => params.id_edition)).toEqual([10, 20]);
      answer();
      answer();
    });

    it('restores the values changed when the requests fail', () => {
      addLocal('Albums', [album(1, 10, 100, {FLG_LU: 'N'})]);
      const local = () =>
        global.db.objectForPrimaryKey('Albums', uid(album(1, 10)));

      const done = jest.fn();
      // Read, then not read again, then read
      CollectionManager.setAlbumReadFlag(album(1, 10, 100), true, done);
      CollectionManager.setAlbumReadFlag(album(1, 10, 100), false, done);
      CollectionManager.setAlbumReadFlag(album(1, 10, 100), true, done);
      answer('Erreur serveur');
      // The changes asked meanwhile fail too: the album gets back its state
      expect(sent().length).toBe(1);
      expect(done).toHaveBeenCalledTimes(3);
      expect(done).toHaveBeenCalledWith({error: 'Erreur serveur'});
      expect(local().FLG_LU).toBe('N');

      // A new change is sent at once
      CollectionManager.setAlbumReadFlag(album(1, 10, 100), true);
      expect(sent().length).toBe(2);
      answer();
      expect(local().FLG_LU).toBe('O');
    });

    it('lends an album again just after its return', () => {
      addLocal('Albums', [
        album(1, 10, 100, {
          FLG_PRET: 'O',
          NOM_PRET: 'Alice',
          EMAIL_PRET: 'a@b.c',
        }),
      ]);
      CollectionManager.setAlbumLendFlag(album(1, 10, 100), false);
      expect(sent()[0]).toMatchObject({flg_pret: 'N', nom_pret: ''});
      CollectionManager.lendAlbum(album(1, 10, 100), 'Alice', 'a@b.c');
      answer();
      expect(sent()[1]).toMatchObject({
        flg_pret: 'O',
        nom_pret: 'Alice',
        email_pret: 'a@b.c',
      });
      answer();
      expect(
        global.db.objectForPrimaryKey('Albums', uid(album(1, 10))),
      ).toMatchObject({FLG_PRET: 'O', NOM_PRET: 'Alice'});
    });

    it('keeps the borrower when the return fails', () => {
      addLocal('Albums', [
        album(1, 10, 100, {
          FLG_PRET: 'O',
          NOM_PRET: 'Alice',
          EMAIL_PRET: 'a@b.c',
        }),
      ]);
      CollectionManager.setAlbumLendFlag(album(1, 10, 100), false);
      answer('Erreur serveur');
      expect(
        global.db.objectForPrimaryKey('Albums', uid(album(1, 10))),
      ).toMatchObject({FLG_PRET: 'O', NOM_PRET: 'Alice', EMAIL_PRET: 'a@b.c'});
    });

    it('does not send the changes of an album removed meanwhile', () => {
      addLocal('Albums', [album(1, 10, 100)]);
      const done = jest.fn();
      CollectionManager.setAlbumReadFlag(album(1, 10, 100), true);
      CollectionManager.setAlbumLendFlag(album(1, 10, 100), true, done);
      const local = global.db.objectForPrimaryKey('Albums', uid(album(1, 10)));
      global.db.write(() => global.db.delete(local));

      answer();
      expect(sent().length).toBe(1);
      expect(done).toHaveBeenCalledWith({error: ''});
    });
  });

  it('resets the personal attributes of an album that is no longer owned', () => {
    const screenAlbum = album(1, 10, 100, {
      FLG_LU: 'O',
      NOM_PRET: 'Paul',
      comment: 'mémo',
    });

    expect(CollectionManager.resetAlbumFlags(screenAlbum)).toBe(true);
    expect(screenAlbum).toMatchObject({
      FLG_LU: 'N',
      NOM_PRET: '',
      comment: '',
      FLG_ACHAT: 'N',
    });
  });

  it('does not throw when the flags of an album cannot be reset', () => {
    failWrites();

    expect(() =>
      CollectionManager.resetAlbumFlags(album(1, 10, 100)),
    ).not.toThrow();
    expect(CollectionManager.resetAlbumFlags(album(1, 10, 100))).toBe(false);
  });

  it('reports an error instead of crashing on an unexpected failure', () => {
    addLocal('Albums', [album(1, 10, 100)]);
    failWrites();
    const callback = jest.fn();

    expect(() =>
      CollectionManager.setAlbumComment(album(1, 10, 100), 'mémo', callback),
    ).not.toThrow();
    expect(() =>
      CollectionManager.setAlbumReadFlag(album(1, 10, 100), true, callback),
    ).not.toThrow();
    expect(callback).toHaveBeenCalledTimes(2);
    expect(callback.mock.calls[0][0].error).toBeTruthy();
  });
});

describe('serie counter', () => {
  beforeEach(() => {
    const ok = (id, callback) => {
      callback({error: ''});
      return Promise.resolve();
    };
    APIManager.updateAlbumInCollection.mockImplementation(ok);
    APIManager.deleteAlbumInCollection.mockImplementation(ok);
  });

  it('counts the albums actually owned when an album is added', () => {
    addLocal('Series', [serie(100, {NB_USER_ALBUM: null})]);
    addLocal('Albums', [album(1, 10, 100)]);

    CollectionManager.addAlbumToCollection(album(2, 20, 100));

    expect(global.db.objectForPrimaryKey('Series', 100).NB_USER_ALBUM).toBe(2);
  });

  it('keeps the serie while albums are owned, whatever its counter', () => {
    addLocal('Series', [serie(100, {NB_USER_ALBUM: 1})]); // wrong counter
    addLocal('Albums', [album(1, 10, 100), album(2, 20, 100)]);

    CollectionManager.removeAlbumFromCollection(album(1, 10, 100));

    expect(global.db.objectForPrimaryKey('Series', 100).NB_USER_ALBUM).toBe(1);
  });

  it('removes the serie once its last album is removed, whatever its counter', () => {
    addLocal('Series', [serie(100, {NB_USER_ALBUM: null})]);
    addLocal('Albums', [album(1, 10, 100)]);

    CollectionManager.removeAlbumFromCollection(album(1, 10, 100));

    expect(global.db.objectForPrimaryKey('Series', 100)).toBeFalsy();
  });
});

describe('adding twice before the server answers', () => {
  it('adds an album scanned twice once, without error', () => {
    // Both requests are sent before the first answer (e.g. a double scan)
    const answers = [];
    APIManager.updateAlbumInCollection.mockImplementation((id, callback) => {
      answers.push(callback);
      return Promise.resolve();
    });
    addLocal('Series', [serie(100)]);
    const callback = jest.fn();
    CollectionManager.addAlbumToCollection(album(1, 10, 100), callback);
    CollectionManager.addAlbumToCollection(album(1, 10, 100), callback);

    answers.forEach(answer => answer({error: ''}));

    expect(callback.mock.calls.map(call => call[0].error)).toEqual(['', '']);
    expect(Helpers.showToast).not.toHaveBeenCalledWith(
      true,
      expect.anything(),
      expect.anything(),
    );
    expect(global.db.objects('Albums').length).toBe(1);
    expect(global.db.objectForPrimaryKey('Series', 100).NB_USER_ALBUM).toBe(1);
  });

  it('creates the serie once when two of its albums are added', () => {
    APIManager.updateAlbumInCollection.mockImplementation((id, callback) => {
      callback({error: ''});
      return Promise.resolve();
    });
    // The serie is fetched for each album, and both answers arrive afterwards
    const series = [];
    APIManager.fetchSerie.mockImplementation((id, callback) => {
      series.push(callback);
      return Promise.resolve();
    });
    CollectionManager.addAlbumToCollection(album(1, 10, 100));
    CollectionManager.addAlbumToCollection(album(2, 20, 100));

    series[0]({error: '', items: [serie(100)]});
    // The second answer must update the serie, not fail on its existing key
    series[1]({error: '', items: [serie(100, {NOM_SERIE: 'Nom corrigé'})]});

    expect(global.db.objects('Series').length).toBe(1);
    expect(global.db.objectForPrimaryKey('Series', 100).NOM_SERIE).toBe(
      'Nom corrigé',
    );
    expect(global.db.objectForPrimaryKey('Series', 100).NB_USER_ALBUM).toBe(2);
  });
});

describe('adding a whole serie', () => {
  beforeEach(() => {
    APIManager.addSerieInCollection.mockImplementation((id_serie, callback) => {
      callback({error: ''});
      return Promise.resolve();
    });
  });

  it('adds all the albums, even if one is already owned, and creates the serie', () => {
    // Album 1 is already owned (with its own flags), album 2 is in the wishlist
    addLocal('Albums', [
      album(1, 10, 100, {FLG_LU: 'O', DATE_AJOUT: '2020-01-01 10:00:00'}),
    ]);
    addLocal('Wishes', [album(2, 20, 100, {FLG_ACHAT: 'O'})]);
    const serieAlbums = [
      album(1, 10, 100),
      album(2, 20, 100),
      album(3, 30, 100),
    ];
    const callback = jest.fn();

    CollectionManager.addSerieToCollection(
      serie(100, {NB_ALBUM: 3}),
      serieAlbums,
      callback,
    );

    expect(callback).toHaveBeenCalledWith({error: ''});
    expect(
      global.db
        .objects('Albums')
        .map(a => a.ID_TOME)
        .sort(),
    ).toEqual([1, 2, 3]);
    // The owned album keeps its flags and its date
    const album1 = global.db.objectForPrimaryKey('Albums', uid(album(1, 10)));
    expect(album1.FLG_LU).toBe('O');
    expect(album1.DATE_AJOUT).toBe('2020-01-01 10:00:00');
    expect(
      global.db.objectForPrimaryKey('Albums', uid(album(3, 30))).DATE_AJOUT,
    ).toBe('2026-11-30 12:00:00');
    // The album is removed from the wishlist
    expect(global.db.objects('Wishes').length).toBe(0);
    // The serie is added with the right number of albums
    const colSerie = global.db.objectForPrimaryKey('Series', 100);
    expect(colSerie).not.toBeNull();
    expect(colSerie.NB_USER_ALBUM).toBe(3);
    expect(Helpers.showToast).not.toHaveBeenCalledWith(
      true,
      expect.anything(),
      expect.anything(),
    );
  });

  it('updates the number of albums of a serie already in the collection', () => {
    addLocal('Series', [serie(100, {NB_USER_ALBUM: 1})]);
    addLocal('Albums', [album(1, 10, 100)]);

    CollectionManager.addSerieToCollection(
      serie(100),
      [album(1, 10, 100), album(2, 20, 100)],
      jest.fn(),
    );

    expect(global.db.objectForPrimaryKey('Series', 100).NB_USER_ALBUM).toBe(2);
  });
});

describe('adding only the albums of a serie', () => {
  it('calls back once, after all the albums are added, skipping the owned ones', () => {
    const answers = [];
    APIManager.updateAlbumInCollection.mockImplementation((id, callback) => {
      answers.push(callback);
      return Promise.resolve();
    });
    addLocal('Series', [serie(100)]);
    addLocal('Albums', [
      album(1, 10, 100, {DATE_AJOUT: '2020-01-01 10:00:00'}),
    ]);
    const callback = jest.fn();

    CollectionManager.addSerieAlbumsToCollection(
      serie(100),
      [
        album(1, 10, 100),
        album(2, 20, 100),
        album(3, 30, 100),
        album(4, 40, 100, {FLG_INT_TOME: 'O'}),
      ],
      callback,
    );

    // Neither the owned album nor the intégrale are sent
    expect(
      APIManager.updateAlbumInCollection.mock.calls.map(c => c[0]),
    ).toEqual([2, 3]);
    answers[0]({error: ''});
    expect(callback).not.toHaveBeenCalled();
    answers[1]({error: ''});
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith({error: ''});
    expect(
      global.db.objectForPrimaryKey('Albums', uid(album(1, 10))).DATE_AJOUT,
    ).toBe('2020-01-01 10:00:00');
  });

  it('reports the error of an album that cannot be added', () => {
    const answers = [];
    APIManager.updateAlbumInCollection.mockImplementation((id, callback) => {
      answers.push(callback);
      return Promise.resolve();
    });
    addLocal('Series', [serie(100)]);
    const callback = jest.fn();

    CollectionManager.addSerieAlbumsToCollection(
      serie(100),
      [album(1, 10, 100), album(2, 20, 100)],
      callback,
    );
    answers[0]({error: 'Erreur serveur'});
    answers[1]({error: ''});

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith({error: 'Erreur serveur'});
  });

  it('calls back when there is no album to add', () => {
    addLocal('Series', [serie(100)]);
    addLocal('Albums', [album(1, 10, 100)]);
    const callback = jest.fn();

    CollectionManager.addSerieAlbumsToCollection(
      serie(100),
      [album(1, 10, 100)],
      callback,
    );

    expect(APIManager.updateAlbumInCollection).not.toHaveBeenCalled();
    expect(callback).toHaveBeenCalledWith({error: ''});
  });

  it('calls back with the error when the serie cannot be fetched', () => {
    APIManager.fetchSerie.mockImplementation((id, callback) => {
      callback({error: 'Connexion impossible', items: []});
      return Promise.resolve();
    });
    const callback = jest.fn();

    CollectionManager.addSerieAlbumsToCollection(
      serie(100),
      [album(1, 10, 100)],
      callback,
    );

    expect(APIManager.updateAlbumInCollection).not.toHaveBeenCalled();
    expect(callback).toHaveBeenCalledWith({error: 'Connexion impossible'});
  });
});

describe('wishing a whole serie', () => {
  beforeEach(() => {
    global.excludeAlbums = {};
  });

  it('lists only the regular albums neither owned, wished nor excluded', () => {
    addLocal('Albums', [album(1, 10, 100)]);
    addLocal('Wishes', [album(2, 20, 100, {FLG_ACHAT: 'O'})]);
    global.excludeAlbums[uid(album(3, 30))] = true;
    const serieAlbums = [
      album(1, 10, 100),
      album(2, 20, 100),
      album(3, 30, 100),
      album(4, 40, 100),
      album(5, 50, 100, {FLG_INT_TOME: 'O'}),
      album(6, 60, 100, {FLG_TYPE_TOME: 1}),
      album(7, 70, 100, {TITRE_TOME: 'Album 7 - TL'}),
    ];

    expect(
      CollectionManager.getSerieAlbumsToWish(serieAlbums).map(a => a.ID_TOME),
    ).toEqual([4]);
    expect(CollectionManager.getSerieAlbumsToWish(undefined)).toEqual([]);
  });

  it('saves in the wishlist the albums added by the server', () => {
    APIManager.wishlistSerieInCollection.mockImplementation(
      (id_serie, callback) => {
        // The server answers with strings, like the other album requests
        callback({
          error: '',
          items: [album('3', '30', '100'), album('4', '40', '100')],
        });
        return Promise.resolve();
      },
    );
    const callback = jest.fn();

    CollectionManager.addSerieToWishlist(serie(100), callback);

    expect(APIManager.wishlistSerieInCollection).toHaveBeenCalledWith(
      100,
      expect.any(Function),
    );
    expect(callback).toHaveBeenCalled();
    const wish = global.db.objectForPrimaryKey('Wishes', uid(album(4, 40)));
    expect(wish.FLG_ACHAT).toBe('O');
    expect(wish.DATE_AJOUT).toBe('2026-11-30 12:00:00');
    expect(global.db.objects('Wishes').length).toBe(2);
    // Nothing is added to the collection itself
    expect(global.db.objects('Albums').length).toBe(0);
    expect(Helpers.showToast).toHaveBeenCalledWith(
      false,
      '2 albums ajoutés à la wishlist.',
    );
  });

  it('changes nothing locally when the server fails', () => {
    APIManager.wishlistSerieInCollection.mockImplementation(
      (id_serie, callback) => {
        callback({error: 'Erreur de connexion au serveur.'});
        return Promise.resolve();
      },
    );
    const callback = jest.fn();

    CollectionManager.addSerieToWishlist(serie(100), callback);

    expect(callback).toHaveBeenCalledWith({
      error: 'Erreur de connexion au serveur.',
    });
    expect(global.db.objects('Wishes').length).toBe(0);
    expect(Helpers.showToast).toHaveBeenCalledWith(
      true,
      expect.any(String),
      'Erreur de connexion au serveur.',
    );
  });
});

describe('changes made by the app during a synchronization', () => {
  const T0 = '2026-12-20 10:00:00';
  const T1 = '2026-12-20 10:05:00';
  let sendAlbums;

  // Starts a sync, up to the first page of the albums (of two)
  const startSync = firstPage => {
    APIManager.fetchCollectionData.mockImplementation(
      (request, context, callback) => {
        if (request === 'Userserie') {
          callback({...page([serie(100)]), totalItems: 1});
        } else {
          sendAlbums = (items, done, totalItems) =>
            callback({...page(items, done), totalItems});
        }
        return Promise.resolve();
      },
    );
    APIManager.fetchWishlist.mockImplementation((context, callback) => {
      callback({...page([]), totalItems: 0});
      return Promise.resolve();
    });
    CollectionManager.fetchCollection(null, () => {});
    sendAlbums(firstPage, false, 2);
  };
  const inCollection = a => CollectionManager.getAlbumInCollection(a);

  beforeEach(() => {
    global.serverTimestamp = T0;
    APIManager.updateAlbumInCollection.mockImplementation((id, callback) =>
      callback({error: ''}),
    );
    APIManager.deleteAlbumInCollection.mockImplementation((id, callback) =>
      callback({error: ''}),
    );
  });

  it('keeps an album added meanwhile, and removes the obsolete ones', () => {
    addLocal('Albums', [album(3, 30, 100)]);
    startSync([album(1, 10, 100)]);
    CollectionManager.addAlbumToCollection(album(9, 90, 100));
    global.serverTimestamp = T1;
    sendAlbums([album(2, 20, 100)], true, 2);

    expect(inCollection(album(9, 90, 100))).not.toBeNull();
    expect(inCollection(album(3, 30, 100))).toBeNull();
    // The collection is in sync: nothing changed elsewhere
    expect(Helpers.saveTimestamp).toHaveBeenCalledWith(T1);

    // The next sync is the reference again
    startSync([album(1, 10, 100)]);
    sendAlbums([album(2, 20, 100)], true, 2);
    expect(inCollection(album(9, 90, 100))).toBeNull();
  });

  it('keeps the mark and the removal of an album', () => {
    addLocal('Albums', [
      album(1, 10, 100, {FLG_LU: 'N'}),
      album(2, 20, 100, {FLG_LU: 'N'}),
    ]);
    startSync([]);
    CollectionManager.setAlbumReadFlag(album(1, 10, 100), true);
    CollectionManager.removeAlbumFromCollection(album(2, 20, 100));
    // Prepared by the server before these changes
    sendAlbums([album(1, 10, 100, {FLG_LU: 'N'}), album(2, 20, 100)], true, 2);
    expect(inCollection(album(1, 10, 100)).FLG_LU).toBe('O');
    expect(inCollection(album(2, 20, 100))).toBeNull();
  });

  it('keeps a mark still being sent when the sync starts', () => {
    addLocal('Albums', [album(1, 10, 100, {FLG_LU: 'N'})]);
    let answer;
    APIManager.updateAlbumInCollection.mockImplementation((id, callback) => {
      answer = callback;
    });
    CollectionManager.setAlbumReadFlag(album(1, 10, 100), true);
    startSync([]);
    answer({error: ''});
    sendAlbums([album(1, 10, 100, {FLG_LU: 'N'})], true, 1);
    expect(inCollection(album(1, 10, 100)).FLG_LU).toBe('O');
  });

  it('is not in sync if the collection was changed elsewhere meanwhile', () => {
    startSync([album(1, 10, 100)]);
    global.serverTimestamp = T1;
    AuthManager.notifyCollectionChange(T1);
    sendAlbums([album(2, 20, 100)], true, 2);
    expect(Helpers.saveTimestamp).toHaveBeenCalledWith(T0);
  });
});

describe('ignored series', () => {
  const owned = album(1, 10, 100);
  const wished = album(2, 20, 100);
  const missing = album(3, 30, 100);
  const other = album(4, 40, 200);
  const all = [owned, wished, missing];
  const ignored = () =>
    [...all, other]
      .filter(a => CollectionManager.isAlbumExcluded(a))
      .map(a => a.ID_TOME);

  beforeEach(() => {
    global.excludeAlbums = {};
    addLocal('Series', [serie(100), serie(200)]);
    addLocal('Albums', [owned]);
    addLocal('Wishes', [wished]);
  });

  it('marks the missing albums of a serie ignored as a whole', () => {
    const shown = serie(100);
    // The server gives 0 for the whole serie, and does not list its albums
    CollectionManager.applySerieExclusions(shown, all, ['0']);
    expect(CollectionManager.isSerieExcluded(serie(100))).toBe(true);
    expect(global.db.objectForPrimaryKey('Series', 100).IS_EXCLU).toBe(1);
    expect(ignored()).toEqual([3]);
    expect(CollectionManager.isExcludedBySerie(missing)).toBe(true);

    // Not ignored any more, on the website
    CollectionManager.applySerieExclusions(shown, all, []);
    expect(CollectionManager.isSerieExcluded(serie(100))).toBe(false);
    expect(ignored()).toEqual([]);
  });

  it('only marks the albums ignored one by one', () => {
    CollectionManager.applySerieExclusions(serie(100), all, ['3']);
    expect(CollectionManager.isSerieExcluded(serie(100))).toBe(false);
    expect(ignored()).toEqual([3]);
    expect(CollectionManager.isExcludedBySerie(missing)).toBe(false);
  });

  it('forgets the albums ignored one by one with the serie, as the server', () => {
    CollectionManager.setAlbumExcludedFlag(missing, true);
    CollectionManager.setAlbumExcludedFlag(other, true);
    CollectionManager.setSerieExcludeFlag(serie(100), true);
    expect(ignored()).toEqual([3, 4]);
    CollectionManager.setSerieExcludeFlag(serie(100), false);
    expect(ignored()).toEqual([4]);
  });

  it('knows an ignored serie that is not in the collection', () => {
    const unknown = album(5, 50, 300);
    CollectionManager.applySerieExclusions(serie(300), [unknown], ['0']);
    expect(CollectionManager.isAlbumExcluded(unknown)).toBe(true);
    CollectionManager.setSerieExcludeFlag({ID_SERIE: 300}, false);
    // Even for an object that kept the old flag
    expect(CollectionManager.isSerieExcluded(serie(300, {IS_EXCLU: 1}))).toBe(
      false,
    );
    expect(CollectionManager.isAlbumExcluded(unknown)).toBe(false);
    CollectionManager.setSerieExcludeFlag({ID_SERIE: 300}, true);
    CollectionManager.clearDatabase(); // other account
    expect(CollectionManager.isAlbumExcluded(unknown)).toBe(false);
  });
});

it('forgets the excluded albums of the previous account', () => {
  global.excludeAlbums = {[uid(album(3, 30))]: true};
  CollectionManager.clearDatabase();
  expect(CollectionManager.isAlbumExcluded(album(3, 30))).toBe(false);
});

it('counts the albums of an author, whatever the role', () => {
  addLocal('Albums', [
    ...['SCENAR', 'DESSIN', 'COLOR'].flatMap((role, i) => [
      album(i + 1, 10, 100, {['ID_' + role]: 5}),
      album(i + 11, 10, 100, {['ID_' + role]: 1, ['ID_' + role + '_ALT']: 5}),
    ]),
    // Several roles: counted once
    album(21, 10, 100, {ID_SCENAR: 5, ID_DESSIN_ALT: 5}),
    album(22, 10, 100, {ID_SCENAR: 1}),
  ]);
  expect(CollectionManager.getNbOfUserAlbumsByAuthor('5')).toBe(7);
});
