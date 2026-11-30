/**
 * Tests for the connection error handling in APIManager:
 * - connection error toasts are not stacked,
 * - only one relogin request is sent at a time,
 * - a failed relogin is not retried immediately (cooldown),
 * - HTTP errors (401, 5xx) are reported to the caller instead of being
 *   silently swallowed by the JSON parser.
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
  default: {
    getConnectionStatus: jest.fn(callback => callback()),
  },
}));

const VALID_TOKEN = '123-abcdef';
const AUTH_ERROR = 'Session expirée, reconnexion nécessaire.';
const CONNECTION_ERROR = 'Erreur de connexion au serveur.';

let APIManager;
let Helpers;
let now;

// Fake server: the login response and the data responses are configurable.
let server;

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

function installFetchMock() {
  global.fetch = jest.fn(url => {
    if (url.includes('/auth/gettoken')) {
      server.loginCalls++;
      return new Promise(resolve => {
        server.pendingLogins.push(() =>
          resolve(jsonResponse(server.loginResponse)),
        );
        if (!server.holdLogin) {
          server.pendingLogins.shift()();
        }
      });
    }
    if (url.includes('data=Userpref')) {
      return Promise.resolve(jsonResponse({OpenCollec: 1, ExplicitContent: 0}));
    }
    if (url.includes('/sponsors')) {
      return Promise.resolve(jsonResponse([]));
    }
    server.dataCalls.push(url);
    const response =
      server.dataResponses.length > 1
        ? server.dataResponses.shift()
        : server.dataResponses[0];
    return Promise.resolve(response);
  });
}

// Let pending promises (fetch chains) settle
const flush = async () => {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
};

beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers();
  now = 1000000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(console, 'debug').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});

  server = {
    loginCalls: 0,
    loginResponse: {Error: '', Token: VALID_TOKEN, Timestamp: 42},
    holdLogin: false,
    pendingLogins: [],
    dataCalls: [],
    dataResponses: [jsonResponse({ok: true})],
  };
  installFetchMock();

  global.settingsLoaded = true;
  global.isConnected = true;
  global.forceOffline = false;
  global.verbose = false;
  global.login = 'user';
  global.passwd = 'secret';
  global.token = VALID_TOKEN;

  APIManager = require('../api/APIManager');
  Helpers = require('../api/Helpers');
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('showConnectionError', () => {
  it('does not stack the same toast within 10 seconds', () => {
    APIManager.showConnectionError('Erreur', 'détail');
    APIManager.showConnectionError('Erreur', 'détail');
    expect(Helpers.showToast).toHaveBeenCalledTimes(1);
    expect(Helpers.showToast).toHaveBeenCalledWith(
      true,
      'Erreur',
      'détail',
      5000,
    );

    now += 9999;
    APIManager.showConnectionError('Erreur', 'détail');
    expect(Helpers.showToast).toHaveBeenCalledTimes(1);

    now += 10001;
    APIManager.showConnectionError('Erreur', 'détail');
    expect(Helpers.showToast).toHaveBeenCalledTimes(2);
  });

  it('shows a different message immediately', () => {
    APIManager.showConnectionError('Erreur', 'A');
    APIManager.showConnectionError('Erreur', 'B');
    expect(Helpers.showToast).toHaveBeenCalledTimes(2);
  });
});

describe('reloginBDovore', () => {
  it('sends a single login request for concurrent relogins', async () => {
    server.holdLogin = true;
    const cb1 = jest.fn();
    const cb2 = jest.fn();
    const cb3 = jest.fn();

    APIManager.reloginBDovore(null, cb1);
    APIManager.reloginBDovore(null, cb2);
    APIManager.reloginBDovore(null, cb3);
    await flush();
    expect(server.loginCalls).toBe(1);

    server.pendingLogins.shift()();
    await flush();

    expect(cb1).toHaveBeenCalledTimes(1);
    expect(cb2).toHaveBeenCalledTimes(1);
    expect(cb3).toHaveBeenCalledTimes(1);
    expect(global.token).toBe(VALID_TOKEN);

    // Once done, a new relogin sends a new request
    server.holdLogin = false;
    APIManager.reloginBDovore(null, jest.fn());
    await flush();
    expect(server.loginCalls).toBe(2);
  });

  it('notifies all waiters, the user and the login screen on failure', async () => {
    server.holdLogin = true;
    server.loginResponse = {Error: 'Mot de passe incorrect', Token: ''};
    const navigation = {navigate: jest.fn(), canGoBack: () => false};
    const ok1 = jest.fn();
    const ok2 = jest.fn();
    const fail1 = jest.fn();
    const fail2 = jest.fn();

    APIManager.reloginBDovore(navigation, ok1, fail1);
    APIManager.reloginBDovore(null, ok2, fail2);
    await flush();
    server.pendingLogins.shift()();
    await flush();

    expect(server.loginCalls).toBe(1);
    expect(ok1).not.toHaveBeenCalled();
    expect(ok2).not.toHaveBeenCalled();
    expect(fail1).toHaveBeenCalledWith('Mot de passe incorrect');
    expect(fail2).toHaveBeenCalledWith('Mot de passe incorrect');
    expect(Helpers.showToast).toHaveBeenCalledWith(
      true,
      'Impossible de se reconnecter au serveur.',
      'Mot de passe incorrect',
      5000,
    );
    expect(navigation.navigate).toHaveBeenCalledWith('Login', {
      error: 'Impossible de se reconnecter au serveur : Mot de passe incorrect',
    });
  });

  it('does not retry a failed relogin during the cooldown', async () => {
    server.loginResponse = {Error: 'Trop de tentatives', Token: ''};
    APIManager.reloginBDovore(null, jest.fn(), jest.fn());
    await flush();
    expect(server.loginCalls).toBe(1);

    now += 29000;
    const fail = jest.fn();
    const ok = jest.fn();
    await APIManager.reloginBDovore(null, ok, fail);
    await flush();
    expect(server.loginCalls).toBe(1);
    expect(fail).toHaveBeenCalledWith('Trop de tentatives');
    expect(ok).not.toHaveBeenCalled();

    // After the cooldown, a new attempt is made, and a success resets it
    now += 2000;
    server.loginResponse = {Error: '', Token: VALID_TOKEN, Timestamp: 42};
    const ok2 = jest.fn();
    APIManager.reloginBDovore(null, ok2);
    await flush();
    expect(server.loginCalls).toBe(2);
    expect(ok2).toHaveBeenCalledTimes(1);

    APIManager.reloginBDovore(null, jest.fn());
    await flush();
    expect(server.loginCalls).toBe(3);
  });

  it('fails with a connection error when offline', async () => {
    global.isConnected = false;
    const fail = jest.fn();
    await APIManager.reloginBDovore(null, jest.fn(), fail);
    expect(fail).toHaveBeenCalledWith(CONNECTION_ERROR);
    expect(server.loginCalls).toBe(0);

    // The relogin lock must be released
    global.isConnected = true;
    APIManager.reloginBDovore(null, jest.fn());
    await flush();
    expect(server.loginCalls).toBe(1);
  });

  it('fails with an auth error and goes to login without credentials', async () => {
    global.passwd = '';
    const navigation = {navigate: jest.fn()};
    const fail = jest.fn();
    await APIManager.reloginBDovore(navigation, jest.fn(), fail);
    expect(fail).toHaveBeenCalledWith(AUTH_ERROR);
    expect(navigation.navigate).toHaveBeenCalledWith('Login');
    expect(server.loginCalls).toBe(0);
  });
});

describe('checkForToken', () => {
  it('forwards the relogin failure callback', async () => {
    global.token = null;
    server.loginResponse = {Error: 'Compte inconnu', Token: ''};
    const ok = jest.fn();
    const fail = jest.fn();
    APIManager.checkForToken(null, ok, 0, fail);
    await flush();
    expect(ok).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledWith('Compte inconnu');
  });

  it('forwards the relogin failure callback while settings are loading', async () => {
    global.settingsLoaded = false;
    global.token = null;
    server.loginResponse = {Error: 'Compte inconnu', Token: ''};
    const fail = jest.fn();
    APIManager.checkForToken(null, jest.fn(), 0, fail);
    global.settingsLoaded = true;
    jest.advanceTimersByTime(100);
    await flush();
    expect(fail).toHaveBeenCalledWith('Compte inconnu');
  });
});

describe('fetchJSON', () => {
  it('returns the data on success', async () => {
    server.dataResponses = [jsonResponse({value: 1})];
    const callback = jest.fn();
    APIManager.fetchJSON('Album', null, callback);
    await flush();
    expect(callback).toHaveBeenCalledWith(
      expect.objectContaining({
        items: {value: 1},
        error: '',
        done: true,
      }),
    );
    expect(Helpers.showToast).not.toHaveBeenCalled();
  });

  it('reports HTTP server errors to the caller and the user', async () => {
    server.dataResponses = [jsonResponse(null, 500)];
    const callback = jest.fn();
    APIManager.fetchJSON(
      'Album',
      null,
      callback,
      {},
      false,
      false,
      'nbTotal',
      1000,
      0,
    );
    await flush();
    expect(callback).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [],
        error: 'Erreur du serveur (HTTP 500).',
        done: true,
      }),
    );
    expect(Helpers.showToast).toHaveBeenCalledWith(
      true,
      CONNECTION_ERROR,
      'Erreur du serveur (HTTP 500).',
      5000,
    );
  });

  it('clears the token on HTTP 401 and refetches after relogin', async () => {
    server.dataResponses = [jsonResponse(null, 401), jsonResponse({value: 2})];
    const callback = jest.fn();
    APIManager.fetchJSON('Album', null, callback);
    await flush();

    expect(Helpers.setAndSaveGlobal).toHaveBeenCalledWith('token', null);
    expect(callback).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1000);
    await flush();

    expect(server.loginCalls).toBe(1);
    expect(server.dataCalls).toHaveLength(2);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(
      expect.objectContaining({
        items: {value: 2},
        error: '',
      }),
    );
  });

  it('stops retrying and reports the error when relogin fails', async () => {
    server.dataResponses = [jsonResponse(null, 401)];
    server.loginResponse = {Error: 'Trop de tentatives', Token: ''};
    const callback = jest.fn();
    APIManager.fetchJSON('Album', null, callback);
    await flush();
    jest.advanceTimersByTime(1000);
    await flush();
    // Let any further retry timers run: none should be scheduled
    jest.advanceTimersByTime(10000);
    await flush();

    expect(server.loginCalls).toBe(1);
    expect(server.dataCalls).toHaveLength(1);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [],
        error: 'Trop de tentatives',
        done: true,
      }),
    );
  });

  it('reports the error when no valid token can be obtained', async () => {
    global.token = null;
    server.loginResponse = {Error: 'Compte inconnu', Token: ''};
    const callback = jest.fn();
    APIManager.fetchJSON('Album', null, callback);
    await flush();

    expect(server.dataCalls).toHaveLength(0);
    expect(callback).toHaveBeenCalledWith({
      nbItems: 0,
      items: [],
      error: 'Compte inconnu',
      done: true,
      totalItems: 0,
    });
  });

  it('retries failed pages, then reports the error once all pages are done', async () => {
    server.dataResponses = [
      jsonResponse({nbTotal: 3, data: [1]}),
      jsonResponse(null, 503),
    ];
    const callback = jest.fn();
    APIManager.fetchJSON('Album', null, callback, {}, true, true, 'nbTotal', 1);
    await flush();

    // Each failing page is retried 3 times, once per second
    for (let i = 0; i < 3; i++) {
      expect(Helpers.showToast).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1000);
      await flush();
    }
    expect(server.dataCalls).toHaveLength(1 + 2 * 4);

    const results = callback.mock.calls.map(call => call[0]);
    expect(results[0]).toEqual(
      expect.objectContaining({items: [1], error: '', done: false}),
    );
    const errors = results.filter(r => r.error !== '');
    expect(errors).toHaveLength(2);
    expect(
      errors.every(r =>
        r.error.startsWith('Erreur lors du téléchargement de la page'),
      ),
    ).toBe(true);
    expect(results.map(r => r.done)).toEqual([false, false, true]);
    // Same error shown only once
    expect(Helpers.showToast).toHaveBeenCalledTimes(1);
    expect(Helpers.showToast).toHaveBeenCalledWith(
      true,
      CONNECTION_ERROR,
      'Erreur du serveur (HTTP 503).',
      5000,
    );
  });
});

describe('updateCollection', () => {
  it('reports HTTP errors instead of a JSON parse error', async () => {
    server.dataResponses = [jsonResponse(null, 401)];
    const callback = jest.fn();
    APIManager.updateCollection('majcollection', callback, {id_tome: 1});
    await flush();
    expect(callback).toHaveBeenCalledWith({error: 'Error: ' + AUTH_ERROR});
  });

  it('saves the server timestamp on success', async () => {
    server.dataResponses = [jsonResponse({error: '', timestamp: 77})];
    const callback = jest.fn();
    APIManager.updateCollection('majcollection', callback, {id_tome: 1});
    await flush();
    expect(callback).toHaveBeenCalledWith({error: ''});
    expect(global.serverTimestamp).toBe(77);
    expect(Helpers.saveTimestamp).toHaveBeenCalled();
  });
});
