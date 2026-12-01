/* Tests of the list helpers (Helpers).
 */

const Helpers = require('../api/Helpers');

// Stand-in for a Realm object: reading a field of a deleted object throws
const realmObject = (fields) => {
  let deleted = false;
  const obj = { isValid: () => !deleted, delete: () => { deleted = true; } };
  Object.keys(fields).forEach(key => Object.defineProperty(obj, key, {
    enumerable: true,
    get: () => {
      if (deleted) {
        throw new Error('Accessing object which has been invalidated or deleted');
      }
      return fields[key];
    },
  }));
  return obj;
};

describe('search filters', () => {
  it('skips the albums deleted from the database meanwhile', () => {
    const kept = realmObject({ TITRE_TOME: 'Le Lotus bleu', NOM_SERIE: 'Tintin' });
    const removed = realmObject({ TITRE_TOME: 'Tintin au Tibet', NOM_SERIE: 'Tintin' });
    removed.delete();

    expect(Helpers.filterAlbumsWithSearchKeywords([kept, removed], 'tintin')).toEqual([kept]);
  });

  it('skips the series deleted from the database meanwhile', () => {
    const kept = realmObject({ NOM_SERIE: 'Tintin' });
    const removed = realmObject({ NOM_SERIE: 'Tintin (fac-similé)' });
    removed.delete();

    expect(Helpers.filterSeriesWithSearchKeywords([kept, removed], 'tintin')).toEqual([kept]);
  });

  it('accepts a list that is not loaded yet', () => {
    expect(Helpers.filterAlbumsWithSearchKeywords(null, 'tintin')).toBeNull();
    expect(Helpers.filterSeriesWithSearchKeywords(null, 'tintin')).toBeNull();
  });
});
