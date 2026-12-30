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

// Last searches made and last results opened in the search screen: they are
// kept on the device only, for each account.

import AsyncStorage from '@react-native-async-storage/async-storage';

import * as Helpers from './Helpers';

export const RECENT_SEARCHES_KEY = 'recentSearches';

export const MaxRecentSearches = 10;
export const MaxRecentItems = 15;

const kinds = ['ser', 'alb', 'aut'];

// {account id: {searches: [text], items: [row]}}, the most recent first. The
// rows are those of the catalogue (see useCatalogue), with their kind.
let recents = {};
let loaded = null;
const listeners = new Set();

const ownerKey = () => String(global.collectionOwnerId ?? '');

const notify = () => listeners.forEach(listener => listener());

const save = () =>
  AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(recents)).catch(
    () => {},
  );

const searchKey = text => Helpers.lowerCaseNoAccentuatedChars(text);
const itemKey = item => item.kind + '-' + item.id;

// The first items of a list, without duplicates nor invalid items
const firsts = (list, isValid, keyOf, max) => {
  const known = new Set();
  return (Array.isArray(list) ? list : [])
    .filter(item => {
      if (!isValid(item) || known.has(keyOf(item))) {
        return false;
      }
      known.add(keyOf(item));
      return true;
    })
    .slice(0, max);
};

const merge = (first, second) => ({
  searches: firsts(
    [...(first?.searches ?? []), ...(second?.searches ?? [])],
    text => typeof text === 'string' && !!text.trim(),
    searchKey,
    MaxRecentSearches,
  ),
  items: firsts(
    [...(first?.items ?? []), ...(second?.items ?? [])],
    item => item?.id != null && kinds.includes(item.kind),
    itemKey,
    MaxRecentItems,
  ),
});

// Load the searches saved (once)
export function loadRecents() {
  if (!loaded) {
    loaded = AsyncStorage.getItem(RECENT_SEARCHES_KEY)
      .then(value => {
        const saved = JSON.parse(value ?? '{}') ?? {};
        // Those made meanwhile (before the end of the loading) come first
        for (const owner of Object.keys(saved)) {
          recents[owner] = merge(recents[owner], saved[owner]);
        }
      })
      .catch(() => {})
      .then(notify);
  }
  return loaded;
}

// {searches, items} of the current account
export function getRecents() {
  return recents[ownerKey()] ?? {searches: [], items: []};
}

// Saved once the previous ones are loaded, otherwise they would be lost
async function change(update) {
  const owner = ownerKey();
  recents = {...recents, [owner]: update(getRecents())};
  notify();
  await loadRecents();
  await save();
}

export function addRecentSearch(text) {
  const search = (text ?? '').trim();
  return search
    ? change(current => merge({searches: [search]}, current))
    : Promise.resolve();
}

// Only what is needed to show the result and to open it again is kept. The
// results of an ISBN are editions: their album is kept.
export function addRecentItem(kind, row) {
  const {edition} = row;
  const id = edition ? edition.ID_TOME : row.id;
  if (id == null) {
    return Promise.resolve();
  }
  const number = edition ? edition.NUM_TOME : row.number;
  const item = {kind, id, label: row.label, cover: row.cover, number};
  return change(current => merge({items: [item]}, current));
}

export function clearRecentSearches() {
  return clear('searches');
}

export function clearRecentItems() {
  return clear('items');
}

// The saved ones are loaded first: they would come back otherwise
async function clear(list) {
  await loadRecents();
  await change(current => ({...current, [list]: []}));
}

export function subscribeToRecents(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
