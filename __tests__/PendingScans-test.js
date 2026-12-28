/* Tests of the codes scanned without connection (api/PendingScans): they are
 * saved, then their album is searched and added once the connection is back.
 */

jest.mock('../api/APIManager', () => ({
  fetchAlbum: jest.fn(),
  NETWORK_ERROR: 'Connexion au serveur impossible.',
  TIMEOUT_ERROR: 'Le serveur ne répond pas.',
}));
jest.mock('../api/CollectionManager', () => ({
  isAlbumInCollection: jest.fn(() => false),
  isAlbumInWishlist: jest.fn(() => false),
  addAlbumToCollection: jest.fn((album, callback) => callback({error: ''})),
  addAlbumToWishlist: jest.fn((album, callback) => callback({error: ''})),
}));
jest.mock('../api/SettingsManager', () => {
  const listeners = new Set();
  return {
    subscribeToConnectivity: jest.fn(listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
    // Test helper: changes the connection state
    setConnected: isConnected => {
      global.isConnected = isConnected;
      listeners.forEach(listener =>
        listener({isConnected, forceOffline: false}),
      );
    },
  };
});
jest.mock('../api/Helpers', () => {
  const plural = nb => (nb > 1 ? 's' : '');
  const pluralize = (nb, word) =>
    word
      .split(' ')
      .map(w => w + plural(nb))
      .join(' ');
  return {
    plural,
    pluralize,
    pluralWord: (nb, word) => nb + ' ' + pluralize(nb, word),
    showToast: jest.fn(),
  };
});

let AsyncStorage;
let PendingScans;
let APIManager;
let CollectionManager;
let SettingsManager;
let Helpers;

// Albums found by code
const albums = {
  9782413093169: {ID_TOME: 1, ID_EDITION: 1, TITRE_TOME: 'Norska'},
  9782808212571: {ID_TOME: 2, ID_EDITION: 2, TITRE_TOME: 'Soeurs des vagues'},
  9782226474674: {ID_TOME: 3, ID_EDITION: 3, TITRE_TOME: 'Testosterror'},
};

beforeEach(async () => {
  jest.resetModules();
  // The modules are loaded again for each test: same storage as PendingScans
  AsyncStorage = require('@react-native-async-storage/async-storage');
  await AsyncStorage.clear();
  PendingScans = require('../api/PendingScans');
  APIManager = require('../api/APIManager');
  CollectionManager = require('../api/CollectionManager');
  SettingsManager = require('../api/SettingsManager');
  Helpers = require('../api/Helpers');
  jest.clearAllMocks();
  global.isConnected = true;
  global.settingsLoaded = true;
  global.db = {};
  global.collectionOwnerId = 7;
  APIManager.fetchAlbum.mockImplementation((callback, params) =>
    callback(
      albums[params.EAN]
        ? {error: '', items: [albums[params.EAN]]}
        : {error: '', items: []},
    ),
  );
});

afterEach(() => {
  delete global.db;
});

const saved = async () =>
  JSON.parse(await AsyncStorage.getItem(PendingScans.PENDING_SCANS_KEY));

it('saves the codes, once per list', async () => {
  const scan = PendingScans.addPendingScan('9782413093169', 'collection');
  expect(scan).toMatchObject({ean: '9782413093169', target: 'collection'});
  expect(PendingScans.addPendingScan('9782413093169', 'collection')).toBeNull();
  PendingScans.addPendingScan('9782413093169', 'wishlist');
  expect(PendingScans.getPendingScans()).toHaveLength(2);
  expect(await saved()).toHaveLength(2);

  PendingScans.removePendingScan(scan.id);
  expect(PendingScans.getPendingScans().map(s => s.target)).toEqual([
    'wishlist',
  ]);
  expect(await saved()).toHaveLength(1);
});

it('keeps the codes after a restart of the app', async () => {
  PendingScans.addPendingScan('9782413093169', 'wishlist');
  await saved();
  // A new module, the same storage
  let restarted;
  jest.isolateModules(() => {
    restarted = require('../api/PendingScans');
  });
  expect(restarted.getPendingScans()).toEqual([]);
  await restarted.loadPendingScans();
  expect(restarted.getPendingScans()).toMatchObject([
    {ean: '9782413093169', target: 'wishlist'},
  ]);
});

it('adds the albums of the codes to their list, and reports it', async () => {
  PendingScans.addPendingScan('9782413093169', 'collection');
  PendingScans.addPendingScan('9782808212571', 'wishlist');
  PendingScans.addPendingScan('9782226474674', 'wishlist');
  PendingScans.addPendingScan('9780000000000', 'wishlist');
  const events = [];
  PendingScans.subscribeToPendingScans(event => events.push(event));

  const results = await PendingScans.processPendingScans();

  expect(results.map(r => r.status)).toEqual([
    'added',
    'added',
    'added',
    'notFound',
  ]);
  expect(CollectionManager.addAlbumToCollection).toHaveBeenCalledWith(
    albums[9782413093169],
    expect.any(Function),
  );
  expect(CollectionManager.addAlbumToWishlist).toHaveBeenCalledTimes(2);
  expect(PendingScans.getPendingScans()).toEqual([]);
  expect(await saved()).toEqual([]);
  expect(
    events.filter(e => e.type === 'processed').map(e => e.scan.ean),
  ).toHaveLength(4);
  expect(Helpers.showToast).toHaveBeenCalledWith(
    false,
    'Scans hors connexion traités',
    '1 album ajouté à la collection · 2 albums ajoutés à la wishlist · ' +
      'code introuvable : 9780000000000',
    6000,
  );
});

it('does not add the albums already in their list', async () => {
  CollectionManager.isAlbumInCollection.mockImplementation(
    album => album.ID_TOME === 1,
  );
  CollectionManager.isAlbumInWishlist.mockImplementation(
    album => album.ID_TOME === 2,
  );
  PendingScans.addPendingScan('9782413093169', 'wishlist');
  PendingScans.addPendingScan('9782808212571', 'wishlist');
  const results = await PendingScans.processPendingScans();
  expect(results.map(r => r.status)).toEqual(['owned', 'wished']);
  expect(CollectionManager.addAlbumToWishlist).not.toHaveBeenCalled();
  expect(Helpers.showToast.mock.calls[0][2]).toBe('2 albums déjà présents');
});

it('tells that an album added to the collection was wished', async () => {
  CollectionManager.isAlbumInWishlist.mockReturnValue(true);
  PendingScans.addPendingScan('9782413093169', 'collection');
  const [result] = await PendingScans.processPendingScans();
  expect(result).toMatchObject({status: 'added', wasWished: true});
});

it('keeps the codes that cannot be processed yet, in order', async () => {
  PendingScans.addPendingScan('9782413093169', 'collection');
  PendingScans.addPendingScan('9782808212571', 'wishlist');
  PendingScans.addPendingScan('9782226474674', 'wishlist');
  // The connection is lost after the first code
  APIManager.fetchAlbum
    .mockImplementationOnce((callback, params) =>
      callback({error: '', items: [albums[params.EAN]]}),
    )
    .mockImplementation(callback =>
      callback({error: APIManager.NETWORK_ERROR, items: []}),
    );
  const results = await PendingScans.processPendingScans();
  expect(results).toHaveLength(1);
  // Not tried once the connection is lost
  expect(APIManager.fetchAlbum).toHaveBeenCalledTimes(2);
  expect(PendingScans.getPendingScans().map(s => s.ean)).toEqual([
    '9782808212571',
    '9782226474674',
  ]);
});

it('keeps a code whose album could not be added', async () => {
  CollectionManager.addAlbumToWishlist.mockImplementationOnce(
    (album, callback) => callback({error: 'Erreur serveur'}),
  );
  PendingScans.addPendingScan('9782808212571', 'wishlist');
  const results = await PendingScans.processPendingScans();
  expect(results).toEqual([]);
  expect(PendingScans.getPendingScans()).toHaveLength(1);
  expect(Helpers.showToast).not.toHaveBeenCalled();
});

it('processes the codes after the one refused by the server', async () => {
  PendingScans.addPendingScan('9782413093169', 'collection');
  PendingScans.addPendingScan('9782808212571', 'wishlist');
  PendingScans.addPendingScan('9782226474674', 'wishlist');
  // The search fails for the first one, the add for the second one
  APIManager.fetchAlbum.mockImplementationOnce(callback =>
    callback({error: 'Réponse du serveur invalide.', items: []}),
  );
  CollectionManager.addAlbumToWishlist.mockImplementationOnce(
    (album, callback) => callback({error: 'Erreur serveur'}),
  );
  const results = await PendingScans.processPendingScans();
  expect(results.map(r => r.scan.ean)).toEqual(['9782226474674']);
  expect(PendingScans.getPendingScans().map(s => s.ean)).toEqual([
    '9782413093169',
    '9782808212571',
  ]);
});

it('stops when the server does not answer', async () => {
  PendingScans.addPendingScan('9782413093169', 'collection');
  PendingScans.addPendingScan('9782808212571', 'wishlist');
  APIManager.fetchAlbum.mockImplementation(callback =>
    callback({error: APIManager.TIMEOUT_ERROR, items: []}),
  );
  await PendingScans.processPendingScans();
  expect(APIManager.fetchAlbum).toHaveBeenCalledTimes(1);
  expect(PendingScans.getPendingScans()).toHaveLength(2);
});

it('processes the codes once the connection is back', async () => {
  jest.useFakeTimers();
  try {
    const stop = PendingScans.startPendingScansProcessing();
    SettingsManager.setConnected(false);
    PendingScans.addPendingScan('9782413093169', 'collection');
    await jest.runAllTimersAsync();
    expect(APIManager.fetchAlbum).not.toHaveBeenCalled();

    SettingsManager.setConnected(true);
    await jest.advanceTimersByTimeAsync(PendingScans.PROCESS_DELAY);
    expect(APIManager.fetchAlbum).toHaveBeenCalledTimes(1);
    expect(PendingScans.getPendingScans()).toEqual([]);
    stop();
  } finally {
    jest.useRealTimers();
  }
});

it('waits for the collection to be loaded', async () => {
  jest.useFakeTimers();
  try {
    delete global.db;
    PendingScans.addPendingScan('9782413093169', 'collection');
    PendingScans.scheduleProcessing();
    await jest.advanceTimersByTimeAsync(PendingScans.PROCESS_DELAY * 2);
    expect(APIManager.fetchAlbum).not.toHaveBeenCalled();

    global.db = {};
    await jest.advanceTimersByTimeAsync(PendingScans.PROCESS_DELAY);
    expect(APIManager.fetchAlbum).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

describe('change of account', () => {
  it('keeps the codes for the account that scanned them', async () => {
    PendingScans.addPendingScan('9782413093169', 'collection');

    global.collectionOwnerId = 8;
    expect(PendingScans.getPendingScans()).toEqual([]);
    expect(await PendingScans.processPendingScans()).toEqual([]);
    expect(APIManager.fetchAlbum).not.toHaveBeenCalled();
    // The same code is not a duplicate for this account
    expect(
      PendingScans.addPendingScan('9782413093169', 'collection'),
    ).not.toBeNull();
    expect(await PendingScans.processPendingScans()).toHaveLength(1);

    global.collectionOwnerId = 7;
    expect(await saved()).toMatchObject([{ean: '9782413093169', owner: 7}]);
    expect(await PendingScans.processPendingScans()).toHaveLength(1);
    expect(await saved()).toEqual([]);
  });

  it('gives the codes saved by an older version to the current account', async () => {
    await AsyncStorage.setItem(
      PendingScans.PENDING_SCANS_KEY,
      JSON.stringify([{id: 'a', ean: '9782413093169', target: 'wishlist'}]),
    );
    await PendingScans.assignPendingScans();
    expect(PendingScans.getPendingScans()).toHaveLength(1);
    global.collectionOwnerId = 8;
    expect(PendingScans.getPendingScans()).toEqual([]);
    expect(await saved()).toMatchObject([{id: 'a', owner: 7}]);
  });
});
