import CollectionManager from '../api/CollectionManager';
import * as Helpers from '../api/Helpers';

jest.mock('../api/APIManager', () => ({}));
jest.mock('../api/Helpers', () => ({
  saveTimestamp: jest.fn(),
  setAndSaveGlobal: jest.fn(),
}));
jest.mock('../api/LocalDatabase', () => ({
  openLocalDatabase: jest.fn(() =>
    Promise.resolve({
      close: jest.fn(),
      objects: () => [],
      trackChanges: jest.fn(),
      stopTrackingChanges: jest.fn(),
    }),
  ),
}));

beforeEach(() => {
  jest.spyOn(CollectionManager, 'clearDatabase').mockImplementation(() => {});
  jest.spyOn(CollectionManager, 'fetchSeries').mockImplementation(() => {});
  jest.spyOn(CollectionManager, 'fetchAlbums').mockImplementation(() => {});
  jest.spyOn(CollectionManager, 'fetchWishlist').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it('un refus de session sur les séries termine le téléchargement sans lancer les albums', () => {
  const callback = jest.fn();
  CollectionManager.fetchCollection({}, callback);
  const failure = {items: [], done: true, error: 'Votre session a expiré.'};
  CollectionManager.fetchSeries.mock.calls[0][1](failure);
  expect(callback).toHaveBeenCalledWith(failure, 0);
  CollectionManager.fetchSeries.mock.calls[0][1]({
    items: [],
    done: true,
    error: '',
  });
  expect(callback).toHaveBeenCalledTimes(1);
  expect(CollectionManager.fetchAlbums).not.toHaveBeenCalled();
  expect(Helpers.saveTimestamp).not.toHaveBeenCalled();
});
it('un refus sur les albums empêche le lancement des envies', () => {
  const callback = jest.fn();
  CollectionManager.fetchCollection({}, callback);
  CollectionManager.fetchSeries.mock.calls[0][1]({
    items: [],
    done: true,
    error: '',
  });
  const failure = {items: [], done: true, error: 'Connexion requise.'};
  CollectionManager.fetchAlbums.mock.calls[0][1](failure);
  expect(callback).toHaveBeenLastCalledWith(failure, 1);
  expect(CollectionManager.fetchWishlist).not.toHaveBeenCalled();
});
it('une synchronisation valide enchaîne toujours les trois étapes', () => {
  const callback = jest.fn();
  CollectionManager.fetchCollection({}, callback);
  const result = {items: [], done: true, error: ''};
  CollectionManager.fetchSeries.mock.calls[0][1](result);
  CollectionManager.fetchAlbums.mock.calls[0][1](result);
  CollectionManager.fetchWishlist.mock.calls[0][1](result);
  expect(callback.mock.calls.map(call => call[1])).toEqual([0, 1, 2]);
  expect(Helpers.saveTimestamp).toHaveBeenCalledTimes(1);
  expect(Helpers.setAndSaveGlobal).toHaveBeenCalledWith(
    'collectionFetched',
    true,
  );
});
it('une perte de connexion pendant la synchronisation ne la marque pas comme réussie', () => {
  CollectionManager.fetchSeries.mockRestore();
  CollectionManager.fetchAlbums.mockRestore();
  global.db = {
    objects: () => [],
    trackChanges: jest.fn(),
    stopTrackingChanges: jest.fn(),
  };
  global.isConnected = false;
  const callback = jest.fn();
  CollectionManager.fetchCollection({}, callback);
  expect(callback).toHaveBeenCalledTimes(1);
  const [result, step] = callback.mock.calls[0];
  expect(step).toBe(0);
  expect(result.done).toBe(true);
  expect(result.error).not.toBe('');
  expect(Helpers.saveTimestamp).not.toHaveBeenCalled();
  expect(Helpers.setAndSaveGlobal).not.toHaveBeenCalled();
  delete global.db;
});
