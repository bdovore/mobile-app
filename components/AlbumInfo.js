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

// Album information shared by the list (AlbumItem) and grid (AlbumGridItem)
// presentations.

import * as Helpers from '../api/Helpers';

// États d'un album de la collection, avec les icônes des marqueurs
export const AlbumStatusFlags = [
  {field: 'FLG_LU', icon: 'book', label: 'Lu'},
  {field: 'FLG_PRET', icon: 'handshake', label: 'Prêté'},
  {field: 'FLG_NUM', icon: 'devices', label: 'Édition numérique'},
  {field: 'FLG_CADEAU', icon: 'gift', label: 'Cadeau'},
  {field: 'FLG_DEDICACE', icon: 'Custom/dedicace', label: 'Dédicacé'},
  {field: 'FLG_TETE', icon: 'diamond-stone', label: 'Édition originale'},
];

// États de l'album dans la collection
export function getAlbumStatusFlags(item) {
  return AlbumStatusFlags.filter(flag => item[flag.field] === 'O');
}

// Date de parution de l'édition, et si elle est à venir
export function getAlbumEditionDate(item) {
  const date = item.DATE_PARUTION_EDITION ?? item.DTE_PARUTION;
  return {
    date,
    upcoming: !!date && date > Helpers.getNowDateString().substring(0, 10),
  };
}

// Note sur 10 (affichée sur 5) : la note de l'utilisateur prime sur la moyenne
export function getAlbumNote(item) {
  return {
    note: parseFloat(item.USER_NOTE || item.MOYENNE_NOTE_TOME) || 0,
    isUserNote: !!item.USER_NOTE,
  };
}

// Listes d'où des fiches ont été ouvertes, pour passer d'une fiche à l'autre.
// Seul leur numéro est donné à l'écran : une collection compte des milliers
// d'albums, qui ne peuvent être copiés à chaque ouverture. Les plus anciennes
// sont oubliées : leurs fiches ne permettent alors plus de changer d'album.
const MaxBrowsedLists = 20;
const browsedLists = new Map();
let lastListId = 0;
// Dernier album atteint depuis la fiche, pour chaque liste affichée : elle s'y
// place au retour (voir useReturnToAlbum)
const lastAlbums = new WeakMap();

export function getBrowsedAlbums(listId) {
  return browsedLists.get(listId)?.albums ?? [];
}

// Album atteint en passant d'une fiche à l'autre, null pour celui de départ
export function setLastAlbum(listId, album) {
  const list = browsedLists.get(listId);
  if (list) {
    lastAlbums.set(list.getSiblings, album && Helpers.toDict(album));
  }
}

// Donne une seule fois le dernier album atteint depuis cette liste
export function takeLastAlbum(getSiblings) {
  const album = lastAlbums.get(getSiblings);
  lastAlbums.delete(getSiblings);
  return album ?? null;
}

// Position de l'album dans la liste : la même édition, sinon le même album (une
// série montre une seule édition de chacun, et la fiche celle possédée)
export function findAlbum(albums, item) {
  const uid = Helpers.getAlbumUID(item);
  const index = albums.findIndex(
    album => Helpers.isValid(album) && Helpers.getAlbumUID(album) === uid,
  );
  return index >= 0
    ? index
    : albums.findIndex(
        album => Helpers.isValid(album) && album.ID_TOME == item.ID_TOME,
      );
}

// Ouvre la fiche de l'album. 'getSiblings' : fonction donnant les albums de la
// liste affichée, dans leur ordre, entre lesquels passer d'une fiche à l'autre.
export function openAlbum(navigation, item, dontShowSerieScreen, getSiblings) {
  const params = {item: Helpers.toDict(item), dontShowSerieScreen};
  const siblings = getSiblings?.();
  if (siblings?.length > 1) {
    // Un album peut être affiché plusieurs fois (ex : séries d'un auteur)
    const albums = [
      ...new Map(
        siblings
          .filter(album => Helpers.isValid(album))
          .map(album => [Helpers.getAlbumUID(album), album]),
      ).values(),
    ];
    const index = findAlbum(albums, item);
    if (index >= 0 && albums.length > 1) {
      browsedLists.set(++lastListId, {albums, getSiblings});
      browsedLists.delete(lastListId - MaxBrowsedLists);
      params.listId = lastListId;
      params.listIndex = index;
    }
  }
  navigation.push('Album', params);
}
