/* Tests of the list helpers (Helpers).
 */

jest.mock('react-native-toast-message', () => ({show: jest.fn()}));

const Toast = require('react-native-toast-message');
const Helpers = require('../api/Helpers');

describe('opening a fetched item', () => {
  const navigation = {push: jest.fn()};
  beforeEach(() => jest.clearAllMocks());

  it('opens the screen of the item fetched', () => {
    expect(
      Helpers.openFetchedItem(navigation, 'Serie', {
        error: '',
        items: [{ID_SERIE: 1}],
      }),
    ).toBe(true);
    expect(navigation.push).toHaveBeenCalledWith('Serie', {
      item: {ID_SERIE: 1},
    });
  });

  it('tells that the item is unavailable instead of opening an empty screen', () => {
    expect(
      Helpers.openFetchedItem(navigation, 'Serie', {error: '', items: []}),
    ).toBe(false);
    expect(
      Helpers.openFetchedItem(
        navigation,
        'Auteur',
        {error: 'Erreur', items: []},
        'author',
      ),
    ).toBe(false);
    expect(navigation.push).not.toHaveBeenCalled();
    expect(Toast.show).toHaveBeenCalledTimes(2);
  });

  it('formats an author without name', () => {
    expect(Helpers.reverseAuteurName(undefined)).toBe('');
    expect(Helpers.reverseAuteurName('Hergé')).toBe('Hergé');
    expect(Helpers.reverseAuteurName('Remi, Georges')).toBe('Georges Remi');
  });
});

// Stand-in for a Realm object: reading a field of a deleted object throws
const realmObject = fields => {
  let deleted = false;
  const obj = {
    isValid: () => !deleted,
    delete: () => {
      deleted = true;
    },
  };
  Object.keys(fields).forEach(key =>
    Object.defineProperty(obj, key, {
      enumerable: true,
      get: () => {
        if (deleted) {
          throw new Error(
            'Accessing object which has been invalidated or deleted',
          );
        }
        return fields[key];
      },
    }),
  );
  return obj;
};

describe('search filters', () => {
  it('skips the albums deleted from the database meanwhile', () => {
    const kept = realmObject({
      TITRE_TOME: 'Le Lotus bleu',
      NOM_SERIE: 'Tintin',
    });
    const removed = realmObject({
      TITRE_TOME: 'Tintin au Tibet',
      NOM_SERIE: 'Tintin',
    });
    removed.delete();

    expect(
      Helpers.filterAlbumsWithSearchKeywords([kept, removed], 'tintin'),
    ).toEqual([kept]);
  });

  it('skips the series deleted from the database meanwhile', () => {
    const kept = realmObject({NOM_SERIE: 'Tintin'});
    const removed = realmObject({NOM_SERIE: 'Tintin (fac-similé)'});
    removed.delete();

    expect(
      Helpers.filterSeriesWithSearchKeywords([kept, removed], 'tintin'),
    ).toEqual([kept]);
  });

  it('accepts a list that is not loaded yet', () => {
    expect(Helpers.filterAlbumsWithSearchKeywords(null, 'tintin')).toBeNull();
    expect(Helpers.filterSeriesWithSearchKeywords(null, 'tintin')).toBeNull();
  });
});
