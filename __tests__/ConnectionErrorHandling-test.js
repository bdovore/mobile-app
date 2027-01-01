/**
 * Tests for the connection error handling in APIManager:
 * - connection error toasts are not stacked,
 * - without a valid session, the callers are notified and sent to the login
 *   screen (no relogin with stored credentials anymore),
 * - HTTP errors (401, 5xx) are reported to the caller instead of being
 *   silently swallowed by the JSON parser.
 */

jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('../api/Helpers', () => ({
  showToast: jest.fn(),
  setAndSaveGlobal: jest.fn((name, value) => {
    global[name] = value;
  }),
  saveTimestamp: jest.fn(() => {
    global.localTimestamp = global.serverTimestamp;
  }),
}));
jest.mock('../api/SettingsManager', () => ({
  __esModule: true,
  default: {
    getConnectionStatus: jest.fn(callback => callback()),
  },
}));
jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(async () => {}),
  getToken: jest.fn(),
  hasSession: jest.fn(),
  clearSession: jest.fn(),
  saveCollectionTimestamp: jest.fn(timestamp => {
    global.serverTimestamp = timestamp;
  }),
  notifyCollectionChange: jest.fn(),
  AccountError: class extends Error {
    constructor(message, code) {
      super(message);
      this.code = code;
    }
  },
}));

const VALID_TOKEN = '123-abcdef';
const AUTH_ERROR = 'Session expirée, reconnexion nécessaire.';
const CONNECTION_ERROR = 'Erreur de connexion au serveur.';
const SERVER_ERROR = 'Le serveur est temporairement indisponible.';

let APIManager;
let Helpers;
let AuthManager;
let now;
let token;

// Fake server: the data responses are configurable.
let server;

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

function installFetchMock() {
  global.fetch = jest.fn(url => {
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
    dataCalls: [],
    dataResponses: [jsonResponse({ok: true})],
  };
  installFetchMock();

  global.settingsLoaded = true;
  global.isConnected = true;
  global.forceOffline = false;
  global.verbose = false;
  global.collectionOwnerLogin = null;
  token = VALID_TOKEN;

  APIManager = require('../api/APIManager');
  Helpers = require('../api/Helpers');
  AuthManager = require('../api/AuthManager');
  AuthManager.getToken.mockImplementation(() => token);
  AuthManager.hasSession.mockImplementation(() => !!token);
  AuthManager.clearSession.mockImplementation(async () => {
    token = null;
  });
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
  it('calls the callback when a session is available', async () => {
    const ok = jest.fn();
    const fail = jest.fn();
    await expect(APIManager.reloginBDovore(null, ok, fail)).resolves.toBe(true);
    expect(ok).toHaveBeenCalledTimes(1);
    expect(fail).not.toHaveBeenCalled();
  });

  it('fails with an auth error and goes to login without session', async () => {
    token = null;
    const navigation = {navigate: jest.fn()};
    const ok = jest.fn();
    const fail = jest.fn();
    await expect(APIManager.reloginBDovore(navigation, ok, fail)).resolves.toBe(
      false,
    );
    expect(ok).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledWith(AUTH_ERROR);
    expect(navigation.navigate).toHaveBeenCalledWith('Login');
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe('checkForToken', () => {
  it('calls the callback when a session is available', () => {
    const ok = jest.fn();
    APIManager.checkForToken(null, ok);
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('calls the callback in offline mode with a local collection', () => {
    token = null;
    global.forceOffline = true;
    global.collectionOwnerLogin = 'user';
    const ok = jest.fn();
    const fail = jest.fn();
    APIManager.checkForToken(null, ok, 0, fail);
    expect(ok).toHaveBeenCalledTimes(1);
    expect(fail).not.toHaveBeenCalled();
  });

  it('forwards the failure callback without session', () => {
    token = null;
    const navigation = {navigate: jest.fn()};
    const ok = jest.fn();
    const fail = jest.fn();
    APIManager.checkForToken(navigation, ok, 0, fail);
    expect(ok).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledWith(AUTH_ERROR);
    expect(navigation.navigate).toHaveBeenCalledWith('Login');
  });

  it('forwards the failure callback while settings are loading', () => {
    global.settingsLoaded = false;
    token = null;
    const fail = jest.fn();
    APIManager.checkForToken(null, jest.fn(), 0, fail);
    expect(fail).not.toHaveBeenCalled();
    global.settingsLoaded = true;
    jest.advanceTimersByTime(100);
    expect(fail).toHaveBeenCalledWith(AUTH_ERROR);
  });

  it('gives up if the settings never finish loading', () => {
    global.settingsLoaded = false;
    const ok = jest.fn();
    const fail = jest.fn();
    APIManager.checkForToken(null, ok, 0, fail);
    jest.advanceTimersByTime(100 * 60);
    expect(ok).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledTimes(1);
  });
});

describe('fetchJSON', () => {
  it('returns the data on success, with the session token', async () => {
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
    const headers = global.fetch.mock.calls[0][1].headers;
    expect(headers.get('Authorization')).toBe('Bearer ' + VALID_TOKEN);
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
        error: SERVER_ERROR,
        done: true,
      }),
    );
    expect(Helpers.showToast).toHaveBeenCalledWith(
      true,
      CONNECTION_ERROR,
      SERVER_ERROR,
      5000,
    );
  });

  it('clears the session on HTTP 401, goes to login and does not retry', async () => {
    server.dataResponses = [jsonResponse(null, 401)];
    const navigate = jest.fn();
    const callback = jest.fn();
    APIManager.fetchJSON('Album', {navigation: {navigate}}, callback);
    await flush();
    jest.advanceTimersByTime(10000);
    await flush();

    expect(AuthManager.clearSession).toHaveBeenCalledWith(VALID_TOKEN);
    expect(navigate).toHaveBeenCalledWith('Login');
    expect(server.dataCalls).toHaveLength(1);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(
      expect.objectContaining({items: [], done: true}),
    );
    expect(callback.mock.calls[0][0].error).toMatch(/session a expiré/);
  });

  it('retries a failed request while the session is valid', async () => {
    server.dataResponses = [jsonResponse(null, 503), jsonResponse({value: 2})];
    const callback = jest.fn();
    APIManager.fetchJSON('Album', null, callback);
    await flush();
    expect(callback).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1000);
    await flush();

    expect(server.dataCalls).toHaveLength(2);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(
      expect.objectContaining({items: {value: 2}, error: ''}),
    );
  });

  it('stops retrying and reports the error when the session is lost', async () => {
    server.dataResponses = [jsonResponse(null, 503)];
    const callback = jest.fn();
    APIManager.fetchJSON('Album', null, callback);
    await flush();
    token = null; // e.g. logout from another screen
    jest.advanceTimersByTime(1000);
    await flush();
    // Let any further retry timers run: none should be scheduled
    jest.advanceTimersByTime(10000);
    await flush();

    expect(server.dataCalls).toHaveLength(1);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(
      expect.objectContaining({items: [], error: AUTH_ERROR, done: true}),
    );
  });

  it('reports the error when no valid session is available', async () => {
    token = null;
    const callback = jest.fn();
    APIManager.fetchJSON('Album', null, callback);
    await flush();

    expect(server.dataCalls).toHaveLength(0);
    expect(callback).toHaveBeenCalledWith({
      nbItems: 0,
      items: [],
      error: AUTH_ERROR,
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
      SERVER_ERROR,
      5000,
    );
  });
});

describe('request timeout', () => {
  // A network that no longer answers: the request ends only when aborted
  const hangingFetch = () =>
    jest.fn(
      (url, {signal}) =>
        new Promise((resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('Aborted'))),
        ),
    );

  it('ends a request without answer with a readable error', async () => {
    global.fetch = hangingFetch();
    const callback = jest.fn();
    APIManager.updateCollection('majcollection', callback, {id_tome: 1});
    await flush();
    jest.advanceTimersByTime(APIManager.REQUEST_TIMEOUT - 1);
    await flush();
    expect(callback).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1);
    await flush();
    expect(callback).toHaveBeenCalledWith({error: APIManager.TIMEOUT_ERROR});
  });

  it('ends the collection sync instead of loading forever', async () => {
    global.fetch = hangingFetch();
    const callback = jest.fn();
    APIManager.fetchCollectionData('Useralbum', null, callback);
    await flush();
    jest.advanceTimersByTime(APIManager.REQUEST_TIMEOUT);
    await flush();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({
      done: true,
      error: APIManager.TIMEOUT_ERROR,
    });
  });

  it('does not abort a request answered in time', async () => {
    server.dataResponses = [jsonResponse({error: '', timestamp: 77})];
    const callback = jest.fn();
    APIManager.updateCollection('majcollection', callback, {id_tome: 1});
    await flush();
    expect(callback).toHaveBeenCalledWith({error: ''});
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('readable errors', () => {
  it('reports a network failure in French', async () => {
    global.fetch = jest.fn(() =>
      Promise.reject(new TypeError('Network request failed')),
    );
    const callback = jest.fn();
    APIManager.updateCollection('majcollection', callback, {id_tome: 1});
    await flush();
    expect(callback).toHaveBeenCalledWith({error: APIManager.NETWORK_ERROR});
  });

  it('reports an invalid answer (e.g. an HTML page) in French', async () => {
    server.dataResponses = [
      {
        ok: true,
        status: 200,
        json: () =>
          Promise.reject(
            new SyntaxError('JSON Parse error: Unexpected character: <'),
          ),
      },
    ];
    const callback = jest.fn();
    APIManager.updateCollection('majcollection', callback, {id_tome: 1});
    await flush();
    expect(callback).toHaveBeenCalledWith({
      error: APIManager.INVALID_RESPONSE_ERROR,
    });
  });

  it('keeps the error of a request aborted by the caller', async () => {
    const controller = new AbortController();
    global.fetch = jest.fn(
      (url, {signal}) =>
        new Promise((resolve, reject) =>
          signal.addEventListener('abort', () =>
            reject(Object.assign(new Error('Aborted'), {name: 'AbortError'})),
          ),
        ),
    );
    const request = APIManager.catalogueRequest(
      'Catalogue',
      {q: 'x'},
      controller.signal,
    ).catch(error => error);
    await flush();
    controller.abort();
    const error = await request;
    expect(error.name).toBe('AbortError');
  });
});

describe('updateCollection', () => {
  describe('free texts of majcollection', () => {
    const lastRequest = () => global.fetch.mock.calls.at(-1);

    it('sends the comment and the borrower in a POST body', async () => {
      server.dataResponses = [jsonResponse({error: '', timestamp: 77})];
      const callback = jest.fn();
      APIManager.updateAlbumInCollection(12, callback, {
        id_edition: 34,
        flg_pret: 'O',
        comment: 'Très bien & drôle = 100% ?#',
        nom_pret: 'Ami',
        email_pret: 'a+b@example.com',
      });
      await flush();
      expect(callback).toHaveBeenCalledWith({error: ''});
      const [url, init] = lastRequest();
      expect(url).toContain('/macollection/majcollection?api_version=2');
      expect(url).toContain('&id_tome=12&id_edition=34&flg_pret=O');
      expect(url).not.toMatch(/comment|nom_pret|email_pret/);
      expect(init.method).toBe('POST');
      expect(init.headers.get('Content-Type')).toBe(
        'application/x-www-form-urlencoded',
      );
      expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual({
        comment: 'Très bien & drôle = 100% ?#',
        nom_pret: 'Ami',
        email_pret: 'a+b@example.com',
      });
    });

    it('sends the private texts of the copy in the POST body', async () => {
      server.dataResponses = [jsonResponse({error: '', timestamp: 77})];
      const texts = {
        etagere: 'Salon – B3',
        vendeur: 'Bulles & Cie',
        num_exemplaire: '042',
      };
      APIManager.updateAlbumInCollection(12, jest.fn(), {...texts, etat: '5'});
      await flush();
      const [url, init] = lastRequest();
      expect(url).not.toMatch(/etagere|vendeur|num_exemplaire/);
      expect(url).toContain('etat=5');
      expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual(texts);
    });

    it('sends an emptied comment, so that the server clears it', async () => {
      server.dataResponses = [jsonResponse({error: '', timestamp: 77})];
      APIManager.updateAlbumInCollection(12, jest.fn(), {comment: ''});
      await flush();
      expect(lastRequest()[1].body).toBe('comment=');
    });

    it('stays a GET without free text', async () => {
      server.dataResponses = [jsonResponse({error: '', timestamp: 77})];
      APIManager.updateAlbumInCollection(12, jest.fn(), {flg_achat: 'O'});
      await flush();
      const [url, init] = lastRequest();
      expect(url).toContain('&id_tome=12&flg_achat=O');
      expect(init.method).toBe('GET');
      expect(init.body).toBeUndefined();
    });

    it('keeps the other collection requests in GET', async () => {
      server.dataResponses = [jsonResponse({error: '', timestamp: 77})];
      APIManager.updateCollection('deleteAlbum', jest.fn(), {id_edition: 3});
      await flush();
      expect(lastRequest()[1].method).toBe('GET');
    });
  });

  it('reports HTTP errors instead of a JSON parse error', async () => {
    server.dataResponses = [jsonResponse(null, 401)];
    const callback = jest.fn();
    APIManager.updateCollection('majcollection', callback, {id_tome: 1});
    await flush();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0].error).toMatch(/session a expiré/);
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

  describe('change made elsewhere meanwhile (previous_timestamp)', () => {
    const T0 = '2026-12-20 10:00:00';
    const update = async (previous, timestamp) => {
      server.dataResponses = [
        jsonResponse({error: '', timestamp, previous_timestamp: previous}),
      ];
      APIManager.updateCollection('majcollection', jest.fn(), {id_tome: 1});
      await flush();
    };

    beforeEach(() => {
      global.localTimestamp = T0;
      global.serverTimestamp = T0;
    });

    it('stays in sync after a change of the app alone', async () => {
      await update(T0, '2026-12-20 10:05:00');
      expect(global.localTimestamp).toBe('2026-12-20 10:05:00');
      expect(global.serverTimestamp).toBe('2026-12-20 10:05:00');
      expect(AuthManager.notifyCollectionChange).not.toHaveBeenCalled();
    });

    it('needs a sync when the collection was changed on the website before', async () => {
      // An album added on the website at 10:02, unknown to the app
      await update('2026-12-20 10:02:00', '2026-12-20 10:05:00');
      expect(global.serverTimestamp).toBe('2026-12-20 10:05:00');
      expect(global.localTimestamp).toBe(T0);
      expect(AuthManager.notifyCollectionChange).toHaveBeenCalledTimes(1);

      // A later change of the app does not hide it
      await update('2026-12-20 10:05:00', '2026-12-20 10:06:00');
      expect(global.localTimestamp).toBe(T0);
      expect(global.serverTimestamp).toBe('2026-12-20 10:06:00');
    });

    it('does not take its own change during a sync for one made elsewhere', async () => {
      // The app is downloading the changes made on the website at 10:02
      global.serverTimestamp = '2026-12-20 10:02:00';
      await update('2026-12-20 10:02:00', '2026-12-20 10:05:00');
      expect(global.localTimestamp).toBe(T0);
      expect(global.serverTimestamp).toBe('2026-12-20 10:05:00');
      expect(AuthManager.notifyCollectionChange).not.toHaveBeenCalled();
    });

    it('stays in sync after several changes of the app in a row', async () => {
      await update(T0, '2026-12-20 10:05:00');
      await update('2026-12-20 10:05:00', '2026-12-20 10:05:00');
      await update('2026-12-20 10:05:00', '2026-12-20 10:06:00');
      expect(global.localTimestamp).toBe('2026-12-20 10:06:00');
      expect(AuthManager.notifyCollectionChange).not.toHaveBeenCalled();
    });
  });
});
