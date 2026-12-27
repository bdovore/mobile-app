/**
 * Tests for the connection error handling on the app side:
 * - CollectionManager.fetchCollection stops at the first failing step but
 *   still reports all the steps as done.
 */

jest.spyOn(console, 'debug').mockImplementation(() => {});

jest.mock('../api/LocalDatabase', () => ({
  openLocalDatabase: jest.fn(() =>
    Promise.resolve({
      objects: () => [],
      trackChanges: jest.fn(),
      stopTrackingChanges: jest.fn(),
    }),
  ),
}));
jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(() => Promise.resolve({isConnected: true})),
  addEventListener: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../api/Helpers', () => ({
  showToast: jest.fn(),
  setAndSaveGlobal: jest.fn(),
  saveTimestamp: jest.fn(),
}));

const CollectionManager = require('../api/CollectionManager').default;

describe('CollectionManager.fetchCollection', () => {
  const ok = {items: [1], error: '', done: true};
  const failed = {
    items: [],
    error: 'Erreur du serveur (HTTP 500).',
    done: true,
  };

  let callback;

  beforeEach(() => {
    callback = jest.fn();
    jest.spyOn(CollectionManager, 'fetchSeries');
    jest.spyOn(CollectionManager, 'fetchAlbums');
    jest.spyOn(CollectionManager, 'fetchWishlist');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const mockStep = (method, result) => {
    CollectionManager[method].mockImplementation((navigation, cb) =>
      cb(result),
    );
  };

  it('fetches all the steps on success', () => {
    mockStep('fetchSeries', ok);
    mockStep('fetchAlbums', ok);
    mockStep('fetchWishlist', ok);

    CollectionManager.fetchCollection(null, callback);

    expect(CollectionManager.fetchWishlist).toHaveBeenCalled();
    expect(callback.mock.calls).toEqual([
      [ok, 0],
      [ok, 1],
      [ok, 2],
    ]);
  });

  it('stops the sync when fetching series fails', () => {
    mockStep('fetchSeries', failed);

    CollectionManager.fetchCollection(null, callback);

    expect(CollectionManager.fetchAlbums).not.toHaveBeenCalled();
    expect(CollectionManager.fetchWishlist).not.toHaveBeenCalled();
    // The caller stops waiting on the first error
    expect(callback.mock.calls).toEqual([[failed, 0]]);
  });

  it('stops the sync when fetching albums fails', () => {
    mockStep('fetchSeries', ok);
    mockStep('fetchAlbums', failed);

    CollectionManager.fetchCollection(null, callback);

    expect(CollectionManager.fetchWishlist).not.toHaveBeenCalled();
    expect(callback.mock.calls).toEqual([
      [ok, 0],
      [failed, 1],
    ]);
  });

  it('waits for the last page before going to the next step', () => {
    let seriesCb;
    CollectionManager.fetchSeries.mockImplementation((navigation, cb) => {
      seriesCb = cb;
    });
    mockStep('fetchAlbums', ok);
    mockStep('fetchWishlist', ok);

    CollectionManager.fetchCollection(null, callback);
    seriesCb({items: [1], error: '', done: false});
    expect(CollectionManager.fetchAlbums).not.toHaveBeenCalled();

    seriesCb(ok);
    expect(CollectionManager.fetchAlbums).toHaveBeenCalledTimes(1);
    expect(CollectionManager.fetchWishlist).toHaveBeenCalledTimes(1);
  });
});
