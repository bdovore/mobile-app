/* Copyright 2021-2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
 *
 * Redistribution and use in source and binary forms, with or without modification,
 * are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software without
 *    specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
 * ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

/* Local copy of the collection, saved in a SQLite file.
 *
 * The screens read the collection synchronously and go through all of it (sort,
 * filters, statistics): it is loaded in memory when the database is opened, and
 * SQLite only makes it persistent. Each entry is a row holding its primary key
 * and its fields in JSON, so that adding a field needs no migration.
 *
 * The entries returned are live objects: their fields can be changed, but only
 * within write(), which saves them. If anything fails there, both the memory
 * and the file get back their previous state.
 */

import {Platform} from 'react-native';
import * as SQLite from '@op-engineering/op-sqlite';

const DATABASE_NAME = 'bdovore.sqlite';
const DATABASE_VERSION = 1;

// Converts a value to the type of its field ('int', 'string', with a trailing
// '?' if the field is optional)
function toFieldValue(name, type, value) {
  if (value === null || value === undefined) {
    if (!type.endsWith('?')) {
      throw new Error('Missing value for the field ' + name);
    }
    return null;
  }
  if (type.startsWith('int')) {
    const number = Math.trunc(Number(value));
    if (!Number.isFinite(number)) {
      throw new Error('Invalid value for the field ' + name + ': ' + value);
    }
    return number;
  }
  return String(value);
}

class Table {
  constructor(database, {name, primaryKey, properties}) {
    this.database = database;
    this.name = name;
    this.primaryKey = primaryKey;
    this.properties = properties;
    // By primary key: {fields, object}, 'object' being the entry given to the
    // app, and 'fields' its content, faster to read
    this.entries = new Map();
    this.emptyFields = {};
    Object.keys(properties).forEach(key => (this.emptyFields[key] = null));

    const table = this;
    // Not enumerable among the fields, as inherited
    this.prototype = {
      // False once the entry has been deleted from the database
      isValid() {
        return table.entries.get(this[primaryKey])?.object === this;
      },
    };
    this.handler = {
      set: (fields, key, value) => {
        table.setFields(fields, {[key]: value});
        return true;
      },
    };
  }

  // Adds an entry in memory only
  add(values) {
    const fields = Object.assign(
      Object.create(this.prototype),
      this.emptyFields,
      values,
    );
    const entry = {fields, object: new Proxy(fields, this.handler)};
    this.entries.set(fields[this.primaryKey], entry);
    return entry;
  }

  // Changes the fields of an existing entry
  setFields(fields, values) {
    const transaction = this.database.checkWrite();
    const key = fields[this.primaryKey];
    if (this.entries.get(key)?.fields !== fields) {
      throw new Error('This entry has been deleted from ' + this.name);
    }
    const changes = this.convert(values);
    if (this.primaryKey in changes && changes[this.primaryKey] !== key) {
      throw new Error('The primary key of an entry cannot be changed');
    }
    const changed = Object.keys(changes).some(
      name => changes[name] !== fields[name],
    );
    if (!changed) {
      return;
    }
    if (!transaction.previousFields.has(fields)) {
      transaction.previousFields.set(fields, {...fields});
    }
    Object.assign(fields, changes);
    transaction.changedKeys.get(this).add(key);
  }

  convert(values) {
    const converted = {};
    for (const [name, value] of Object.entries(values)) {
      if (!(name in this.properties)) {
        throw new Error('Unknown field ' + name + ' in ' + this.name);
      }
      converted[name] = toFieldValue(name, this.properties[name], value);
    }
    return converted;
  }

  // To call before adding or deleting entries
  backup(transaction) {
    if (!transaction.previousEntries.has(this)) {
      transaction.previousEntries.set(this, new Map(this.entries));
    }
  }
}

export class LocalDatabase {
  // sqlite: open op-sqlite connection; schemas: [{name, primaryKey, properties}]
  constructor(sqlite, schemas) {
    this.sqlite = sqlite;
    this.tables = {};
    schemas.forEach(schema => {
      this.tables[schema.name] = new Table(this, schema);
    });
    this.transaction = null;
    // True if the file did not exist: the collection must be downloaded
    this.isNew = false;
    // Keys of the entries changed by the app since trackChanges(), by table
    this.trackedChanges = null;
  }

  // From now on, remembers the entries changed by the app (see hasChanged)
  trackChanges() {
    this.trackedChanges = new Map(
      Object.keys(this.tables).map(name => [name, new Set()]),
    );
  }

  stopTrackingChanges() {
    this.trackedChanges = null;
  }

  // Marks an entry as changed, if the changes are tracked
  markChanged(name, key) {
    this.trackedChanges?.get(name).add(key);
  }

  // True if the entry was added, changed or deleted while tracking the changes
  hasChanged(name, key) {
    return this.trackedChanges?.get(name).has(key) ?? false;
  }

  async load() {
    // The first request reads the file: it fails here if it is corrupted
    const {rows} = await this.sqlite.execute('PRAGMA user_version');
    const version = rows[0].user_version;
    if (version !== 0 && version !== DATABASE_VERSION) {
      throw new Error('Unknown version of the database: ' + version);
    }
    // Faster writes. After a power failure, the last ones may be lost, but
    // the file is never corrupted.
    this.sqlite.executeSync('PRAGMA journal_mode = WAL');
    this.sqlite.executeSync('PRAGMA synchronous = NORMAL');

    if (version === 0) {
      this.runTransaction(() => {
        Object.keys(this.tables).forEach(name =>
          this.sqlite.executeSync(
            `CREATE TABLE ${name} (id INTEGER PRIMARY KEY, data TEXT NOT NULL)`,
          ),
        );
        this.sqlite.executeSync(`PRAGMA user_version = ${DATABASE_VERSION}`);
      });
      this.isNew = true;
      return;
    }
    for (const table of Object.values(this.tables)) {
      const result = await this.sqlite.execute(
        `SELECT data FROM ${table.name} ORDER BY id`,
      );
      result.rows.forEach(row => table.add(JSON.parse(row.data)));
    }
  }

  close() {
    this.sqlite.close();
  }

  // Entries of a table, only the ones accepted by 'filter' if given. Returns a
  // new array: it does not change with the database, unlike the entries.
  objects(name, filter = null) {
    const objects = [];
    this.tables[name].entries.forEach(({fields, object}) => {
      if (!filter || filter(fields)) {
        objects.push(object);
      }
    });
    return objects;
  }

  objectForPrimaryKey(name, key) {
    return this.tables[name].entries.get(key)?.object ?? null;
  }

  // Runs the changes made by 'callback' (synchronous) in a transaction.
  // 'tracked' is false for the entries received from the server, which are not
  // changes made by the app (see trackChanges).
  write(callback, {tracked = true} = {}) {
    if (this.transaction) {
      throw new Error('The database is already in a write transaction');
    }
    const tables = Object.values(this.tables);
    const transaction = {
      cleared: false,
      changedKeys: new Map(tables.map(table => [table, new Set()])),
      previousFields: new Map(),
      previousEntries: new Map(),
    };
    this.transaction = transaction;
    try {
      const result = callback();
      this.save(transaction);
      if (tracked) {
        transaction.changedKeys.forEach((keys, {name}) =>
          keys.forEach(key => this.markChanged(name, key)),
        );
      }
      return result;
    } catch (error) {
      transaction.previousEntries.forEach((entries, table) => {
        table.entries = entries;
      });
      transaction.previousFields.forEach((previous, fields) => {
        Object.assign(fields, previous);
      });
      throw error;
    } finally {
      this.transaction = null;
    }
  }

  // Adds an entry, or updates the given fields if it already exists
  put(name, values) {
    const transaction = this.checkWrite();
    const table = this.tables[name];
    const key = toFieldValue(table.primaryKey, 'int', values[table.primaryKey]);
    const existing = table.entries.get(key);
    if (existing) {
      table.setFields(existing.fields, values);
      return existing.object;
    }
    const fields = table.convert(values);
    // The mandatory fields must be given
    for (const [field, type] of Object.entries(table.properties)) {
      if (!(field in fields)) {
        toFieldValue(field, type, null);
      }
    }
    table.backup(transaction);
    transaction.changedKeys.get(table).add(key);
    return table.add(fields).object;
  }

  // Deletes an entry or an array of entries
  delete(objects) {
    const transaction = this.checkWrite();
    [].concat(objects).forEach(object => {
      const table = Object.values(this.tables).find(
        ({entries, primaryKey}) =>
          entries.get(object[primaryKey])?.object === object,
      );
      if (table) {
        const key = object[table.primaryKey];
        table.backup(transaction);
        table.entries.delete(key);
        transaction.changedKeys.get(table).add(key);
      }
    });
  }

  deleteAll() {
    const transaction = this.checkWrite();
    transaction.cleared = true;
    Object.values(this.tables).forEach(table => {
      table.backup(transaction);
      table.entries = new Map();
      transaction.changedKeys.get(table).clear();
    });
  }

  checkWrite() {
    if (!this.transaction) {
      throw new Error('The database can only be changed within write()');
    }
    return this.transaction;
  }

  // Saves the changes of a transaction in the file
  save({cleared, changedKeys}) {
    const changed = [...changedKeys].filter(([, keys]) => keys.size > 0);
    if (!cleared && changed.length === 0) {
      return;
    }
    this.runTransaction(() => {
      if (cleared) {
        Object.keys(this.tables).forEach(name =>
          this.sqlite.executeSync(`DELETE FROM ${name}`),
        );
      }
      changed.forEach(([table, keys]) =>
        keys.forEach(key => {
          const entry = table.entries.get(key);
          if (entry) {
            this.sqlite.executeSync(
              `INSERT OR REPLACE INTO ${table.name} (id, data) VALUES (?, ?)`,
              [key, JSON.stringify(entry.fields)],
            );
          } else {
            this.sqlite.executeSync(`DELETE FROM ${table.name} WHERE id = ?`, [
              key,
            ]);
          }
        }),
      );
    });
  }

  runTransaction(callback) {
    this.sqlite.executeSync('BEGIN');
    try {
      callback();
      this.sqlite.executeSync('COMMIT');
    } catch (error) {
      try {
        this.sqlite.executeSync('ROLLBACK');
      } catch (rollbackError) {
        // SQLite has already cancelled the transaction (e.g. disk full)
        console.debug(rollbackError);
      }
      throw error;
    }
  }
}

export async function openLocalDatabase(schemas) {
  const sqlite = SQLite.open({name: DATABASE_NAME});
  try {
    const database = new LocalDatabase(sqlite, schemas);
    await database.load();
    return database;
  } catch (error) {
    sqlite.close();
    throw error;
  }
}

// The database must not be open
export function deleteLocalDatabase() {
  SQLite.open({name: DATABASE_NAME}).delete();
}

// Up to version 3.1.0, the collection was in a Realm database: its file, which
// may weigh tens of megabytes, is now useless. SQLite is only used here to
// delete it (a file is not read when opened).
export function deleteRealmDatabase() {
  try {
    SQLite.open({
      name: 'default.realm',
      location:
        Platform.OS === 'ios'
          ? SQLite.IOS_DOCUMENT_PATH
          : SQLite.ANDROID_FILES_PATH,
      failOnCreate: true,
    }).delete();
  } catch (error) {
    // No such file: the app was not installed before
  }
}
