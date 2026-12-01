/* Tests of the opening of the local database: a failing open is retried
 * once after deleting the file (never in a loop), the collection can be
 * read and synchronized before the database is open.
 */
import {FakeRealm} from '../test-utils/FakeRealm';

jest.mock('realm', () => ({open: jest.fn(), deleteFile: jest.fn()}));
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

const Realm = require('realm');
const APIManager = require('../api/APIManager');
const Helpers = require('../api/Helpers');
const newRealm = () =>
  new FakeRealm({Series: 'ID_SERIE', Albums: '_id', Wishes: '_id'});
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
  global.db = null;
  global.isConnected = true;
});

it('deletes the database and opens it again when it cannot be opened', async () => {
  const realm = newRealm();
  Realm.open
    .mockRejectedValueOnce(new Error('corrupted'))
    .mockResolvedValueOnce(realm);
  load();
  await CollectionManager.whenDatabaseReady();
  expect(Realm.deleteFile).toHaveBeenCalledTimes(1);
  expect(Realm.open).toHaveBeenCalledTimes(2);
  expect(global.db).toBe(realm);
});

it('does not loop when the database keeps failing to open', async () => {
  Realm.open.mockRejectedValue(new Error('disk full'));
  load();
  await expect(CollectionManager.whenDatabaseReady()).rejects.toThrow(
    'disk full',
  );
  await flush();
  expect(Realm.open).toHaveBeenCalledTimes(2);
  expect(Realm.deleteFile).toHaveBeenCalledTimes(1);
  expect(Helpers.showToast).toHaveBeenCalledWith(
    true,
    expect.any(String),
    'disk full',
  );
});

it('reads an empty collection while the database is not open', () => {
  Realm.open.mockReturnValue(new Promise(() => {}));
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
  Realm.open.mockReturnValue(
    new Promise(resolve => {
      openDatabase = resolve;
    }),
  );
  load();
  CollectionManager.fetchCollection(null, () => {});
  expect(APIManager.fetchCollectionData).not.toHaveBeenCalled();

  openDatabase(newRealm());
  await flush();
  expect(APIManager.fetchCollectionData).toHaveBeenCalledWith(
    'Userserie',
    expect.anything(),
    expect.any(Function),
  );
});

it('stops the sync with an error when the fetched entries cannot be saved', async () => {
  const realm = newRealm();
  Realm.open.mockResolvedValue(realm);
  load();
  await CollectionManager.whenDatabaseReady();
  APIManager.fetchCollectionData.mockImplementation(
    (request, context, callback) => {
      realm.inWrite = true; // make the write transaction fail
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
