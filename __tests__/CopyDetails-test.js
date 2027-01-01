/* Private details of the copies: values, parameters sent to the server, local
 * storage and synchronization. */

import * as FakeSQLite from '../test-utils/FakeSQLite';

jest.mock('@op-engineering/op-sqlite', () =>
  require('../test-utils/FakeSQLite'),
);
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('../api/APIManager', () => ({
  fetchCollectionData: jest.fn(),
  fetchWishlist: jest.fn(),
  updateAlbumInCollection: jest.fn(),
}));

const APIManager = require('../api/APIManager');
const {
  getCopyDetailSuggestions,
  isPhysicalCopy,
  parseCopyDetail,
} = require('../api/CopyDetails');
const {openLocalDatabase} = require('../api/LocalDatabase');
let CollectionManager;
let DatabaseSchemas;

const details = {
  ETAGERE: 'Salon – B3',
  ETAT: 1,
  VENDEUR: 'Librairie',
  FLG_A_VENDRE: 'O',
  FLG_TIRAGE_LIMITE: 'O',
  NUM_EXEMPLAIRE: '042',
  NB_TIRAGE: 300,
};
const album = {ID_TOME: 1, ID_EDITION: 10, ID_SERIE: 100, TITRE_TOME: 'Un'};
const owned = () => CollectionManager.getAlbumInCollection(album);
const addLocal = (values = {}) =>
  global.db.write(() =>
    global.db.put('Albums', {...album, _id: 1000010, ...values}),
  );
const sent = () =>
  APIManager.updateAlbumInCollection.mock.calls.map(call => call[2]);
const answer = (index, error = '') =>
  APIManager.updateAlbumInCollection.mock.calls[index][1]({error});

beforeAll(async () => {
  await FakeSQLite.load();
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
  CollectionManager.editionUpdates.clear();
  global.isConnected = true;
});

describe('values', () => {
  it('keeps the texts as written, without the spaces around', () => {
    expect(parseCopyDetail('NUM_EXEMPLAIRE', ' 042 ')).toBe('042');
    expect(parseCopyDetail('NUM_EXEMPLAIRE', 'HC')).toBe('HC');
    expect(parseCopyDetail('ETAGERE', 'é'.repeat(100))).toHaveLength(100);
    expect(() => parseCopyDetail('ETAGERE', 'é'.repeat(101))).toThrow('100');
  });

  it('checks the condition and the print run', () => {
    expect(parseCopyDetail('ETAT', '5')).toBe(5);
    expect(() => parseCopyDetail('ETAT', 6)).toThrow();
    expect(parseCopyDetail('NB_TIRAGE', '0300')).toBe(300);
    for (const value of ['0', '-3', '1.5', 'abc', '4294967296']) {
      expect(() => parseCopyDetail('NB_TIRAGE', value)).toThrow();
    }
  });

  it('has no value when empty, and flags either set or not', () => {
    for (const field of ['ETAGERE', 'ETAT', 'NB_TIRAGE']) {
      expect(parseCopyDetail(field, ' ')).toBeNull();
    }
    expect(parseCopyDetail('FLG_A_VENDRE', true)).toBe('O');
    expect(parseCopyDetail('FLG_A_VENDRE', false)).toBe('N');
  });

  it('suggests the values used, the most used first', () => {
    const albums = ['B2', 'A10', ' B2 ', 'A2', '', null].map(ETAGERE => ({
      ETAGERE,
    }));
    expect(getCopyDetailSuggestions(albums, 'ETAGERE')).toEqual([
      'B2',
      'A2',
      'A10',
    ]);
  });

  it('tells the physical copies from the digital ones', () => {
    expect(isPhysicalCopy({FLG_NUM: 'O'})).toBe(false);
    expect(isPhysicalCopy({FLG_NUM: null})).toBe(true);
  });
});

describe('changes', () => {
  it('does not send the details when another attribute is changed', () => {
    // The shelf may have been changed on the website meanwhile
    addLocal(details);
    CollectionManager.setAlbumReadFlag(album, true);
    for (const param of Object.keys(sent()[0])) {
      expect(param).not.toMatch(
        /etagere|etat|vendeur|a_vendre|tirage|num_exemplaire/,
      );
    }
  });

  it('only sends the changed detail', () => {
    addLocal(details);
    CollectionManager.setAlbumCopyDetail(album, 'ETAGERE', ' A12 ');
    expect(owned().ETAGERE).toBe('A12');
    expect(sent()[0].etagere).toBe('A12');
    expect(sent()[0]).not.toHaveProperty('vendeur');
  });

  it('sends an empty value to clear a detail', () => {
    addLocal(details);
    CollectionManager.setAlbumCopyDetail(album, 'ETAT', '');
    expect(owned().ETAT).toBeNull();
    expect(sent()[0].etat).toBe('');
  });

  it('sends together the details changed during a request', () => {
    addLocal();
    CollectionManager.setAlbumReadFlag(album, true);
    CollectionManager.setAlbumCopyDetail(album, 'ETAGERE', 'A12');
    CollectionManager.setAlbumCopyDetail(album, 'FLG_A_VENDRE', true);
    expect(sent()).toHaveLength(1);
    answer(0);
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).toMatchObject({etagere: 'A12', flg_a_vendre: 'O'});
    // They are not sent again with the next change
    answer(1);
    CollectionManager.setAlbumReadFlag(album, false);
    expect(sent()[2]).not.toHaveProperty('etagere');
  });

  it('restores the detail when the server fails', () => {
    addLocal(details);
    const callback = jest.fn();
    CollectionManager.setAlbumCopyDetail(album, 'NB_TIRAGE', '500', callback);
    expect(owned().NB_TIRAGE).toBe(500);
    answer(0, 'boom');
    expect(owned().NB_TIRAGE).toBe(300);
    expect(callback).toHaveBeenCalledWith({error: 'boom'});
  });

  it('neither saves nor sends an invalid value', () => {
    addLocal(details);
    const callback = jest.fn();
    CollectionManager.setAlbumCopyDetail(album, 'NB_TIRAGE', '0', callback);
    expect(owned().NB_TIRAGE).toBe(300);
    expect(sent()).toHaveLength(0);
    expect(callback.mock.calls[0][0].error).toMatch('entier positif');
  });

  it('forgets the details of an album no longer owned', () => {
    addLocal(details);
    CollectionManager.resetAlbumFlags(album);
    expect(owned()).toMatchObject({
      ETAGERE: null,
      ETAT: null,
      VENDEUR: null,
      FLG_A_VENDRE: 'N',
      FLG_TIRAGE_LIMITE: 'N',
      NUM_EXEMPLAIRE: null,
      NB_TIRAGE: null,
    });
  });
});

describe('synchronization', () => {
  const sync = item => {
    APIManager.fetchCollectionData.mockImplementation((request, ctx, cb) => {
      cb({items: [item], done: true, error: ''});
      return Promise.resolve();
    });
    const callback = jest.fn();
    CollectionManager.fetchAlbums(null, callback);
    expect(callback.mock.calls[0][0].error).toBe('');
  };

  it('saves the details received, and keeps them in the file', async () => {
    // The server may give the numbers as texts
    sync({...album, ...details, ETAT: '1', NB_TIRAGE: '300'});
    expect(owned()).toMatchObject(details);
    global.db = await openLocalDatabase(DatabaseSchemas);
    expect(owned()).toMatchObject(details);
  });

  it('accepts the answers without the details', () => {
    sync(album);
    expect(owned()).toMatchObject({ETAGERE: null, ETAT: null, NB_TIRAGE: null});
  });
});
