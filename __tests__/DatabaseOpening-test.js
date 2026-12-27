/* Tests of the opening of the local database: a failing open is retried
 * once after deleting the file (never in a loop), the collection can be
 * read and synchronized before the database is open, and it is downloaded
 * again when the database is new.
 */
jest.mock('../api/LocalDatabase', () => ({
  openLocalDatabase: jest.fn(),
  deleteLocalDatabase: jest.fn(),
  deleteRealmDatabase: jest.fn(),
}));
jest.mock('../api/APIManager', () => ({
  fetchCollectionData: jest.fn(() => Promise.resolve()),
  fetchWishlist: jest.fn(() => Promise.resolve()),
}));
jest.mock('../api/Helpers', () => ({
  getAlbumUID: album =>
    parseInt(album.ID_TOME, 10) * 1000000 + parseInt(album.ID_EDITION, 10),
  saveTimestamp: jest.fn(),
  setAndSaveGlobal: jest.fn((name, value) => {
    global[name] = value;
  }),
  showToast: jest.fn(),
  toDict: item => ({...item}),
}));

const LocalDatabase = require('../api/LocalDatabase');
const APIManager = require('../api/APIManager');
const Helpers = require('../api/Helpers');
const newDatabase = (isNew = false) => ({
  isNew,
  objects: () => [],
  write: callback => callback(),
  close: jest.fn(),
  trackChanges: jest.fn(),
  stopTrackingChanges: jest.fn(),
});
const flush = () =>
  new Promise(resolve => jest.requireActual('timers').setImmediate(resolve));

let CollectionManager;
const load = () => {
  jest.isolateModules(() => {
    CollectionManager = require('../api/CollectionManager').default;
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  LocalDatabase.openLocalDatabase.mockReset();
  LocalDatabase.deleteLocalDatabase.mockReset();
  global.db = null;
  global.isConnected = true;
  global.collectionFetched = true;
  global.localTimestamp = '2026-12-01 10:00:00';
});

it('keeps the sync state when the database already exists', async () => {
  LocalDatabase.openLocalDatabase.mockResolvedValue(newDatabase());
  load();
  await CollectionManager.whenDatabaseReady();
  expect(global.collectionFetched).toBe(true);
  expect(global.localTimestamp).toBe('2026-12-01 10:00:00');
  expect(LocalDatabase.deleteRealmDatabase).not.toHaveBeenCalled();
});

it('asks for a new sync and deletes the Realm file when the database is new', async () => {
  LocalDatabase.openLocalDatabase.mockResolvedValue(newDatabase(true));
  load();
  await CollectionManager.whenDatabaseReady();
  expect(global.collectionFetched).toBe(false);
  expect(global.localTimestamp).toBeNull();
  expect(LocalDatabase.deleteRealmDatabase).toHaveBeenCalledTimes(1);
});

it('deletes the database and opens it again when it cannot be opened', async () => {
  const database = newDatabase(true);
  LocalDatabase.openLocalDatabase
    .mockRejectedValueOnce(new Error('corrupted'))
    .mockResolvedValueOnce(database);
  load();
  await CollectionManager.whenDatabaseReady();
  expect(LocalDatabase.deleteLocalDatabase).toHaveBeenCalledTimes(1);
  expect(LocalDatabase.openLocalDatabase).toHaveBeenCalledTimes(2);
  expect(global.db).toBe(database);
  expect(global.collectionFetched).toBe(false);
});

it('does not loop when the database keeps failing to open', async () => {
  LocalDatabase.openLocalDatabase.mockRejectedValue(new Error('disk full'));
  LocalDatabase.deleteLocalDatabase.mockImplementation(() => {
    throw new Error('no such file');
  });
  load();
  await expect(CollectionManager.whenDatabaseReady()).rejects.toThrow(
    'disk full',
  );
  await flush();
  expect(LocalDatabase.openLocalDatabase).toHaveBeenCalledTimes(2);
  expect(LocalDatabase.deleteLocalDatabase).toHaveBeenCalledTimes(1);
  expect(Helpers.showToast).toHaveBeenCalledWith(
    true,
    expect.any(String),
    'disk full',
  );
});

it('reads an empty collection while the database is not open', () => {
  LocalDatabase.openLocalDatabase.mockReturnValue(new Promise(() => {}));
  load();
  const album = {ID_TOME: 1, ID_EDITION: 2, ID_SERIE: 3};
  expect(CollectionManager.getAlbums().length).toBe(0);
  expect(CollectionManager.isAlbumInCollection(album)).toBe(false);
  expect(CollectionManager.isAlbumInWishlist(album)).toBe(false);
  expect(CollectionManager.getNbOfUserAlbumsInSerie(3)).toBe(0);
  expect(CollectionManager.getSerieInCollection(3)).toBeNull();
});

it('starts a sync requested before the database is open once it is', async () => {
  let openDatabase;
  LocalDatabase.openLocalDatabase.mockReturnValue(
    new Promise(resolve => {
      openDatabase = resolve;
    }),
  );
  load();
  CollectionManager.fetchCollection(null, () => {});
  expect(APIManager.fetchCollectionData).not.toHaveBeenCalled();

  openDatabase(newDatabase());
  await flush();
  expect(APIManager.fetchCollectionData).toHaveBeenCalledWith(
    'Userserie',
    expect.anything(),
    expect.any(Function),
  );
});

it('stops the sync with an error when the fetched entries cannot be saved', async () => {
  const database = newDatabase();
  database.write = () => {
    throw new Error('disk full');
  };
  LocalDatabase.openLocalDatabase.mockResolvedValue(database);
  load();
  await CollectionManager.whenDatabaseReady();
  APIManager.fetchCollectionData.mockImplementation(
    (request, context, callback) => {
      callback({items: [{ID_SERIE: 1}], done: true, error: ''});
      return Promise.resolve();
    },
  );
  const results = [];
  CollectionManager.fetchCollection(null, result => results.push(result));

  expect(results).toEqual([
    expect.objectContaining({
      done: true,
      error: expect.stringContaining('enregistrement'),
    }),
  ]);
});
