/* Tests of the login and of the server requests when the connection or the
 * session fails: the requests must not loop, and the request callbacks must
 * always be called (otherwise the screens keep loading forever).
 */

jest.mock('react-native-inappbrowser-reborn', () => ({ InAppBrowser: {} }));
jest.mock('../api/Helpers', () => ({
  showToast: jest.fn(),
  setAndSaveGlobal: jest.fn((name, value) => { global[name] = value; }),
}));
jest.mock('../api/SettingsManager', () => ({
  __esModule: true,
  default: { getConnectionStatus: (callback) => callback() },
}));
jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(async () => {}),
  getToken: jest.fn(),
  hasSession: jest.fn(),
  clearSession: jest.fn(),
  login: jest.fn(),
  AccountError: class extends Error {
    constructor(message, code) {
      super(message);
      this.code = code;
    }
  },
}));

// The module is reloaded before each test, as it keeps some state (last toast)
let APIManager;
let AuthManager;
let token;

const flush = () => new Promise(resolve => jest.requireActual('timers').setImmediate(resolve));
// Let the requests and retries run for the given number of seconds
const runFor = async (seconds) => {
  for (let s = 0; s < seconds; s++) {
    await flush();
    jest.advanceTimersByTime(1000);
    await flush();
  }
};

const json = (body) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
const htmlPage = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('Unexpected token <')) });

// Fake server: behavior of the data endpoint, and count of requests
let server;
const setServer = (data = () => json([])) => {
  server = { count: 0 };
  global.fetch = jest.fn(() => {
    server.count++;
    return data();
  });
};

beforeEach(() => {
  jest.resetModules();
  APIManager = require('../api/APIManager');
  AuthManager = require('../api/AuthManager');
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(console, 'debug').mockImplementation(() => {});
  token = '12345-abcdef';
  AuthManager.getToken.mockImplementation(() => token);
  AuthManager.hasSession.mockImplementation(() => !!token);
  global.isConnected = true;
  global.settingsLoaded = true;
  global.forceOffline = false;
  global.collectionOwnerLogin = null;
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('login', () => {
  it('reports the new session', async () => {
    AuthManager.login.mockResolvedValue({ token: 'abc', collection_timestamp: '2026-11-30 12:00:00' });
    const callback = jest.fn();

    APIManager.loginBDovore('jean', 'secret', callback);
    await flush();

    expect(AuthManager.login).toHaveBeenCalledWith('jean', 'secret');
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toEqual({
      connected: true, token: 'abc', error: '', timestamp: '2026-11-30 12:00:00',
    });
  });

  it('reports a wrong password', async () => {
    AuthManager.login.mockRejectedValue(new Error('Mot de passe incorrect'));
    const callback = jest.fn();

    APIManager.loginBDovore('jean', 'wrong', callback);
    await flush();

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({ connected: false, token: null, error: 'Mot de passe incorrect' });
  });
});

describe('request callbacks', () => {
  it('returns the data when the request succeeds', async () => {
    setServer(() => json([{ ID_TOME: 1 }]));
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(1);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({ error: '', done: true, items: [{ ID_TOME: 1 }] });
  });

  it('reports an error when offline', async () => {
    setServer();
    global.isConnected = false;
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(1);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({ error: 'Connexion internet indisponible.', done: true, items: [] });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('reports an error when there is no session', async () => {
    setServer();
    token = null;
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(1);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0].error).toBeTruthy();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('retries the request after a transient error', async () => {
    let nbDataRequests = 0;
    setServer(() => (++nbDataRequests == 1 ? htmlPage() : json([{ ID_TOME: 1 }])));
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(10);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({ error: '', items: [{ ID_TOME: 1 }] });
  });

  it('stops retrying after 5 attempts and reports the error', async () => {
    setServer(htmlPage);
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(30);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0].error).toMatch(/Unexpected token/);
    expect(server.count).toBe(6);
  });
});

describe('onConnected', () => {
  it('calls the failure callback without session', async () => {
    token = null;
    const success = jest.fn();
    const failure = jest.fn();

    APIManager.onConnected(null, success, failure);
    await runFor(2);

    expect(success).not.toHaveBeenCalled();
    expect(failure).toHaveBeenCalledTimes(1);
  });

  it('calls the success callback with a session', async () => {
    const success = jest.fn();
    const failure = jest.fn();

    APIManager.onConnected(null, success, failure);
    await runFor(2);

    expect(success).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
  });
});
