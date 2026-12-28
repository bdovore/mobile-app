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

import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';

// Listes d'où des fiches (albums ou séries) ont été ouvertes, pour passer d'une
// fiche à l'autre. Seul leur numéro est donné à l'écran : une collection compte
// des milliers d'albums, qui ne peuvent être copiés à chaque ouverture. Les plus
// anciennes sont oubliées : leurs fiches ne permettent alors plus de changer
// d'album ou de série.
const MaxBrowsedLists = 20;
const browsedLists = new Map();
let lastListId = 0;
// Dernière fiche atteinte depuis chaque liste affichée : elle s'y place au
// retour (voir useReturnToItem)
const lastItems = new WeakMap();

const itemKeys = {
  album: item => Helpers.getAlbumUID(item),
  serie: item => String(item.ID_SERIE),
};

export function getBrowsedItems(listId) {
  return browsedLists.get(listId)?.items ?? [];
}

// Album ou série atteint en passant d'une fiche à l'autre, null pour celui de
// départ
export function setLastItem(listId, item) {
  const list = browsedLists.get(listId);
  if (list) {
    lastItems.set(
      list.getSiblings,
      item && {item: Helpers.toDict(item), type: list.type},
    );
  }
}

// Donne une seule fois la dernière fiche atteinte depuis cette liste : {item,
// type}
export function takeLastItem(getSiblings) {
  const last = lastItems.get(getSiblings);
  lastItems.delete(getSiblings);
  return last ?? null;
}

// Position dans la liste. Pour un album : la même édition, sinon le même album
// (une série montre une seule édition de chacun, et la fiche celle possédée)
export function findItem(items, item, type) {
  const getKey = itemKeys[type];
  const key = getKey(item);
  const index = items.findIndex(
    other => Helpers.isValid(other) && getKey(other) === key,
  );
  return index >= 0 || type !== 'album'
    ? index
    : items.findIndex(
        other => Helpers.isValid(other) && other.ID_TOME == item.ID_TOME,
      );
}

// Retient la liste d'où la fiche est ouverte. Donne les paramètres de l'écran
// permettant de la parcourir, aucun si elle n'a pas d'autre fiche.
function browseList(item, getSiblings, type) {
  const siblings = getSiblings?.() ?? [];
  if (siblings.length < 2) {
    return {};
  }
  // Un album peut être affiché plusieurs fois (ex : séries d'un auteur)
  const items = [
    ...new Map(
      siblings
        .filter(other => Helpers.isValid(other))
        .map(other => [itemKeys[type](other), other]),
    ).values(),
  ];
  const listIndex = findItem(items, item, type);
  if (listIndex < 0 || items.length < 2) {
    return {};
  }
  browsedLists.set(++lastListId, {items, getSiblings, type});
  browsedLists.delete(lastListId - MaxBrowsedLists);
  return {listId: lastListId, listIndex};
}

// Ouvre la fiche de l'album. 'getSiblings' : fonction donnant les albums de la
// liste affichée, dans leur ordre, entre lesquels passer d'une fiche à l'autre.
export function openAlbum(navigation, item, dontShowSerieScreen, getSiblings) {
  navigation.push('Album', {
    item: Helpers.toDict(item),
    dontShowSerieScreen,
    ...browseList(item, getSiblings, 'album'),
  });
}

// Certaines listes ne donnent pas les nombres d'albums et de tomes de la série
export function isSerieIncomplete(serie) {
  return isNaN(Math.max(serie.NB_TOME, serie.NB_ALBUM));
}

// Ouvre la fiche de la série, voir openAlbum
export function openSerie(navigation, item, getSiblings) {
  const list = browseList(item, getSiblings, 'serie');
  if (isSerieIncomplete(item)) {
    APIManager.fetchSerie(item.ID_SERIE, result =>
      Helpers.openFetchedItem(navigation, 'Serie', result, 'item', list),
    );
  } else {
    navigation.push('Serie', {item: Helpers.toDict(item), ...list});
  }
}
