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

// Codes scanned without connection, in the adding modes of the scanner: they
// are saved, then their album is searched and added (to the collection or the
// wishlist) once the connection is back, even after a restart of the app.

import AsyncStorage from '@react-native-async-storage/async-storage';

import * as APIManager from './APIManager';
import * as Helpers from './Helpers';
import CollectionManager from './CollectionManager';
import SettingsManager from './SettingsManager';

export const PENDING_SCANS_KEY = 'pendingScans';

// Delay before processing the codes once the connection is back (the
// connection is often unstable at first), and between two attempts while the
// collection is not loaded yet
export const PROCESS_DELAY = 3000;

// [{id, ean, target, date, owner}], the oldest first; target is 'collection'
// or 'wishlist', owner the id of the account that scanned the code. The codes
// of the other accounts are kept until these accounts are used again.
let pendingScans = [];
let loaded = null;
let processing = null;
let processTimer = null;
const listeners = new Set();

// The codes saved by older versions have no owner: see assignPendingScans
const isMine = scan =>
  scan.owner == null || scan.owner === global.collectionOwnerId;

const notify = event => listeners.forEach(listener => listener(event));

const save = () =>
  AsyncStorage.setItem(PENDING_SCANS_KEY, JSON.stringify(pendingScans)).catch(
    () => {},
  );

// Load the codes saved (once)
export function loadPendingScans() {
  if (!loaded) {
    loaded = AsyncStorage.getItem(PENDING_SCANS_KEY)
      .then(value => {
        const saved = JSON.parse(value ?? '[]');
        if (Array.isArray(saved)) {
          // Codes saved meanwhile (before the end of the loading) are kept
          pendingScans = [
            ...saved.filter(
              scan => !pendingScans.some(other => other.id === scan.id),
            ),
            ...pendingScans,
          ];
        }
      })
      .catch(() => {})
      .then(() => notify({type: 'changed'}));
  }
  return loaded;
}

// Codes of the current account
export function getPendingScans() {
  return pendingScans.filter(isMine);
}

// To call before changing the account: the codes without owner are given to
// the current one
export async function assignPendingScans() {
  await loadPendingScans();
  const owner = global.collectionOwnerId;
  if (owner && pendingScans.some(scan => scan.owner == null)) {
    pendingScans = pendingScans.map(scan => ({
      ...scan,
      owner: scan.owner ?? owner,
    }));
    await save();
  }
}

// Save a code to add later. Returns the pending scan, or null if the same code
// is already waiting to be added to the same list.
export function addPendingScan(ean, target) {
  if (
    getPendingScans().some(scan => scan.ean === ean && scan.target === target)
  ) {
    return null;
  }
  const scan = {
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
    ean,
    target,
    date: new Date().toISOString(),
    owner: global.collectionOwnerId ?? null,
  };
  pendingScans = [...pendingScans, scan];
  save();
  notify({type: 'changed'});
  return scan;
}

export function removePendingScan(id) {
  const before = pendingScans.length;
  pendingScans = pendingScans.filter(scan => scan.id !== id);
  if (pendingScans.length !== before) {
    save();
    notify({type: 'changed'});
  }
}

// Listen to the changes of the codes waiting: {type: 'changed'}, or
// {type: 'processed', scan, status, album, wasWished} once a code is processed
// (status: 'added', 'owned', 'wished' or 'notFound')
export function subscribeToPendingScans(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const fetchAlbumOfCode = ean =>
  new Promise(resolve =>
    APIManager.fetchAlbum(resolve, ean.length > 10 ? {EAN: ean} : {ISBN: ean}),
  );

const addAlbumTo = (album, target) =>
  new Promise(resolve =>
    target === 'wishlist'
      ? CollectionManager.addAlbumToWishlist(album, resolve)
      : CollectionManager.addAlbumToCollection(album, resolve),
  );

// The next codes would fail too: the server cannot be reached
const isServerUnreachable = error =>
  !global.isConnected ||
  error === APIManager.NETWORK_ERROR ||
  error === APIManager.TIMEOUT_ERROR;

// Search and add the album of a code. Returns its status, or {error} if it
// must be tried again later (no connection, server error).
async function processScan(scan) {
  const result = await fetchAlbumOfCode(scan.ean);
  if (result.error) {
    return {error: result.error};
  }
  const album = result.items?.[0];
  if (!album) {
    return {status: 'notFound'};
  }
  if (CollectionManager.isAlbumInCollection(album)) {
    return {status: 'owned', album};
  }
  if (
    scan.target === 'wishlist' &&
    CollectionManager.isAlbumInWishlist(album)
  ) {
    return {status: 'wished', album};
  }
  // Added to the collection, it is removed from the wishlist
  const wasWished =
    scan.target === 'collection' && CollectionManager.isAlbumInWishlist(album);
  const added = await addAlbumTo(album, scan.target);
  return added?.error
    ? {error: added.error}
    : {status: 'added', album, wasWished};
}

const albumsText = (count, list) =>
  Helpers.pluralWord(count, 'album') + ' ' + list;

// Text of the result of the processing of the codes
export function pendingScansReport(results) {
  const count = (status, target) =>
    results.filter(
      result =>
        result.status === status && (!target || result.scan.target === target),
    ).length;
  const parts = [];
  const nbOwned = count('added', 'collection');
  const nbWished = count('added', 'wishlist');
  if (nbOwned) {
    parts.push(
      albumsText(
        nbOwned,
        Helpers.pluralize(nbOwned, 'ajouté') + ' à la collection',
      ),
    );
  }
  if (nbWished) {
    parts.push(
      albumsText(
        nbWished,
        'ajouté' + Helpers.plural(nbWished) + ' à la wishlist',
      ),
    );
  }
  const nbAlready = count('owned') + count('wished');
  if (nbAlready) {
    parts.push(
      albumsText(nbAlready, 'déjà présent' + Helpers.plural(nbAlready)),
    );
  }
  const notFound = results.filter(result => result.status === 'notFound');
  if (notFound.length) {
    parts.push(
      (notFound.length === 1
        ? 'code introuvable : '
        : 'codes introuvables : ') +
        notFound.map(result => result.scan.ean).join(', '),
    );
  }
  return parts.join(' · ');
}

// Process the codes waiting, one after the other: the ones that cannot be
// processed now are kept for later. Resolves with the results of the codes
// processed ([{scan, status, album}]).
export function processPendingScans() {
  if (processing) {
    return processing;
  }
  processing = (async () => {
    await loadPendingScans();
    const results = [];
    for (const scan of getPendingScans()) {
      // The account may be changed meanwhile
      if (!global.isConnected || !global.db || !isMine(scan)) {
        break;
      }
      let result;
      try {
        result = await processScan(scan);
      } catch (error) {
        console.debug(error);
        result = {error};
      }
      if (result.error) {
        // Kept for later. A code refused must not block the next ones.
        if (isServerUnreachable(result.error)) {
          break;
        }
        continue;
      }
      pendingScans = pendingScans.filter(other => other.id !== scan.id);
      save();
      results.push({scan, ...result});
      notify({type: 'processed', scan, ...result});
    }
    if (results.length) {
      notify({type: 'changed'});
      const nbAdded = results.filter(
        result => result.status === 'added',
      ).length;
      Helpers.showToast(
        nbAdded === 0,
        'Scans hors connexion traités',
        pendingScansReport(results),
        6000,
      );
    }
    return results;
  })().finally(() => {
    processing = null;
  });
  return processing;
}

// Process the codes waiting a bit later, if there is any
export function scheduleProcessing(delay = PROCESS_DELAY) {
  clearTimeout(processTimer);
  processTimer = setTimeout(async () => {
    processTimer = null;
    await loadPendingScans();
    if (
      !getPendingScans().length ||
      !global.isConnected ||
      global.forceOffline
    ) {
      return;
    }
    if (!global.db || !global.settingsLoaded) {
      // The collection is not loaded yet
      scheduleProcessing(delay);
      return;
    }
    processPendingScans();
  }, delay);
}

// Process the codes waiting once the settings are loaded, then each time the
// connection is back. Returns the function stopping it.
export function startPendingScansProcessing() {
  let wasConnected = false;
  const unsubscribe = SettingsManager.subscribeToConnectivity(
    ({isConnected, forceOffline}) => {
      const connected = isConnected && !forceOffline;
      if (connected && !wasConnected) {
        scheduleProcessing();
      }
      wasConnected = connected;
    },
  );
  loadPendingScans();
  return () => {
    unsubscribe();
    clearTimeout(processTimer);
  };
}
