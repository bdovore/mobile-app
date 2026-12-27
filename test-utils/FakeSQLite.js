/* Stand-in for @op-engineering/op-sqlite, whose native code cannot run with
 * Node: implements what LocalDatabase uses over sql.js, the real SQLite
 * compiled to WebAssembly. To use in a test file with:
 *
 *   jest.mock('@op-engineering/op-sqlite', () =>
 *     require('../test-utils/FakeSQLite'),
 *   );
 *   beforeAll(() => FakeSQLite.load());
 */

import initSqlJs from 'sql.js';

export const IOS_DOCUMENT_PATH = '/documents';
export const ANDROID_FILES_PATH = '/files';

let SQL = null;

// The files by path: a sql.js database, or bytes (e.g. a corrupted file). They
// are kept when the connections are closed.
export const files = new Map();

// Requests executed since the last reset
export const requests = [];

// Set to a function (sql => ...) throwing an error to make requests fail
export const failure = {check: null};

export async function load() {
  SQL = SQL ?? (await initSqlJs());
}

export function reset() {
  files.clear();
  requests.length = 0;
  failure.check = null;
}

export function open({name, location = '/databases', failOnCreate = false}) {
  const path = location + '/' + name;
  if (!files.has(path)) {
    if (failOnCreate) {
      throw new Error('unable to open database file');
    }
    files.set(path, new SQL.Database());
  } else if (files.get(path) instanceof Uint8Array) {
    // As with a real file, the content is only read by the first request
    files.set(path, new SQL.Database(files.get(path)));
  }
  let database = files.get(path);

  const executeSync = (sql, params = []) => {
    if (!database) {
      throw new Error('database is closed');
    }
    requests.push(sql);
    failure.check?.(sql);
    const statement = database.prepare(sql);
    try {
      statement.bind(params);
      const rows = [];
      while (statement.step()) {
        rows.push(statement.getAsObject());
      }
      return {rows, rowsAffected: database.getRowsModified()};
    } finally {
      statement.free();
    }
  };

  return {
    executeSync,
    execute: async (sql, params) => executeSync(sql, params),
    close: () => {
      database = null;
    },
    delete: () => {
      database = null;
      files.delete(path);
    },
  };
}
