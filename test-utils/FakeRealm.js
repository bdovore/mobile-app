/* Minimal in-memory stand-in for a Realm database, implementing only what the
 * app's CollectionManager uses (write, create with update mode, objects,
 * filtered with simple queries, objectForPrimaryKey, delete, deleteAll).
 * The real Realm library cannot run under the react-native jest preset.
 */

class FakeResults extends Array {
  // Supports queries made of "FIELD == $n", "FIELD CONTAINS[c] $n" and
  // "FIELD > value" terms joined with && or || (no parentheses).
  filtered(query, ...args) {
    const evalTerm = (obj, term) => {
      const m = term.trim().match(/^(\w+)\s*(==|!=|>|<|CONTAINS\[c\])\s*(.+)$/);
      if (!m) {
        throw new Error('Unsupported query term: ' + term);
      }
      const [, field, op, rawValue] = m;
      const value = rawValue.startsWith('$')
        ? args[parseInt(rawValue.slice(1), 10)]
        : JSON.parse(rawValue);
      const fieldValue = obj[field];
      switch (op) {
        case '==':
          return fieldValue == value;
        case '!=':
          return fieldValue != value;
        case '>':
          return fieldValue > value;
        case '<':
          return fieldValue < value;
        default:
          return String(fieldValue ?? '')
            .toLowerCase()
            .includes(String(value).toLowerCase());
      }
    };
    const match = obj =>
      query
        .split('||')
        .some(orPart => orPart.split('&&').every(term => evalTerm(obj, term)));
    return FakeResults.from(this.filter(match));
  }
}

export class FakeRealm {
  constructor(primaryKeys) {
    this.primaryKeys = primaryKeys; // { tableName: primaryKeyName }
    this.tables = {};
    Object.keys(primaryKeys).forEach(name => {
      this.tables[name] = new Map();
    });
    this.inWrite = false;
  }

  write(fn) {
    if (this.inWrite) {
      throw new Error('The Realm is already in a write transaction');
    }
    this.inWrite = true;
    try {
      return fn();
    } finally {
      this.inWrite = false;
    }
  }

  checkWrite() {
    if (!this.inWrite) {
      throw new Error(
        'Cannot modify managed objects outside of a write transaction.',
      );
    }
  }

  create(name, values, updateMode = 'never') {
    this.checkWrite();
    const pk = this.primaryKeys[name];
    const key = values[pk];
    if (key === undefined || key === null) {
      throw new Error('Missing primary key ' + pk + ' for ' + name);
    }
    const table = this.tables[name];
    const existing = table.get(key);
    if (existing) {
      if (updateMode === 'never') {
        throw new Error(
          "Attempting to create an object of type '" +
            name +
            "' with an existing primary key value '" +
            key +
            "'.",
        );
      }
      Object.assign(existing, values);
      return existing;
    }
    const obj = {...values};
    table.set(key, obj);
    return obj;
  }

  objects(name) {
    return FakeResults.from(this.tables[name].values());
  }

  objectForPrimaryKey(name, key) {
    return this.tables[name].get(key) ?? null;
  }

  delete(objects) {
    this.checkWrite();
    const list = Array.isArray(objects) ? objects : [objects];
    list.forEach(obj => {
      Object.entries(this.tables).forEach(([name, table]) => {
        const key = obj[this.primaryKeys[name]];
        if (table.get(key) === obj) {
          table.delete(key);
        }
      });
    });
  }

  deleteAll() {
    this.checkWrite();
    Object.values(this.tables).forEach(table => table.clear());
  }
}
