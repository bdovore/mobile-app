/* Integration tests of the server behaviours the app relies on (opt-in, hits
 * www.bdovore.com): BDOVORE_E2E=1 npx jest ServerContracts
 *
 * Always uses the test account react / reacttest. It logs in only once (the
 * server rate-limits logins) and restores what it changes.
 *
 * - The wishlist is fetched page by page: its total (nbTotal) must count the
 *   wishlist only, and the pages must cover the whole wishlist.
 * - A rating is sent as an integer note from 1 to 10, and a note of 0 removes
 *   it.
 * - The dates of the server are in French local time, like the dates made by
 *   the app (Helpers.getNowDateString).
 */

const E2E = process.env.BDOVORE_E2E === '1';
const BASE_URL = 'https://www.bdovore.com';
const TEST_LOGIN = 'react';
const TEST_PASSWD = 'reacttest';
// An album the test account neither owns nor rates (Stand still stay silent T1)
const RATED_TOME = 283832;
// Some routes (e.g. /Albumcomment) only answer the user agent of the app
const USER_AGENT = 'bdovore android v0.1';

(E2E ? describe : describe.skip)('bdovore.com (react account)', () => {
  jest.setTimeout(60000);
  const realFetch = global.fetch;
  let token;

  const get = async (path, params = {}) => {
    const query = Object.entries({API_TOKEN: token, ...params})
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('&');
    const resp = await realFetch(`${BASE_URL}${path}?${query}`, {
      headers: {'User-Agent': USER_AGENT},
    });
    expect(resp.status).toBe(200);
    return resp;
  };
  const getJSON = async (path, params) => (await get(path, params)).json();

  const userAlbums = params =>
    getJSON('/getjson', {data: 'Useralbum', mode: 2, ...params});

  beforeAll(async () => {
    const resp = await realFetch(`${BASE_URL}/auth/gettoken`, {
      method: 'POST',
      headers: {
        'User-Agent': USER_AGENT,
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

  it('gives the total of the wishlist only, and pages covering it', async () => {
    const all = await userAlbums({flg_achat: 'O', page: 1, length: 1000});
    const collection = await userAlbums({page: 1, length: 1});
    const wishes = all.data.map(album => album.ID_EDITION);
    expect(wishes.length).toBeGreaterThan(10);
    expect(parseInt(all.nbTotal, 10)).toBe(wishes.length);
    expect(parseInt(collection.nbTotal, 10)).not.toBe(wishes.length);

    // Small pages, as the app does with pages of 1000.
    // Fails as of 2026-12: the server sorts the albums by NOM_SERIE only, so
    // the albums of a serie may come in another order from one page to the
    // next (some albums twice, others never). A tie-breaker (e.g. id_edition)
    // is needed in Getjson.php (Useralbum).
    const pageLength = 7;
    const nbPages = Math.ceil(wishes.length / pageLength);
    const paged = [];
    for (let page = 1; page <= nbPages; page++) {
      const result = await userAlbums({
        flg_achat: 'O',
        page,
        length: pageLength,
      });
      expect(parseInt(result.nbTotal, 10)).toBe(wishes.length);
      paged.push(...result.data.map(album => album.ID_EDITION));
    }
    expect(paged.sort()).toEqual([...wishes].sort());
  });

  it('saves an integer note, dated in French local time, and removes it with 0', async () => {
    // A removed review is kept by the server with a note of 0
    const userReview = async () =>
      (await getJSON('/Albumcomment', {all: 1, id_tome: RATED_TOME})).find(
        review =>
          review.username?.toLowerCase() === TEST_LOGIN &&
          parseInt(review.NOTE, 10) > 0,
      );
    expect(await userReview()).toBeUndefined();

    // Local time of the server, as the app formats it ('YYYY-MM-DD HH:MM:SS')
    const parisNow = () =>
      new Date().toLocaleString('sv-SE', {timeZone: 'Europe/Paris'});
    const before = parisNow();
    try {
      await get('/albumcomment/writecomment', {
        id_tome: RATED_TOME,
        note: 7,
        comment: 'Test automatique',
      });
      const review = await userReview();
      expect(review).toBeDefined();
      expect(parseInt(review.NOTE, 10)).toBe(7);
      // The date of the review is the French local time (within a minute)
      const minutes = s =>
        new Date(s.replace(' ', 'T') + 'Z').getTime() / 60000;
      expect(review.DTE_POST >= before.substring(0, 16)).toBe(true);
      expect(
        Math.abs(minutes(review.DTE_POST) - minutes(parisNow())),
      ).toBeLessThan(2);
    } finally {
      await get('/albumcomment/writecomment', {
        id_tome: RATED_TOME,
        note: 0,
        comment: '',
      });
    }
    expect(await userReview()).toBeUndefined();
  });
});
