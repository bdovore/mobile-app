/* Tests of the server requests (APIManager): multipage fetches.
 */

jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('../api/Helpers', () => ({
  showToast: jest.fn(),
  setAndSaveGlobal: jest.fn((name, value) => {
    global[name] = value;
  }),
  saveTimestamp: jest.fn(),
}));
jest.mock('../api/SettingsManager', () => ({
  __esModule: true,
  default: {getConnectionStatus: callback => callback()},
}));
jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(async () => {}),
  getToken: jest.fn(() => '12345-abcdef'),
  hasSession: jest.fn(() => true),
  clearSession: jest.fn(),
  AccountError: class extends Error {},
}));

const APIManager = require('../api/APIManager');

// Server mock: each request returns a promise resolved/rejected by the test
let requests;
const pageOf = url => parseInt((url.match(/[?&]page=(\d+)/) ?? [0, 0])[1], 10);
const respond = (page, body) => {
  const request = requests.find(r => r.page === page && !r.settled);
  request.settled = true;
  request.resolve({ok: true, status: 200, json: () => Promise.resolve(body)});
};
const fail = page => {
  const request = requests.find(r => r.page === page && !r.settled);
  request.settled = true;
  request.reject(new Error('Network request failed'));
};
const flush = () =>
  new Promise(resolve => jest.requireActual('timers').setImmediate(resolve));

const items = (page, n) =>
  Array.from({length: n}, (_, i) => ({id: page * 1000 + i}));

beforeEach(() => {
  require('../api/Network').resetNetworkPause();
  requests = [];
  global.fetch = jest.fn(
    (url, options) =>
      new Promise((resolve, reject) => {
        requests.push({
          url,
          signal: options?.signal,
          page: pageOf(url),
          resolve,
          reject,
          settled: false,
        });
      }),
  );
  global.token = '12345-abcdef';
  global.settingsLoaded = true;
  global.isConnected = true;
  global.forceOffline = false;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('queue of the requests', () => {
  it('sends at most 4 requests at once, the timeout starting when sent', async () => {
    jest.useFakeTimers();
    const results = [];
    for (let id = 1; id <= 6; id++) {
      APIManager.fetchSerie(id, result => results.push(result));
    }
    await flush();
    expect(global.fetch).toHaveBeenCalledTimes(4);

    // Just before the timeout of the first ones, they are answered
    jest.advanceTimersByTime(APIManager.REQUEST_TIMEOUT - 1000);
    for (let i = 0; i < 4; i++) {
      respond(0, {data: [{ID_SERIE: i + 1}]});
    }
    await flush();
    expect(global.fetch).toHaveBeenCalledTimes(6);

    // The last ones have their own time
    jest.advanceTimersByTime(2000);
    await flush();
    const last = requests.slice(4);
    expect(last.every(r => !r.signal.aborted)).toBe(true);
    last.forEach(() => respond(0, {data: []}));
    await flush();
    expect(results.length).toBe(6);
    expect(results.every(r => r.error === '')).toBe(true);
  });

  it('frees the place of a request whose answer is not used', async () => {
    const callback = jest.fn();
    APIManager.sendAlbumComment(1, callback, 8, 'Très bien');
    await flush();
    respond(0, {});
    await flush();
    expect(callback).toHaveBeenCalledWith({error: false});
    expect(require('../api/Network').getNetworkState().running).toBe(0);
  });

  it('fetches the next pages of a list after the other requests', async () => {
    const results = [];
    APIManager.fetchCollectionData('Useralbum', null, result =>
      results.push(result),
    );
    await flush();
    // 7 pages: 3 sent with the first one, the others wait
    respond(1, {nbTotal: '7000', data: items(1, 1000)});
    await flush();
    expect(requests.filter(r => !r.settled).length).toBe(4);
    // A screen asks for a serie: sent before the waiting pages
    APIManager.fetchSerie(1, () => {});
    respond(2, {data: items(2, 1000)});
    await flush();
    const sent = requests.map(r => (r.page ? r.page : 'série'));
    expect(sent).toEqual([1, 2, 3, 4, 5, 'série']);
    for (const page of [3, 4, 5, 6, 7]) {
      await flush();
      respond(page, {data: items(page, 1000)});
    }
    respond(0, {data: []});
    await flush();
    expect(results[results.length - 1].done).toBe(true);
  });
});

describe('pause after a network error', () => {
  it('reports the error after about 7 s when the server cannot be reached', async () => {
    jest.useFakeTimers();
    const results = [];
    APIManager.fetchSerie(1, result => results.push(result));
    let elapsed = 0;
    while (results.length === 0 && elapsed < 60000) {
      await flush();
      requests
        .filter(r => !r.settled)
        .forEach(r => {
          r.settled = true;
          r.reject(new Error('Network request failed'));
        });
      await flush();
      jest.advanceTimersByTime(100);
      elapsed += 100;
    }
    // First try and the tries again
    expect(requests.length).toBe(1 + APIManager.FetchRetries);
    expect(results[0].error).toBe(APIManager.NETWORK_ERROR);
    expect(elapsed).toBeGreaterThanOrEqual(5000);
    expect(elapsed).toBeLessThanOrEqual(9000);
  });

  it('sends the next requests once the network is probably back', async () => {
    jest.useFakeTimers();
    const results = [];
    APIManager.fetchSerie(1, result => results.push(result));
    await flush();
    // The network is lost: the request fails (and will be retried)
    requests[0].settled = true;
    requests[0].reject(new Error('Network request failed'));
    await flush();
    APIManager.fetchSerie(2, result => results.push(result));
    await flush();
    expect(requests.length).toBe(1);

    jest.advanceTimersByTime(1000);
    await flush();
    // The new request and the retry go together
    expect(requests.length).toBeGreaterThanOrEqual(2);
    requests.filter(r => !r.settled).forEach(() => respond(0, {data: []}));
    await flush();
  });
});

describe('multipage fetch', () => {
  const fetchAlbums = callback =>
    APIManager.fetchCollectionData('Useralbum', null, callback);

  it('is done only once all the pages are received, whatever their order', async () => {
    const results = [];
    fetchAlbums(result => results.push(result));
    await flush();

    // 3500 albums: 4 pages of 1000
    respond(1, {nbTotal: '3500', data: items(1, 1000)});
    await flush();
    expect(requests.map(r => r.page)).toEqual([1, 2, 3, 4]);

    // The last page arrives first
    respond(4, {data: items(4, 500)});
    await flush();
    respond(2, {data: items(2, 1000)});
    await flush();
    respond(3, {data: items(3, 1000)});
    await flush();

    expect(results.map(r => r.done)).toEqual([false, false, false, true]);
    expect(results.reduce((n, r) => n + r.items.length, 0)).toBe(3500);
    expect(results.every(r => r.error === '')).toBe(true);
  });

  it('retries a failed page and reports an error if it keeps failing', async () => {
    jest.useFakeTimers();
    const results = [];
    fetchAlbums(result => results.push(result));
    await flush();
    respond(1, {nbTotal: '2500', data: items(1, 1000)});
    await flush();

    respond(2, {data: items(2, 1000)});
    // Page 3 fails 4 times (first try + 3 retries), each retry waiting for
    // the pause of the requests after a network error
    for (let i = 0; i < 4; i++) {
      fail(3);
      await flush();
      jest.advanceTimersByTime(8000);
      await flush();
    }

    expect(requests.filter(r => r.page === 3).length).toBe(4);
    const last = results[results.length - 1];
    expect(results.filter(r => r.done).length).toBe(1);
    expect(last.done).toBe(true);
    expect(last.error).toMatch(/page 3\/3/);
  });

  it('succeeds when a failed page is fetched on retry', async () => {
    jest.useFakeTimers();
    const results = [];
    fetchAlbums(result => results.push(result));
    await flush();
    respond(1, {nbTotal: '1500', data: items(1, 1000)});
    await flush();

    fail(2);
    await flush();
    jest.advanceTimersByTime(1000);
    await flush();
    respond(2, {data: items(2, 500)});
    await flush();

    expect(results.map(r => [r.done, r.error])).toEqual([
      [false, ''],
      [true, ''],
    ]);
  });

  it('reports an error, not an empty result, when the answer has no data', async () => {
    const results = [];
    fetchAlbums(result => results.push(result));
    await flush();
    respond(1, {error: 'Erreur interne'});
    await flush();

    expect(results.map(r => [r.done, r.error, r.items.length])).toEqual([
      [true, 'Erreur interne', 0],
    ]);
  });

  it('reports an error when a page keeps answering without data', async () => {
    jest.useFakeTimers();
    const results = [];
    fetchAlbums(result => results.push(result));
    await flush();
    respond(1, {nbTotal: '1500', data: items(1, 1000)});
    await flush();
    for (let i = 0; i < 4; i++) {
      respond(2, {});
      await flush();
      jest.advanceTimersByTime(1000);
      await flush();
    }

    const last = results[results.length - 1];
    expect(last.done).toBe(true);
    expect(last.error).toMatch(/page 2\/2/);
  });

  it('is done after the first page when the total is missing', async () => {
    const results = [];
    fetchAlbums(result => results.push(result));
    await flush();
    respond(1, {data: items(1, 10)});
    await flush();

    expect(requests.length).toBe(1);
    expect(results.map(r => r.done)).toEqual([true]);
  });

  it('fetches every page of a wishlist of more than 1000 albums', async () => {
    const results = [];
    APIManager.fetchWishlist(null, result => results.push(result));
    await flush();
    expect(requests[0].url).toMatch(/flg_achat=O/);

    respond(1, {nbTotal: '1200', data: items(1, 1000)});
    await flush();
    expect(requests.map(r => r.page)).toEqual([1, 2]);
    respond(2, {data: items(2, 200)});
    await flush();

    expect(results.map(r => r.done)).toEqual([false, true]);
    expect(results.reduce((n, r) => n + r.items.length, 0)).toBe(1200);
  });
});

describe('album comment', () => {
  const send = async answer => {
    const callback = jest.fn();
    APIManager.sendAlbumComment(1, callback, 7, 'Super');
    await flush();
    requests[0].resolve({ok: true, status: 200, json: answer});
    await flush();
    expect(callback).toHaveBeenCalledTimes(1);
    return callback.mock.calls[0][0].error;
  };

  it.each([[''], [[]], [null]])(
    'is saved when the answer is %j',
    async errors => {
      expect(await send(async () => errors)).toBe(false);
    },
  );

  it.each([[['[ NOTE ] : format error']], ['refusé']])(
    'is refused when the answer is %j',
    async errors => {
      expect(await send(async () => errors)).toBe(true);
    },
  );

  it('is not reported as saved when the answer cannot be read', async () => {
    const error = await send(async () => {
      throw new SyntaxError('Unexpected end of input');
    });
    expect(error).toBe(APIManager.INVALID_RESPONSE_ERROR);
  });

  it('reports the message of an error, without "Error:" prefix', async () => {
    const callback = jest.fn();
    APIManager.sendAlbumComment(1, callback, 7, 'Super');
    await flush();
    expect(requests[0].url).toMatch(/note=7/);
    requests[0].resolve({ok: false, status: 500});
    await flush();
    expect(callback).toHaveBeenCalledWith({
      error: 'Le serveur est temporairement indisponible.',
    });
  });
});
