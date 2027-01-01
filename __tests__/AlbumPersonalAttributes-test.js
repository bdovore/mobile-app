/* Tests for the personal attributes of an album (album screen): purchase date,
 * price (cote), markers (Lu, Prêt, Ed. Num., Cadeau, Dédicace, E.O.), borrower
 * and private memo.
 *
 * - Unit tests: date/price conversion helpers and the parameters sent to the
 *   server by CollectionManager.
 * - Integration test (opt-in, hits www.bdovore.com): BDOVORE_E2E=1 npx jest AlbumPersonalAttributes
 *   Always uses the test account react / reacttest. It logs in only once
 *   (the server rate-limits logins) and restores the album values at the end.
 */

jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../styles/CommonStyles', () => ({CommonStyles: {}}));
jest.mock('../api/APIManager', () => ({
  updateAlbumInCollection: jest.fn(),
}));

import * as Helpers from '../api/Helpers';
import * as APIManager from '../api/APIManager';
import CollectionManager from '../api/CollectionManager';
import {CopyDetailParams, getCopyDetailParams} from '../api/CopyDetails';

describe('purchase date helpers', () => {
  it('converts between ISO strings and local dates', () => {
    const date = Helpers.isoToDate('2022-07-16');
    expect(date.getFullYear()).toBe(2022);
    expect(date.getMonth()).toBe(6);
    expect(date.getDate()).toBe(16);
    expect(Helpers.dateToISO(date)).toBe('2022-07-16');
    // Server dates carry a time part
    expect(Helpers.dateToISO(Helpers.isoToDate('2021-01-05 14:32:10'))).toBe(
      '2021-01-05',
    );
    expect(Helpers.convertDate('2022-07-16')).toBe('16/07/2022');
  });

  it('falls back to today for missing or invalid dates', () => {
    const today = Helpers.dateToISO(new Date());
    expect(Helpers.dateToISO(Helpers.isoToDate(''))).toBe(today);
    expect(Helpers.dateToISO(Helpers.isoToDate(null))).toBe(today);
    expect(Helpers.dateToISO(Helpers.isoToDate('n/a'))).toBe(today);
  });
});

describe('authors by role', () => {
  it('groups the authors of an album by role', () => {
    const album = {
      scpseudo: 'Pécau, Jean-Pierre',
      ID_SCENAR: 1,
      scapseudo: 'Aucun',
      ID_SCENAR_ALT: 0,
      depseudo: 'Gibelin, Christophe',
      ID_DESSIN: 2,
      deapseudo: null,
      copseudo: 'Indéterminé',
      ID_COLOR: 3,
      coapseudo: '<N/A>',
    };
    expect(Helpers.getAlbumAuthorsByRole(album)).toEqual([
      {
        label: 'Scénario',
        roles: ['scenario'],
        authors: [{name: 'Pécau, Jean-Pierre', id: 1}],
      },
      {
        label: 'Dessin',
        roles: ['dessin'],
        authors: [{name: 'Gibelin, Christophe', id: 2}],
      },
      // 'Indéterminé' colorist: no 'Couleurs' row
    ]);
    expect(Helpers.isPlaceholderAuthor('Indéterminé')).toBe(true);
    expect(Helpers.isPlaceholderAuthor('Collectif')).toBe(true);
    expect(Helpers.isPlaceholderAuthor('Gibelin, Christophe')).toBe(false);
  });

  it('merges roles held by the same authors', () => {
    const album = {
      scpseudo: 'Hergé',
      ID_SCENAR: 1,
      depseudo: 'Hergé',
      ID_DESSIN: 1,
      copseudo: '<n&b>',
      ID_COLOR: 0,
    };
    expect(Helpers.getAlbumAuthorsByRole(album)).toEqual([
      {
        label: 'Scénario & dessin',
        roles: ['scenario', 'dessin'],
        authors: [{name: 'Hergé', id: 1}],
      },
    ]);
    expect(
      Helpers.getAlbumAuthorsByRole({...album, copseudo: 'Hergé', ID_COLOR: 1}),
    ).toEqual([
      {
        label: 'Scénario, dessin & couleurs',
        roles: ['scenario', 'dessin', 'couleurs'],
        authors: [{name: 'Hergé', id: 1}],
      },
    ]);
  });
});

describe('price helpers', () => {
  it('formats server prices for display', () => {
    expect(Helpers.priceToString('12.5')).toBe('12,50');
    expect(Helpers.priceToString('12')).toBe('12,00');
    expect(Helpers.priceToString('0.00')).toBe('');
    expect(Helpers.priceToString('')).toBe('');
    expect(Helpers.priceToString(null)).toBe('');
  });

  it('parses user prices to the server format', () => {
    expect(Helpers.parsePrice('12,5')).toBe('12.50');
    expect(Helpers.parsePrice('12.50 €')).toBe('12.50');
    expect(Helpers.parsePrice(' 7 ')).toBe('7.00');
    expect(Helpers.parsePrice('')).toBe('');
    expect(Helpers.parsePrice('0')).toBe('');
    expect(Helpers.parsePrice('abc')).toBeNull();
    expect(Helpers.parsePrice('1.234')).toBeNull();
    expect(Helpers.parsePrice('-3')).toBeNull();
  });
});

describe('CollectionManager purchase date / price', () => {
  let album;

  beforeEach(() => {
    APIManager.updateAlbumInCollection.mockReset();
    APIManager.updateAlbumInCollection.mockImplementation((id, cb) =>
      cb({error: ''}),
    );
    album = {
      ID_TOME: 424304,
      ID_EDITION: 447353,
      DATE_ACHAT: '2026-09-09 10:00:00',
      cote: '12.00',
      NOM_PRET: 'Paul',
      EMAIL_PRET: 'paul@example.com',
    };
    global.verbose = false;
    global.db = {
      write: fn => fn(),
      objectForPrimaryKey: () => album,
    };
  });

  const sentParams = () => APIManager.updateAlbumInCollection.mock.calls[0][2];

  it('sends the purchase date and the price to the server', () => {
    const callback = jest.fn();
    CollectionManager.setAlbumPurchaseDate(album, '2026-09-16', callback);

    expect(album.DATE_ACHAT).toBe('2026-09-16');
    expect(APIManager.updateAlbumInCollection).toHaveBeenCalledTimes(1);
    expect(APIManager.updateAlbumInCollection.mock.calls[0][0]).toBe(424304);
    expect(sentParams()).toMatchObject({
      id_edition: 447353,
      date_achat: '2026-09-16',
      cote: '12.00',
      // lowercase names expected by the server
      nom_pret: 'Paul',
      email_pret: 'paul@example.com',
    });
    expect(callback).toHaveBeenCalledWith({error: ''});

    APIManager.updateAlbumInCollection.mockClear();
    CollectionManager.setAlbumPrice(album, '15.90');
    expect(album.cote).toBe('15.90');
    expect(sentParams()).toMatchObject({
      cote: '15.90',
      date_achat: '2026-09-16',
    });
  });

  it('keeps the purchase date when updating another attribute', () => {
    CollectionManager.setAlbumComment(album, 'Très bon état');
    // Without date_achat the server would reset the purchase date
    expect(sentParams().date_achat).toBe('2026-09-09');
  });

  it('never sends undefined values', () => {
    album = {ID_TOME: 1, ID_EDITION: 2};
    CollectionManager.setAlbumComment(album, 'memo');
    const params = sentParams();
    for (const key of Object.keys(params)) {
      expect(params[key]).not.toBeUndefined();
      expect(String(params[key])).not.toBe('undefined');
    }
    expect(params).not.toHaveProperty('date_achat');
  });

  // Markers of the album screen: setter -> field / server parameter
  const FLAGS = [
    ['Lu', 'setAlbumReadFlag', 'FLG_LU', 'flg_lu'],
    ['Prêt', 'setAlbumLendFlag', 'FLG_PRET', 'flg_pret'],
    ['Ed. Num.', 'setAlbumNumEdFlag', 'FLG_NUM', 'flg_num'],
    ['Cadeau', 'setAlbumGiftFlag', 'FLG_CADEAU', 'flg_cadeau'],
    ['Dédicace', 'setAlbumDedicaceFlag', 'FLG_DEDICACE', 'flg_dedicace'],
    ['E.O.', 'setAlbumHeadPrintFlag', 'FLG_TETE', 'flg_tete'],
  ];

  it.each(FLAGS)(
    'sends the "%s" flag to the server',
    (label, setter, field, param) => {
      CollectionManager[setter](album, true);
      expect(album[field]).toBe('O');
      expect(sentParams()[param]).toBe('O');
      // Other attributes are kept
      expect(sentParams()).toMatchObject({
        date_achat: '2026-09-09',
        cote: '12.00',
      });

      APIManager.updateAlbumInCollection.mockClear();
      CollectionManager[setter](album, false);
      expect(album[field]).toBe('N');
      expect(sentParams()[param]).toBe('N');
    },
  );

  it.each(FLAGS)(
    'restores the "%s" flag when the server fails',
    (label, setter, field) => {
      album[field] = 'N';
      APIManager.updateAlbumInCollection.mockImplementation((id, cb) =>
        cb({error: 'boom'}),
      );
      CollectionManager[setter](album, true);
      expect(album[field]).toBe('N');
    },
  );

  it('clears the borrower when the album is no more lent', () => {
    album.FLG_PRET = 'O';
    CollectionManager.setAlbumLendFlag(album, false);
    expect(album.NOM_PRET).toBe('');
    expect(album.EMAIL_PRET).toBe('');
  });

  it('sends the private memo to the server', () => {
    const memo = 'Très bon état & dédicacé\n2e ligne';
    CollectionManager.setAlbumComment(album, memo);
    expect(album.comment).toBe(memo);
    expect(sentParams().comment).toBe(memo);
  });

  it('restores the previous value when the server fails', () => {
    APIManager.updateAlbumInCollection.mockImplementation((id, cb) =>
      cb({error: 'boom'}),
    );
    CollectionManager.setAlbumPurchaseDate(album, '2020-01-01');
    expect(album.DATE_ACHAT).toBe('2026-09-09 10:00:00');
    CollectionManager.setAlbumPrice(album, '99.00');
    expect(album.cote).toBe('12.00');
  });
});

// ---------------------------------------------------------------------------
// Integration test against the real server (opt-in)

const E2E = process.env.BDOVORE_E2E === '1';
const BASE_URL = 'https://www.bdovore.com';
const TEST_LOGIN = 'react';
const TEST_PASSWD = 'reacttest';

(E2E ? describe : describe.skip)(
  'album personal attributes on bdovore.com (react account)',
  () => {
    jest.setTimeout(30000);
    const realFetch = global.fetch;
    let token;

    const getJSON = async url => {
      const resp = await realFetch(url, {
        headers: {'User-Agent': 'bdovore test'},
      });
      expect(resp.status).toBe(200);
      return resp.json();
    };

    const fetchUserAlbums = async () =>
      (
        await getJSON(
          `${BASE_URL}/getjson?data=Useralbum&API_TOKEN=${encodeURIComponent(
            token,
          )}&mode=2&page=1&length=1000`,
        )
      ).data;

    const majCollection = params => {
      const query = Object.entries({
        API_TOKEN: token,
        api_version: 2,
        ...params,
      })
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('&');
      return getJSON(`${BASE_URL}/macollection/majcollection?${query}`);
    };

    const albumParams = (album, overrides) => ({
      id_tome: album.ID_TOME,
      id_edition: album.ID_EDITION,
      flg_achat: 'N',
      flg_cadeau: album.FLG_CADEAU ?? 'N',
      flg_dedicace: album.FLG_DEDICACE ?? 'N',
      flg_lu: album.FLG_LU ?? 'N',
      flg_num: album.FLG_NUM ?? 'N',
      flg_pret: album.FLG_PRET ?? 'N',
      flg_tete: album.FLG_TETE ?? 'N',
      comment: album.comment ?? '',
      cote: album.cote ?? '',
      nom_pret: album.NOM_PRET ?? '',
      email_pret: album.EMAIL_PRET ?? '',
      date_achat: (album.DATE_ACHAT ?? '').substring(0, 10),
      ...overrides,
    });

    beforeAll(async () => {
      const resp = await realFetch(`${BASE_URL}/auth/gettoken`, {
        method: 'POST',
        headers: {
          'User-Agent': 'bdovore test',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: `user_login=${TEST_LOGIN}&user_password=${TEST_PASSWD}`,
      });
      const json = await resp.json();
      if (json.Error) {
        throw new Error('Login failed for the test account: ' + json.Error);
      }
      token = json.Token;
    });

    // Server field -> majcollection parameter, for the album screen markers
    const FLAG_FIELDS = {
      FLG_LU: 'flg_lu', // Lu
      FLG_PRET: 'flg_pret', // Prêt
      FLG_NUM: 'flg_num', // Ed. Num.
      FLG_CADEAU: 'flg_cadeau', // Cadeau
      FLG_DEDICACE: 'flg_dedicace', // Dédicace
      FLG_TETE: 'flg_tete', // E.O.
    };

    const allFlags = value =>
      Object.fromEntries(
        Object.values(FLAG_FIELDS).map(param => [param, value]),
      );

    const fetchAlbum = async edition =>
      (await fetchUserAlbums()).find(a => a.ID_EDITION == edition);

    it('saves and reads back all the personal attributes of an album', async () => {
      const albums = await fetchUserAlbums();
      expect(albums.length).toBeGreaterThan(0);
      const original = albums[0];
      const memo = 'Mémo de test : très bon état & dédicacé\n2e ligne';

      try {
        // 1. Set all flags, the memo, the borrower, the purchase date and price
        let result = await majCollection(
          albumParams(original, {
            ...allFlags('O'),
            comment: memo,
            date_achat: '2020-02-29',
            cote: '23.45',
            nom_pret: 'Testeur',
            email_pret: 'testeur@example.com',
          }),
        );
        expect(result.error).toBe('');

        let updated = await fetchAlbum(original.ID_EDITION);
        for (const field of Object.keys(FLAG_FIELDS)) {
          expect([field, updated[field]]).toEqual([field, 'O']);
        }
        expect(updated.comment).toBe(memo);
        expect(updated.DATE_ACHAT.substring(0, 10)).toBe('2020-02-29');
        expect(parseFloat(updated.cote)).toBeCloseTo(23.45);
        expect(updated.NOM_PRET).toBe('Testeur');
        expect(updated.EMAIL_PRET).toBe('testeur@example.com');

        // 2. Clear all flags and the memo: other attributes must be kept
        result = await majCollection(
          albumParams(updated, {...allFlags('N'), comment: ''}),
        );
        expect(result.error).toBe('');

        updated = await fetchAlbum(original.ID_EDITION);
        for (const field of Object.keys(FLAG_FIELDS)) {
          expect([field, updated[field]]).toEqual([field, 'N']);
        }
        expect(updated.comment ?? '').toBe('');
        expect(updated.DATE_ACHAT.substring(0, 10)).toBe('2020-02-29');
        expect(parseFloat(updated.cote)).toBeCloseTo(23.45);
      } finally {
        await majCollection(albumParams(original));
      }
    });

    it('saves, keeps and clears the private details of a copy', async () => {
      const original = (await fetchUserAlbums())[0];
      const edition = original.ID_EDITION;
      // As the app does: the texts in the POST body
      const save = async details => {
        const resp = await realFetch(
          `${BASE_URL}/macollection/majcollection?api_version=2&API_TOKEN=${encodeURIComponent(
            token,
          )}`,
          {
            method: 'POST',
            headers: {
              'User-Agent': 'bdovore test',
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
              id_edition: edition,
              ...details,
            }).toString(),
          },
        );
        expect((await resp.json()).error).toBe('');
      };
      const valuesOf = album =>
        Object.fromEntries(
          Object.keys(CopyDetailParams).map(field => [
            field,
            String(album[field] ?? ''),
          ]),
        );
      // The server gives the details, even without value
      for (const field of Object.keys(CopyDetailParams)) {
        expect(original).toHaveProperty(field);
      }
      const details = {
        ETAGERE: 'Étagère de test – B3',
        ETAT: '4',
        VENDEUR: 'Bulles & Cie',
        FLG_A_VENDRE: 'O',
        FLG_TIRAGE_LIMITE: 'O',
        NUM_EXEMPLAIRE: '042',
        NB_TIRAGE: '300',
      };
      const fields = Object.keys(details);
      try {
        await save(getCopyDetailParams(details, fields));
        expect(valuesOf(await fetchAlbum(edition))).toEqual(details);

        // Kept when another attribute is changed without giving them
        const result = await majCollection(albumParams(original));
        expect(result.error).toBe('');
        expect(valuesOf(await fetchAlbum(edition))).toEqual(details);

        await save(getCopyDetailParams({}, fields));
        expect(valuesOf(await fetchAlbum(edition))).toEqual({
          ETAGERE: '',
          ETAT: '',
          VENDEUR: '',
          FLG_A_VENDRE: 'N',
          FLG_TIRAGE_LIMITE: 'N',
          NUM_EXEMPLAIRE: '',
          NB_TIRAGE: '',
        });
      } finally {
        await save(getCopyDetailParams(original, fields));
      }
    });
  },
);

describe('sort by purchase date', () => {
  it('sorts by descending date and puts albums without date last', () => {
    const albums = [
      {ID: 1, DATE_ACHAT: '2021-03-10'},
      {ID: 2, DATE_ACHAT: ''},
      {ID: 3, DATE_ACHAT: '2023-06-01 00:00:00'},
      {ID: 4},
      {ID: 5, DATE_ACHAT: '2022-01-15'},
    ];
    const sorted = Helpers.sliceSortByDate(albums, 'DATE_ACHAT');
    expect(sorted.slice(0, 3).map(a => a.ID)).toEqual([3, 5, 1]);
    expect(
      sorted
        .slice(3)
        .map(a => a.ID)
        .sort(),
    ).toEqual([2, 4]);
    // The original array is left untouched
    expect(albums.map(a => a.ID)).toEqual([1, 2, 3, 4, 5]);
  });

  it('still sorts by added date by default', () => {
    const albums = [
      {ID: 1, DATE_AJOUT: '2020-01-01 10:00:00'},
      {ID: 2, DATE_AJOUT: '2020-01-01 12:00:00'},
    ];
    expect(Helpers.sliceSortByDate(albums).map(a => a.ID)).toEqual([2, 1]);
  });
});
