/* Tests of the server requests (APIManager): multipage fetches and navigation
 * after a relogin.
 */

jest.mock('react-native-inappbrowser-reborn', () => ({ InAppBrowser: {} }));
jest.mock('../api/Helpers', () => ({
  showToast: jest.fn(),
  setAndSaveGlobal: jest.fn((name, value) => { global[name] = value; }),
  saveTimestamp: jest.fn(),
}));
jest.mock('../api/SettingsManager', () => ({
  __esModule: true,
  default: { getConnectionStatus: (callback) => callback() },
}));

const APIManager = require('../api/APIManager');

// Server mock: each request returns a promise resolved/rejected by the test
let requests;
const pageOf = (url) => parseInt((url.match(/[?&]page=(\d+)/) ?? [0, 0])[1]);
const respond = (page, body) => {
  const request = requests.find(r => r.page === page && !r.settled);
  request.settled = true;
  request.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
};
const fail = (page) => {
  const request = requests.find(r => r.page === page && !r.settled);
  request.settled = true;
  request.reject(new Error('Network request failed'));
};
const flush = () => new Promise(resolve => jest.requireActual('timers').setImmediate(resolve));

const items = (page, n) => Array.from({ length: n }, (_, i) => ({ id: page * 1000 + i }));

beforeEach(() => {
  requests = [];
  global.fetch = jest.fn((url) => new Promise((resolve, reject) => {
    requests.push({ url, page: pageOf(url), resolve, reject, settled: false });
  }));
  global.token = '12345-abcdef';
  global.settingsLoaded = true;
  global.isConnected = true;
  global.forceOffline = false;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('multipage fetch', () => {
  const fetchAlbums = (callback) =>
    APIManager.fetchCollectionData('Useralbum', null, callback);

  it('is done only once all the pages are received, whatever their order', async () => {
    const results = [];
    fetchAlbums((result) => results.push(result));
    await flush();

    // 3500 albums: 4 pages of 1000
    respond(1, { nbTotal: '3500', data: items(1, 1000) });
    await flush();
    expect(requests.map(r => r.page)).toEqual([1, 2, 3, 4]);

    // The last page arrives first
    respond(4, { data: items(4, 500) });
    await flush();
    respond(2, { data: items(2, 1000) });
    await flush();
    respond(3, { data: items(3, 1000) });
    await flush();

    expect(results.map(r => r.done)).toEqual([false, false, false, true]);
    expect(results.reduce((n, r) => n + r.items.length, 0)).toBe(3500);
    expect(results.every(r => r.error === '')).toBe(true);
  });

  it('retries a failed page and reports an error if it keeps failing', async () => {
    jest.useFakeTimers();
    const results = [];
    fetchAlbums((result) => results.push(result));
    await flush();
    respond(1, { nbTotal: '2500', data: items(1, 1000) });
    await flush();

    respond(2, { data: items(2, 1000) });
    // Page 3 fails 4 times (first try + 3 retries)
    for (let i = 0; i < 4; i++) {
      fail(3);
      await flush();
      jest.advanceTimersByTime(1000);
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
    fetchAlbums((result) => results.push(result));
    await flush();
    respond(1, { nbTotal: '1500', data: items(1, 1000) });
    await flush();

    fail(2);
    await flush();
    jest.advanceTimersByTime(1000);
    await flush();
    respond(2, { data: items(2, 500) });
    await flush();

    expect(results.map(r => [r.done, r.error])).toEqual([[false, ''], [true, '']]);
  });

  it('is done after the first page when the total is missing', async () => {
    const results = [];
    fetchAlbums((result) => results.push(result));
    await flush();
    respond(1, { data: items(1, 10) });
    await flush();

    expect(requests.length).toBe(1);
    expect(results.map(r => r.done)).toEqual([true]);
  });
});

describe('closing the login screen after a relogin', () => {
  // Navigation mock: a screen navigator inside a root navigator
  const makeNavigation = (rootFocusedRoute) => {
    const root = {
      getState: () => ({ index: 1, routes: [{ name: 'CoreTab' }, { name: rootFocusedRoute }] }),
      getParent: () => undefined,
      goBack: jest.fn(),
    };
    const screen = {
      getState: () => ({ index: 1, routes: [{ name: 'Collection' }, { name: 'Album' }] }),
      getParent: () => root,
      goBack: jest.fn(),
    };
    return { root, screen };
  };

  it('does not go back from the current screen (e.g. after a failed request)', () => {
    const { root, screen } = makeNavigation('CoreTab');
    APIManager.closeLoginScreenIfShown(screen);
    expect(screen.goBack).not.toHaveBeenCalled();
    expect(root.goBack).not.toHaveBeenCalled();
  });

  it('closes the login screen when it is shown', () => {
    const { root, screen } = makeNavigation('Login');
    APIManager.closeLoginScreenIfShown(screen);
    expect(root.goBack).toHaveBeenCalledTimes(1);
    expect(screen.goBack).not.toHaveBeenCalled();
  });

  it('does nothing without navigation', () => {
    expect(() => APIManager.closeLoginScreenIfShown(null)).not.toThrow();
  });
});
