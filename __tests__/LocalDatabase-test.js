/* Tests of the local database (LocalDatabase), over the real SQLite: entries
 * kept when the app restarts, live objects, transactions cancelled on error.
 */
import {Platform} from 'react-native';

import * as FakeSQLite from '../test-utils/FakeSQLite';
import {
  deleteLocalDatabase,
  deleteRealmDatabase,
  openLocalDatabase,
} from '../api/LocalDatabase';
import * as Helpers from '../api/Helpers';

jest.mock('@op-engineering/op-sqlite', () =>
  require('../test-utils/FakeSQLite'),
);

const schemas = [
  {
    name: 'Albums',
    primaryKey: '_id',
    properties: {
      _id: 'int',
      ID_TOME: 'int',
      TITRE_TOME: 'string?',
      USER_NOTE: 'int?',
    },
  },
  {
    name: 'Series',
    primaryKey: 'ID_SERIE',
    properties: {ID_SERIE: 'int', NOM_SERIE: 'string?'},
  },
];
const PATH = '/databases/bdovore.sqlite';
// Primary keys of the albums do not fit in 32 bits
const ID = 424304447353;
const tintin = {
  _id: ID,
  ID_TOME: 424304,
  TITRE_TOME: 'L\'Étoile "mystérieuse"',
};

let db;
const reopen = async () => {
  db.close();
  db = await openLocalDatabase(schemas);
};
const titles = () => db.objects('Albums').map(album => album.TITRE_TOME);

beforeAll(() => FakeSQLite.load());
beforeEach(async () => {
  FakeSQLite.reset();
  db = await openLocalDatabase(schemas);
});

describe('persistence', () => {
  it('is new only when the file did not exist', async () => {
    expect(db.isNew).toBe(true);
    await reopen();
    expect(db.isNew).toBe(false);
  });

  it('keeps the entries added, changed and deleted', async () => {
    db.write(() => {
      db.put('Albums', tintin);
      db.put('Albums', {_id: 2, ID_TOME: 2, TITRE_TOME: 'Spirou'});
      db.put('Series', {ID_SERIE: 1, NOM_SERIE: 'Tintin'});
    });
    db.write(() => {
      db.objectForPrimaryKey('Albums', ID).USER_NOTE = 8;
      db.delete(db.objectForPrimaryKey('Albums', 2));
    });
    await reopen();

    expect(db.objects('Albums').map(album => ({...album}))).toEqual([
      {...tintin, USER_NOTE: 8},
    ]);
    expect(db.objectForPrimaryKey('Albums', ID).USER_NOTE).toBe(8);
    expect(db.objectForPrimaryKey('Albums', 2)).toBeNull();
    expect(db.objectForPrimaryKey('Series', 1).NOM_SERIE).toBe('Tintin');
  });

  it('deletes everything, and saves what is added after it', async () => {
    db.write(() => db.put('Albums', tintin));
    db.write(() => {
      db.deleteAll();
      db.put('Albums', {_id: 2, ID_TOME: 2, TITRE_TOME: 'Spirou'});
    });
    expect(titles()).toEqual(['Spirou']);
    await reopen();
    expect(titles()).toEqual(['Spirou']);
  });

  it('gives a null value to the fields added since the entry was saved', async () => {
    db.write(() => db.put('Series', {ID_SERIE: 1, NOM_SERIE: 'Tintin'}));
    db.close();
    const [albums, series] = schemas;
    db = await openLocalDatabase([
      albums,
      {...series, properties: {...series.properties, NEW: 'string?'}},
    ]);
    expect(db.objectForPrimaryKey('Series', 1).NEW).toBeNull();
  });

  it('writes nothing in the file when nothing changed', () => {
    db.write(() => db.put('Albums', tintin));
    FakeSQLite.requests.length = 0;
    db.write(() => db.put('Albums', {...tintin}));
    db.write(() => {});
    expect(FakeSQLite.requests).toEqual([]);
  });
});

describe('entries', () => {
  beforeEach(() => db.write(() => db.put('Albums', tintin)));

  it('updates only the given fields of an existing entry', () => {
    const album = db.objectForPrimaryKey('Albums', ID);
    const updated = db.write(() => db.put('Albums', {_id: ID, USER_NOTE: 5}));
    expect(updated).toBe(album);
    expect(album).toMatchObject({...tintin, USER_NOTE: 5});
    expect(db.objects('Albums').length).toBe(1);
  });

  it('converts the values to the type of their field', () => {
    const album = db.objectForPrimaryKey('Albums', ID);
    db.write(() => {
      album.TITRE_TOME = 1984;
      album.USER_NOTE = '7';
    });
    expect(album).toMatchObject({TITRE_TOME: '1984', USER_NOTE: 7});
    db.write(() => (album.USER_NOTE = undefined));
    expect(album.USER_NOTE).toBeNull();
  });

  it('refuses invalid entries', () => {
    const put = values => () => db.write(() => db.put('Albums', values));
    expect(put({ID_TOME: 1})).toThrow('_id');
    expect(put({_id: 1})).toThrow('ID_TOME');
    expect(put({_id: 1, ID_TOME: 'abc'})).toThrow('ID_TOME');
    expect(put({_id: 1, ID_TOME: 1, OTHER: 1})).toThrow('OTHER');
    expect(put({_id: ID, ID_TOME: null})).toThrow('ID_TOME');
    expect(titles()).toEqual([tintin.TITRE_TOME]);
  });

  it('cannot be changed outside of a transaction', () => {
    const album = db.objectForPrimaryKey('Albums', ID);
    expect(() => (album.USER_NOTE = 1)).toThrow('write()');
    expect(() => db.put('Albums', tintin)).toThrow('write()');
    expect(() => db.delete(album)).toThrow('write()');
    expect(() => db.deleteAll()).toThrow('write()');
    expect(() => db.write(() => (album._id = 3))).toThrow('primary key');
    expect(() => db.write(() => db.write(() => {}))).toThrow('already');
    expect(album.USER_NOTE).toBeNull();
  });

  it('is no longer valid once deleted', () => {
    const album = db.objectForPrimaryKey('Albums', ID);
    expect(Helpers.isValid(album)).toBe(true);
    db.write(() => db.delete([album]));
    expect(Helpers.isValid(album)).toBe(false);
    expect(() => db.write(() => (album.USER_NOTE = 1))).toThrow('deleted');

    // The same album added again is another entry
    db.write(() => db.put('Albums', tintin));
    expect(Helpers.isValid(album)).toBe(false);
  });

  it('is copied in a plain object without its primary key', () => {
    expect(Helpers.toDict(db.objectForPrimaryKey('Albums', ID))).toEqual({
      ID_TOME: 424304,
      TITRE_TOME: tintin.TITRE_TOME,
      USER_NOTE: null,
    });
  });

  it('filters the entries', () => {
    db.write(() => db.put('Albums', {_id: 2, ID_TOME: 2}));
    const found = db.objects('Albums', album => album.ID_TOME === 2);
    expect(found.length).toBe(1);
    expect(found[0]).toBe(db.objectForPrimaryKey('Albums', 2));
  });
});

describe('failed transaction', () => {
  const change = () => {
    db.objectForPrimaryKey('Albums', ID).USER_NOTE = 9;
    db.delete(db.objectForPrimaryKey('Albums', 2));
    db.put('Albums', {_id: 3, ID_TOME: 3, TITRE_TOME: 'Gaston'});
  };
  const expectUnchanged = async () => {
    const check = () => {
      expect(titles().sort()).toEqual([tintin.TITRE_TOME, 'Spirou'].sort());
      expect(db.objectForPrimaryKey('Albums', ID).USER_NOTE).toBeNull();
    };
    check();
    await reopen();
    check();
  };
  beforeEach(() =>
    db.write(() => {
      db.put('Albums', tintin);
      db.put('Albums', {_id: 2, ID_TOME: 2, TITRE_TOME: 'Spirou'});
    }),
  );

  it('changes nothing when the callback throws', async () => {
    const spirou = db.objectForPrimaryKey('Albums', 2);
    expect(() =>
      db.write(() => {
        change();
        throw new Error('unexpected');
      }),
    ).toThrow('unexpected');
    expect(spirou.isValid()).toBe(true);
    await expectUnchanged();
  });

  it.each(['INSERT', 'COMMIT', 'BEGIN'])(
    'changes nothing when %s fails',
    async request => {
      FakeSQLite.failure.check = sql => {
        if (sql.startsWith(request)) {
          throw new Error('disk full');
        }
      };
      expect(() => db.write(change)).toThrow('disk full');
      FakeSQLite.failure.check = null;
      await expectUnchanged();
      // The next transactions are possible
      db.write(change);
      expect(titles().sort()).toEqual(['Gaston', tintin.TITRE_TOME].sort());
    },
  );

  it('gets back the entries when the deletion of everything fails', async () => {
    expect(() =>
      db.write(() => {
        db.deleteAll();
        throw new Error('unexpected');
      }),
    ).toThrow('unexpected');
    await expectUnchanged();
  });
});

describe('files', () => {
  it('fails to open a corrupted file, which can then be deleted', async () => {
    db.close();
    FakeSQLite.files.set(PATH, new Uint8Array(4096).fill(65));
    await expect(openLocalDatabase(schemas)).rejects.toThrow('not a database');
    deleteLocalDatabase();
    db = await openLocalDatabase(schemas);
    expect(db.isNew).toBe(true);
  });

  it('refuses a database of a later version of the app', async () => {
    db.sqlite.executeSync('PRAGMA user_version = 99');
    db.close();
    await expect(openLocalDatabase(schemas)).rejects.toThrow('99');
  });

  it('deletes the old Realm file, if any, and only it', () => {
    const path =
      (Platform.OS === 'ios' ? '/documents' : '/files') + '/default.realm';
    FakeSQLite.files.set(path, new Uint8Array(10));
    deleteRealmDatabase();
    expect([...FakeSQLite.files.keys()]).toEqual([PATH]);
    expect(() => deleteRealmDatabase()).not.toThrow();
    expect([...FakeSQLite.files.keys()]).toEqual([PATH]);
  });
});
