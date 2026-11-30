/* Tests of the login and of the server requests when the connection or the
 * relogin fails: the login must not loop, and the request callbacks must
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

// The module is reloaded before each test, as it keeps the relogin state
// (pending relogin, last failure)
let APIManager;
let Helpers;

const flush = () => new Promise(resolve => jest.requireActual('timers').setImmediate(resolve));
// Let the requests, retries and relogins run for the given number of seconds
const runFor = async (seconds) => {
  for (let s = 0; s < seconds; s++) {
    await flush();
    jest.advanceTimersByTime(1000);
    await flush();
  }
};

const json = (body) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
const htmlPage = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('Unexpected token <')) });

// Fake server: behaviors per endpoint, and count of requests
let server;
const setServer = (handlers) => {
  server = { count: {} };
  global.fetch = jest.fn((url) => {
    const endpoint = url.includes('/auth/gettoken') ? 'login'
      : url.includes('Userpref') ? 'prefs'
        : url.includes('sponsors') ? 'sponsors' : 'data';
    server.count[endpoint] = (server.count[endpoint] ?? 0) + 1;
    return (handlers[endpoint] ?? (() => json([])))();
  });
};
const loginOk = () => json({ Error: '', Token: '12345-abcdef', Timestamp: '2026-11-30 12:00:00' });

beforeEach(() => {
  jest.resetModules();
  APIManager = require('../api/APIManager');
  Helpers = require('../api/Helpers');
  jest.useFakeTimers();
  jest.clearAllMocks();
  global.isConnected = true;
  global.settingsLoaded = true;
  global.forceOffline = false;
  global.login = 'jean';
  global.passwd = 'secret';
  global.token = '12345-abcdef';
});

afterEach(() => {
  jest.useRealTimers();
});

describe('login', () => {
  it('completes even if the user preferences cannot be fetched, without looping', async () => {
    setServer({ login: loginOk, prefs: htmlPage });
    const callback = jest.fn();

    APIManager.loginBDovore('jean', 'secret', callback);
    await runFor(60);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({ connected: true, error: '', token: '12345-abcdef' });
    // Before: one login and one preferences request per second, endlessly
    expect(server.count.login).toBe(1);
    expect(server.count.prefs).toBe(1);
  });

  it('fetches the user preferences in background', async () => {
    setServer({ login: loginOk, prefs: () => json({ OpenCollec: 'O', ExplicitContent: 'N' }) });

    APIManager.loginBDovore('jean', 'secret', jest.fn());
    await runFor(2);

    expect(Helpers.setAndSaveGlobal).toHaveBeenCalledWith('openCollection', 'O');
    expect(Helpers.setAndSaveGlobal).toHaveBeenCalledWith('explicitContent', 'N');
  });

  it('reports a wrong password', async () => {
    setServer({ login: () => json({ Error: 'Mot de passe incorrect', Token: '' }) });
    const callback = jest.fn();

    APIManager.loginBDovore('jean', 'wrong', callback);
    await runFor(2);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({ connected: false, error: 'Mot de passe incorrect' });
  });
});

describe('request callbacks', () => {
  it('returns the data when the request succeeds', async () => {
    setServer({ data: () => json([{ ID_TOME: 1 }]) });
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(1);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({ error: '', done: true, items: [{ ID_TOME: 1 }] });
  });

  it('reports an error when offline', async () => {
    setServer({});
    global.isConnected = false;
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(1);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({ error: 'Connexion internet indisponible.', done: true, items: [] });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('reports an error when the relogin fails', async () => {
    // The request fails, then the relogin is refused (e.g. password changed)
    setServer({ data: htmlPage, login: () => json({ Error: 'Mot de passe incorrect', Token: '' }) });
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(10);

    expect(callback).toHaveBeenCalledTimes(1);
    // The error returned by the server is reported to the caller
    expect(callback.mock.calls[0][0]).toMatchObject({ error: 'Mot de passe incorrect', done: true });
    expect(server.count.login).toBe(1);
  });

  it('reports an error when there is no token nor saved credentials', async () => {
    setServer({});
    global.token = null;
    global.login = null;
    global.passwd = null;
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(1);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0].error).toBeTruthy();
  });

  it('retries the request after a successful relogin', async () => {
    let nbDataRequests = 0;
    setServer({
      login: loginOk,
      data: () => (++nbDataRequests == 1 ? htmlPage() : json([{ ID_TOME: 1 }])),
    });
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(10);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({ error: '', items: [{ ID_TOME: 1 }] });
  });

  it('stops retrying after 5 attempts and reports the error', async () => {
    setServer({ login: loginOk, data: htmlPage });
    const callback = jest.fn();

    APIManager.fetchJSON('Album', null, callback);
    await runFor(30);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0].error).toMatch(/Unexpected token/);
    expect(server.count.data).toBe(6);
  });
});

describe('onConnected', () => {
  it('calls the failure callback when the relogin fails', async () => {
    setServer({ login: () => json({ Error: 'Mot de passe incorrect', Token: '' }) });
    global.token = null;   // a relogin is needed
    const success = jest.fn();
    const failure = jest.fn();

    APIManager.onConnected(null, success, failure);
    await runFor(2);

    expect(success).not.toHaveBeenCalled();
    expect(failure).toHaveBeenCalledTimes(1);
  });

  it('calls the success callback after a successful relogin', async () => {
    setServer({ login: loginOk });
    global.token = null;
    const success = jest.fn();
    const failure = jest.fn();

    APIManager.onConnected(null, success, failure);
    await runFor(2);

    expect(success).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
  });
});
