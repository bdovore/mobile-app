/* Copyright 2021-2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
 *
 * Redistribution and use in source and binary forms, with or without modification,
 * are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software without
 *    specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
 * ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import {Linking, Platform} from 'react-native';
import {InAppBrowser} from 'react-native-inappbrowser-reborn';

import * as Helpers from '../api/Helpers';
import SettingsManager from './SettingsManager';
import * as AuthManager from './AuthManager';
import {bdovoreBaseURL} from './Config';
import {
  acquireSlot,
  Priority,
  reportNetworkError,
  reportServerReached,
} from './Network';

const bdovoreUserAgent = 'bdovore ' + Platform.OS + ' v0.1';

export {bdovoreBaseURL};
const bdovoreBaseUserURL = bdovoreBaseURL + '/getjson?';

// Error raised when the server rejects the API token (HTTP 401)
const AUTH_ERROR = 'Session expirée, reconnexion nécessaire.';
const CONNECTION_ERROR = 'Erreur de connexion au serveur.';

// Show a connection error to the user, avoiding to stack the same toast
// when several requests fail at the same time.
let lastConnectionErrorToast = {time: 0, text: ''};
export function showConnectionError(text1, text2 = '') {
  const now = Date.now();
  const text = text1 + text2;
  if (
    lastConnectionErrorToast.text == text &&
    now - lastConnectionErrorToast.time < 10000
  ) {
    return;
  }
  lastConnectionErrorToast = {time: now, text};
  Helpers.showToast(true, text1, text2, 5000);
}

// Throw an explicit error for HTTP errors instead of letting the JSON parser
// fail on an empty body.
function checkHTTPStatus(response) {
  if (response.status == 401) {
    throw new Error(AUTH_ERROR);
  }
  if (!response.ok) {
    throw new Error('Erreur du serveur (HTTP ' + response.status + ').');
  }
  return response;
}

export function getBaseURL(dataMode) {
  return bdovoreBaseUserURL + 'data=' + dataMode;
}

export function getBaseUserURL(token, dataMode) {
  return getBaseURL(dataMode);
}

export function concatParamsToURL(url, params) {
  for (const key in params) {
    if (key) {
      url += '&' + key + '=' + encodeURIComponent(params[key]);
    }
  }
  return url;
}

const GETHeaders = new Headers({
  'User-Agent': bdovoreUserAgent,
  'Accept-Encoding': 'gzip, deflate',
  'Content-Type': 'application/json',
});

// A request whose answer (body included) is not received within this delay is
// aborted: on a network that no longer answers, fetch may never end, and the
// screens waiting for it (e.g. the collection sync) would load forever.
export const REQUEST_TIMEOUT = 45000;
export const TIMEOUT_ERROR =
  'Le serveur ne répond pas. Vérifiez votre connexion et réessayez.';
// Messages shown instead of the ones of fetch, in English and not explicit
// ('Network request failed', 'JSON Parse error: Unexpected character: <')
export const NETWORK_ERROR =
  'Connexion au serveur impossible. Vérifiez votre accès Internet.';
export const INVALID_RESPONSE_ERROR =
  'Réponse du serveur invalide. Réessayez plus tard.';

// body: parameters sent in a form-urlencoded POST body instead of the URL.
// The request waits for its turn in the queue of the requests (see Network):
// its timeout only starts then.
const fetchZIP = async (
  url,
  signal,
  body = null,
  priority = Priority.interactive,
) => {
  await AuthManager.initialize();
  if (global.forceOffline) {
    throw new Error('Mode hors ligne activé.');
  }
  const release = await acquireSlot({priority, signal});
  const token = AuthManager.getToken();
  const headers = new Headers(GETHeaders);
  if (token) {
    headers.set('Authorization', 'Bearer ' + token);
  }
  if (body) {
    headers.set('Content-Type', 'application/x-www-form-urlencoded');
  }
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
    // Even if the response is never read
    release();
  }, REQUEST_TIMEOUT);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  if (signal?.aborted) {
    controller.abort();
  }
  const done = () => {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
    release();
  };
  // Error of the request, with a readable message. A timeout is not
  // retried: the network already did not answer for REQUEST_TIMEOUT. A
  // request aborted by the caller keeps its error (the caller ignores it)
  const requestError = error => {
    if (timedOut) {
      return Object.assign(new Error(TIMEOUT_ERROR), {code: 'timeout'});
    }
    if (signal?.aborted) {
      return error;
    }
    if (error instanceof SyntaxError) {
      return Object.assign(new Error(INVALID_RESPONSE_ERROR), {cause: error});
    }
    // The next requests wait for the network to be back (see Network)
    reportNetworkError();
    return Object.assign(new Error(NETWORK_ERROR), {
      code: 'network',
      cause: error,
    });
  };
  let response;
  try {
    response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers,
      ...(body ? {body: concatParamsToURL('', body).slice(1)} : {}),
      credentials: 'omit',
      signal: controller.signal,
    });
  } catch (error) {
    done();
    throw requestError(error);
  }
  reportServerReached();
  if (!response.ok) {
    done();
  }
  if (response.status === 401) {
    if (token) {
      await AuthManager.clearSession(token);
    }
    throw new AuthManager.AccountError(
      'Votre session a expiré. Veuillez vous reconnecter.',
      'invalid_session',
      401,
    );
  }
  if (token !== AuthManager.getToken()) {
    done();
    throw new AuthManager.AccountError(
      'La session a changé.',
      'session_changed',
    );
  }
  if (!response.ok) {
    throw new Error('Le serveur est temporairement indisponible.');
  }
  const parseJSON = response.json.bind(response);
  response.json = async () => {
    let data;
    try {
      data = await parseJSON();
    } catch (error) {
      throw requestError(error);
    } finally {
      done();
    }
    if (token !== AuthManager.getToken()) {
      throw new AuthManager.AccountError(
        'La session a changé.',
        'session_changed',
      );
    }
    return data;
  };
  return response;
};

// Tries again of a request after a network error: the queue of the requests
// is paused meanwhile, longer at each error (see Network), so that the error
// is reported after about 7 s when the server cannot be reached
export const FetchRetries = 3;

// Call the callback once a valid token is available (relogin if needed).
// failCallback(error) is called if no token can be obtained.
export function checkForToken(
  navigation = null,
  callback = null,
  loadingRetry = 0,
  failCallback = null,
) {
  const fail = (error = undefined) => {
    if (failCallback) {
      try {
        failCallback(error);
      } catch (callbackError) {
        console.debug(callbackError);
      }
    }
  };

  if (global.settingsLoaded === false) {
    if (callback && loadingRetry < 50) {
      setTimeout(
        () =>
          checkForToken(navigation, callback, loadingRetry + 1, failCallback),
        100,
      );
    } else {
      fail();
    }
    return null;
  }
  if (AuthManager.hasSession()) {
    return callback ? callback() : AuthManager.getToken();
  }
  if (global.forceOffline && global.collectionOwnerLogin) {
    return callback ? callback() : 'offline';
  }
  fail(AUTH_ERROR);
  if (navigation) {
    navigation.navigate('Login');
  }
  return null;
}

export async function reloginBDovore(
  navigation,
  callback = null,
  failCallback = null,
) {
  if (AuthManager.hasSession()) {
    if (callback) {
      callback();
    }
    return true;
  }
  if (failCallback) {
    try {
      failCallback(AUTH_ERROR);
    } catch (callbackError) {
      console.debug(callbackError);
    }
  }
  if (navigation) {
    navigation.navigate('Login');
  }
  return false;
}

export async function onConnected(
  navigation,
  successCb = () => {},
  failCb = () => {},
  reloginFailCb = null,
) {
  SettingsManager.getConnectionStatus(() => {
    if (global.isConnected) {
      return checkForToken(navigation, successCb, 0, reloginFailCb ?? failCb);
    }
    return failCb();
  });
}

export async function fetchJSON(
  request,
  context,
  callback,
  params = {},
  datamode = false,
  multipage = false,
  multipageTotalField = 'nbTotal',
  pageLength = 1000,
  retry = FetchRetries,
) {
  const formatResult = (
    items = [],
    error = '',
    done = true,
    totalItems = null,
  ) => {
    const nbItems = Object.keys(items).length;
    return {
      nbItems,
      items,
      error,
      done,
      totalItems: totalItems ? totalItems : nbItems,
    };
  };

  // The callback must always be called, even when the request cannot be done
  const onFailure = error => {
    try {
      callback(formatResult([], error));
    } catch (callbackError) {
      console.debug(callbackError);
    }
  };

  onConnected(
    context ? context.navigation : null,
    () => {
      let userMode = false;
      if (global.token !== '') {
        userMode = true;
      }

      const baseUrl = concatParamsToURL(
        userMode ? getBaseUserURL(global.token, request) : getBaseURL(request),
        params,
      );
      let url = baseUrl;
      if (multipage && datamode) {
        url += '&page=1&length=' + pageLength;
      }

      fetchZIP(url)
        .then(checkHTTPStatus)
        .then(response => response.json())
        .then(json => {
          let data = datamode ? json.data : json;
          if (data == null) {
            // No data is not an empty result: an empty result would remove the
            // whole local table during a collection sync.
            onFailure(json?.error || 'Réponse inattendue du serveur.');
            return;
          }

          // Get total number of items and compute number of pages to fetch
          let nbItems =
            multipage && datamode
              ? parseInt(json[multipageTotalField], 10)
              : null;
          let nbPages =
            multipage && datamode ? Math.ceil(nbItems / pageLength) : 1;
          if (!(nbPages >= 1)) {
            // Missing or invalid total: consider there is a single page
            nbPages = 1;
          }
          try {
            callback(formatResult(data, '', nbPages <= 1, nbItems));
          } catch (callbackError) {
            console.debug(callbackError);
          }

          // Pages are fetched in parallel and may arrive in any order: the fetch
          // is done only once all pages have been received (or have failed).
          let nbPendingPages = nbPages - 1;
          let pagesError = '';

          const onPageDone = (pageData, error) => {
            nbPendingPages--;
            if (error) {
              pagesError = error;
            }
            try {
              callback(
                formatResult(
                  pageData,
                  pagesError,
                  nbPendingPages === 0,
                  nbItems,
                ),
              );
            } catch (callbackError) {
              console.debug(callbackError);
            }
          };

          const loadPage = (page, pageRetry = 3) => {
            const pageUrl = baseUrl + '&page=' + page + '&length=' + pageLength;
            fetchZIP(pageUrl, undefined, null, Priority.background)
              .then(checkHTTPStatus)
              .then(response => response.json())
              .then(pageJson => {
                if (pageJson?.data == null) {
                  throw new Error('Réponse inattendue du serveur.');
                }
                onPageDone(pageJson.data, '');
              })
              .catch(error => {
                console.debug(
                  'Error while fetching page ' +
                    page +
                    '/' +
                    nbPages +
                    ': ' +
                    error,
                );
                if (
                  pageRetry > 0 &&
                  global.isConnected &&
                  error.code !== 'timeout'
                ) {
                  setTimeout(() => loadPage(page, pageRetry - 1), 1000);
                } else {
                  showConnectionError(
                    CONNECTION_ERROR,
                    error.message ?? error.toString(),
                  );
                  onPageDone(
                    [],
                    'Erreur lors du téléchargement de la page ' +
                      page +
                      '/' +
                      nbPages +
                      '.',
                  );
                }
              });
          };
          // Perform all pages request at once. It is far far faster than
          // making them iteratively once the previous has been fetched.
          // Will it create an overload serverside?
          for (let i = 2; i <= nbPages; i++) {
            loadPage(i);
          }
        })
        .catch(error => {
          if (error.code === 'session_changed') {
            onFailure(error.message);
            return;
          }
          if (error.code === 'invalid_session') {
            if (context?.navigation) {
              context.navigation.navigate('Login');
            }
            onFailure(error.message);
          } else if (
            retry > 0 &&
            global.isConnected &&
            error.code !== 'timeout'
          ) {
            console.debug(error);
            if (global.verbose) {
              Helpers.showToast(
                true,
                'Connexion perdue. Reconnexion en cours...',
                'Tentative n°' + (FetchRetries - retry + 1),
              );
            }
            setTimeout(() => {
              console.debug(
                'Retry ' + (FetchRetries - retry + 1) + ' / ' + FetchRetries,
              );
              reloginBDovore(
                context ? context.navigation : null,
                () => {
                  fetchJSON(
                    request,
                    context,
                    callback,
                    params,
                    datamode,
                    multipage,
                    multipageTotalField,
                    pageLength,
                    retry - 1,
                  );
                },
                reloginError => {
                  // Relogin failed (error already shown to the user): stop retrying
                  onFailure(reloginError);
                },
              );
            }, 1000 + (FetchRetries - retry) * 100);
          } else {
            console.debug('Error: ' + error);
            const message = error.message ?? error.toString();
            showConnectionError(CONNECTION_ERROR, message);
            try {
              callback(formatResult([], message));
            } catch (callbackError) {
              console.debug(callbackError);
            }
          }
        });
    },
    error => {
      // Unable to get a valid token: report the error to the caller
      onFailure(
        error ??
          (global.isConnected
            ? 'Connexion au serveur impossible.'
            : 'Connexion internet indisponible.'),
      );
    },
  );
}

export async function fetchJSONData(request, context, callback, params = {}) {
  fetchJSON(request, context, callback, params, true);
}

export async function fetchCollectionData(
  request,
  context,
  callback,
  params = {},
) {
  fetchJSON(
    request,
    context,
    callback,
    {
      ...{
        mode: 2,
      },
      ...params,
    },
    true,
    true,
    request === 'Userserie' ? 'nbserie' : 'nbTotal',
  );
}

export async function fetchSerie(id_serie, callback, params = {}) {
  fetchJSON('Serie', null, callback, {
    ...{
      id_serie,
      mode: 1,
    },
    ...params,
  });
}

// The catalogue returns compact rows. Fetch the full record only when opening a sheet.
export async function catalogueRequest(data, params, signal) {
  const response = await fetchZIP(
    concatParamsToURL(getBaseURL(data), params),
    signal,
  );
  return response.json();
}

export async function fetchSerieAlbums(id_serie, callback, params = {}) {
  fetchJSON('Album', null, callback, {
    ...{
      id_serie,
      mode: 1,
    },
    ...params,
  });
}

export async function fetchAlbumsManquants(context, callback, params = {}) {
  fetchJSON(
    'Albummanquant',
    context,
    callback,
    {
      ...{
        mode: 'all',
      },
      ...params,
    },
    true,
    true,
    'nbmanquant',
  );
}

export async function fetchSeriesManquants(context, callback, params = {}) {
  fetchJSON(
    'Albummanquant',
    context,
    callback,
    {
      ...{
        mode: '1',
      },
      ...params,
    },
    true,
  );
}

export async function fetchNews(origine, context, callback, params = {}) {
  fetchJSON('Actu', context, callback, {
    ...{
      origine,
      mode: 1,
      page: 1,
      length: 100,
    },
    ...params,
  });
}

export async function fetchUserNews(context, callback, params = {}) {
  fetchJSONData('Useractu', context, callback, {
    ...{
      mode: 1,
      nb_mois: 12,
    },
    ...params,
  });
}

// The wishlist is fetched page by page like the collection: a single page
// would truncate it, and the sync would then remove the missing albums.
export async function fetchWishlist(context, callback, params = {}) {
  fetchCollectionData('Useralbum', context, callback, {
    flg_achat: 'O',
    ...params,
  });
}

export async function fetchMyCollection(context, callback) {
  const url = bdovoreBaseURL + '/Macollection';

  fetchZIP(url)
    .then(response => response.json())
    .then(json => {
      callback({error: '', items: json});
    })
    .catch(error => {
      console.debug('==> error : ' + error.toString());
      callback({error: error.message ?? String(error), items: {}});
    });
}

export async function fetchCollectionStat(by, context, callback) {
  const url = bdovoreBaseURL + '/getjson?data=CollectionStat&by=' + by;

  fetchZIP(url)
    .then(response => response.json())
    .then(json => {
      callback({error: '', items: json});
    })
    .catch(error => {
      console.debug('==> error : ' + error.toString());
      callback({error: error.message ?? String(error), items: {}});
    });
}
export async function fetchSimilAlbums(id_tome, callback) {
  const url = concatParamsToURL(bdovoreBaseURL + '/simil/gettopsimil?', {
    ID_TOME: id_tome,
  });

  fetchZIP(url)
    .then(response => response.json())
    .then(json => {
      callback({error: '', items: json, nbItems: Object.keys(json).length});
    })
    .catch(error => {
      console.debug('==> error : ' + error.toString());
      callback({error: error.message ?? String(error), items: [], nbItems: 0});
    });
}

export async function fetchAlbumComments(id_tome, callback, all = 0) {
  const url = concatParamsToURL(
    bdovoreBaseURL + '/Albumcomment?all=' + all,
    id_tome ? {id_tome} : null,
  );

  fetchZIP(url)
    .then(response => response.json())
    .then(json => {
      callback({error: '', items: json, nbItems: Object.keys(json).length});
    })
    .catch(error => {
      console.debug('==> error : ' + error.toString());
      callback({error: error.message ?? String(error), items: [], nbItems: 0});
    });
}

export async function sendAlbumComment(
  id_tome,
  callback,
  note = 0,
  comment = '',
) {
  checkForToken();
  const url = concatParamsToURL(
    bdovoreBaseURL + '/albumcomment/writecomment?',
    {
      id_tome: id_tome,
      note: note,
      comment: comment,
    },
  );

  fetchZIP(url)
    .then(response => response.json())
    .then(errors => {
      // Technical messages of the server, empty once the comment is saved
      const refused = Object.keys(errors ?? '').length > 0;
      if (refused) {
        console.debug('Comment refused: ' + JSON.stringify(errors));
      }
      callback({error: refused});
    })
    .catch(error => {
      console.debug('==> error : ' + error.toString());
      callback({error: error.message ?? String(error)});
    });
}

export async function fetchAlbum(callback, params = {}) {
  fetchJSON('Album', null, callback, {
    ...{
      mode: 2,
    },
    ...params,
  });
}

export async function fetchAlbumEditions(id_tome, callback, params = {}) {
  fetchJSON('Edition', null, callback, {
    ...{
      id_tome,
    },
    ...params,
  });
}

export async function fetchAuteur(id_auteur, callback, params = {}) {
  fetchJSON('Auteur', null, callback, {
    ...{
      id_auteur,
      mode: 2,
    },
    ...params,
  });
}

export async function fetchSponsors(callback, params = {}) {
  const url = bdovoreBaseURL + '/sponsors';

  fetchZIP(url)
    .then(response => response.json())
    .then(json => {
      callback({error: '', items: json, nbItems: Object.keys(json).length});
    })
    .catch(error => {
      console.debug('==> error : ' + error.toString());
      callback({error: error.message ?? String(error), items: [], nbItems: 0});
    });
}

// Timestamps of the changes of the collection made by the app
const ownTimestamps = new Set();

// After a change of the collection made by the app, the local collection is
// still in sync with the server only if nothing changed it elsewhere (website,
// other device) since the last sync: the server timestamp before the change
// (previous_timestamp) must then be the local one, the one already known (the
// app may be synchronizing with it), or the one of another change made by the
// app. Otherwise the local timestamp is kept, so that the
// collection is synchronized again.
function onCollectionUpdated({timestamp, previous_timestamp: previous}) {
  if (previous === undefined) {
    // Servers before 2027 do not give it
    AuthManager.saveCollectionTimestamp(timestamp);
    Helpers.saveTimestamp();
    return;
  }
  const wasInSync = global.localTimestamp == global.serverTimestamp;
  const changedElsewhere =
    previous != global.localTimestamp &&
    previous != global.serverTimestamp &&
    !ownTimestamps.has(previous);
  ownTimestamps.add(timestamp);
  // Answers may arrive in any order: the server timestamp is the latest one
  if (!global.serverTimestamp || timestamp > global.serverTimestamp) {
    AuthManager.saveCollectionTimestamp(timestamp);
  }
  if (changedElsewhere) {
    console.debug('Collection changed elsewhere since the last sync');
    AuthManager.notifyCollectionChange(timestamp);
  } else if (wasInSync) {
    Helpers.saveTimestamp();
  }
}

// bodyParams: parameters sent in a POST body rather than in the URL, for the
// free texts (comment, borrower) which may be long and should not end up in the
// server logs. Only majcollection reads them there.
export async function updateCollection(
  func,
  callback,
  params = {},
  bodyParams = null,
) {
  checkForToken();
  const url = concatParamsToURL(
    bdovoreBaseURL + '/macollection/' + func + '?api_version=2',
    params,
  );

  fetchZIP(url, undefined, bodyParams)
    .then(checkHTTPStatus)
    .then(resp => resp.json())
    .then(response => {
      if (response.error == '') {
        onCollectionUpdated(response);
      }
      // Some functions also return the albums they changed (e.g. wishlistSerie)
      callback(
        response.items
          ? {error: response.error, items: response.items}
          : {error: response.error},
      );
    })
    .catch(error => {
      console.debug('==> error : ' + error.toString());
      callback({error: error.message ?? String(error)});
    });
}

// Free texts of majcollection, sent in the POST body
const MAJ_COLLECTION_BODY_PARAMS = ['comment', 'nom_pret', 'email_pret'];

export async function updateAlbumInCollection(id_tome, callback, params = {}) {
  const urlParams = {id_tome};
  const bodyParams = {};
  for (const key in params) {
    if (MAJ_COLLECTION_BODY_PARAMS.includes(key)) {
      bodyParams[key] = params[key];
    } else {
      urlParams[key] = params[key];
    }
  }
  updateCollection(
    'majcollection',
    callback,
    urlParams,
    Object.keys(bodyParams).length ? bodyParams : null,
  );
}

export async function deleteAlbumInCollection(
  id_edition,
  callback,
  params = {},
) {
  updateCollection('deleteAlbum', callback, {
    ...{
      id_edition,
    },
    ...params,
  });
}

export async function addSerieInCollection(id_serie, callback, params = {}) {
  updateCollection('addSerie', callback, {
    ...{
      id_serie,
    },
    ...params,
  });
}

// Add to the wishlist the default edition of every album of the serie that is
// neither owned nor already wished. The server leaves out the boxsets, the
// integrals and the special editions, and returns the added albums in 'items'.
export async function wishlistSerieInCollection(
  id_serie,
  callback,
  params = {},
) {
  updateCollection('wishlistSerie', callback, {
    ...{
      id_serie,
    },
    ...params,
  });
}

export async function fetchExcludeStatusOfSerieAlbums(
  id_serie,
  callback,
  params = {},
) {
  fetchJSON('ListTomesExclus', null, callback, {
    ...{
      id_serie,
    },
    ...params,
  });
}

export async function fetchIsAlbumExcluded(album, callback, params = {}) {
  fetchJSON('isExclu', null, callback, {
    ...{
      id_tome: album.ID_TOME,
      id_serie: album.ID_SERIE,
      id_edition: album.ID_EDITION,
    },
    ...params,
  });
}

export async function excludeAlbum(album, callback, params = {}) {
  updateCollection('excludeAlbum', callback, {
    ...{
      id_tome: album.ID_TOME,
      id_serie: album.ID_SERIE,
      id_edition: album.ID_EDITION,
    },
    ...params,
  });
}

export async function includeAlbum(album, callback, params = {}) {
  updateCollection('includeAlbum', callback, {
    ...{
      id_tome: album.ID_TOME,
      id_serie: album.ID_SERIE,
      id_edition: album.ID_EDITION,
    },
    ...params,
  });
}

export async function excludeSerie(serie, callback, params = {}) {
  updateCollection('excludeSerie', callback, {
    ...{
      id_serie: serie.ID_SERIE,
    },
    ...params,
  });
}

export async function includeSerie(serie, callback, params = {}) {
  updateCollection('includeSerie', callback, {
    ...{
      id_serie: serie.ID_SERIE,
    },
    ...params,
  });
}

export function getAlbumCoverURL(item) {
  return encodeURI(
    bdovoreBaseURL +
      '/images/couv/' +
      ((item && item.IMG_COUV) ?? 'default.png'),
  );
}

export function getSerieCoverURL(item) {
  return encodeURI(
    bdovoreBaseURL +
      '/images/couv/' +
      (item && item.IMG_COUV_SERIE
        ? item.IMG_COUV_SERIE
        : item.IMG_COUV ?? 'default.png'),
  );
}

// Cover URL of an item: 0 for a serie, 1 for an album, 2 for an author
export function getCoverURL(item, category) {
  switch (parseInt(category, 10)) {
    case 0:
      return getSerieCoverURL(item);
    case 2:
      return getAuteurCoverURL(item);
    case 1:
    default:
      return getAlbumCoverURL(item);
  }
}

export function getAuteurCoverURL(item) {
  return encodeURI(
    bdovoreBaseURL +
      '/images/auteur/' +
      ((item && item.IMG_AUT) ?? 'default_auteur.png'),
  );
}
export async function addProposition(keywords) {
  if (global.isConnected) {
    try {
      const url = await AuthManager.openWeb({
        type: 'album',
        keyword: keywords || '',
      });
      if (await InAppBrowser.isAvailable()) {
        await InAppBrowser.open(url, {
          // iOS Properties
          dismissButtonStyle: 'Cancel',
          preferredBarTintColor: '#FFFFFF',
          preferredControlTintColor: 'blue',
          readerMode: false,
          animated: true,
          modalPresentationStyle: 'fullScreen',
          modalTransitionStyle: 'coverVertical',
          modalEnabled: true,
          enableBarCollapsing: false,
          // Android Properties
          showTitle: false,
          toolbarColor: 'white',
          secondaryToolbarColor: 'black',
          navigationBarColor: 'black',
          navigationBarDividerColor: 'blue',
          enableUrlBarHiding: true,
          enableDefaultShare: false,
          forceCloseOnRedirection: false,
          // Specify full animation resource identifier(package:anim/name)
          // or only resource name(in case of animation bundled with app).
          animations: {
            startEnter: 'slide_in_right',
            startExit: 'slide_out_left',
            endEnter: 'slide_in_left',
            endExit: 'slide_out_right',
          },
          headers: {
            'my-custom-header': "Faire une proposition d'ajout",
          },
        });
      } else {
        Linking.openURL(url);
      }
    } catch (error) {
      Helpers.showToast(true, error.message);
    }
  }
}
