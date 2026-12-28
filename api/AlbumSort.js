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

import * as Helpers from './Helpers';
import {
  buildDateIndex,
  buildListIndex,
  buildRankIndex,
  getIndexLetter,
  getRatingLabel,
} from './AlphabetIndex';

// Sort modes of the album lists. Each mode gives its label and icon in the
// sort menu, its orders (natural one, then reversed one: the icons have a down
// arrow for the natural order, an up arrow when reversed) and its sort
// function, which returns a sorted copy of the albums.
//
// The modes sorting by a name give it with 'indexKey' (alphabetical index of
// the list, see AlphabetIndex), the ones sorting by a date give it with
// 'indexDate' (index by year, month or day), and the ones sorting by a rating with
// 'indexRating' (index by number of stars). See getAlbumIndex.
//
// The modes whose criterion is not always visible on the albums (the dates)
// give it with 'value', displayed with the icon of the mode (see
// getAlbumSortInfo).
//
// The sort menus of the albums and of the series (see SerieSortModes) list
// their modes in the same order: title, series, authors, publisher, missing
// albums, dates (addition, purchase, publication), ratings, popularity.

const recentFirstOrders = [
  {label: "Les plus récents d'abord", icon: 'sort-clock-ascending'},
  {label: "Les plus anciens d'abord", icon: 'sort-clock-descending'},
];

const bestRatedFirstOrders = [
  {label: "Les mieux notés d'abord", icon: 'sort-numeric-ascending'},
  {label: "Les moins bien notés d'abord", icon: 'sort-numeric-descending'},
];

// Publication date of an album: the one of its edition first (a new edition
// is listed in the news at its own date), as displayed on the albums (see
// getAlbumEditionDate)
const parutionFields = ['DATE_PARUTION_EDITION', 'DTE_PARUTION'];

// 'YYYY-MM-DD[ HH:MM:SS]' date as displayed ('' if none)
const dateValue = date =>
  typeof date === 'string' && date.length >= 10
    ? Helpers.dateToString(date)
    : '';

export const AlbumSortModes = {
  serie: {
    label: 'Tri par série',
    icon: 'bookshelf',
    orders: [
      {label: 'Séries de A à Z', icon: 'sort-alphabetical-ascending'},
      {label: 'Séries de Z à A', icon: 'sort-alphabetical-descending'},
    ],
    sort: (albums, reversed) =>
      Helpers.sliceSortAlbumsBySerie(albums, reversed),
    indexKey: album => Helpers.titleSortKey(album.NOM_SERIE),
  },
  titre: {
    label: 'Tri par titre',
    icon: 'format-title',
    orders: [
      {label: 'Titres de A à Z', icon: 'sort-alphabetical-ascending'},
      {label: 'Titres de Z à A', icon: 'sort-alphabetical-descending'},
    ],
    sort: (albums, reversed) =>
      Helpers.sliceSortAlbumsByTitle(albums, reversed),
    indexKey: album => Helpers.titleSortKey(album.TITRE_TOME),
  },
  note: {
    label: 'Tri par note',
    icon: 'star-outline',
    orders: bestRatedFirstOrders,
    sort: (albums, reversed) =>
      Helpers.sliceSortByUserRating(albums, 'USER_NOTE', reversed),
    indexRating: album => album.USER_NOTE,
  },
  moyenne: {
    label: 'Tri par note moyenne',
    icon: 'star-half-full',
    orders: bestRatedFirstOrders,
    sort: (albums, reversed) =>
      Helpers.sliceSortByUserRating(albums, 'MOYENNE_NOTE_TOME', reversed),
    indexRating: album => album.MOYENNE_NOTE_TOME,
  },
  ajout: {
    label: "Tri par date d'ajout",
    icon: 'calendar-clock',
    orders: recentFirstOrders,
    sort: (albums, reversed) =>
      Helpers.sliceSortByDate(albums, 'DATE_AJOUT', reversed),
    value: album => dateValue(album.DATE_AJOUT),
    indexDate: album => album.DATE_AJOUT,
  },
  achat: {
    label: "Tri par date d'achat",
    icon: 'cart-outline',
    orders: recentFirstOrders,
    sort: (albums, reversed) =>
      Helpers.sliceSortByDate(albums, 'DATE_ACHAT', reversed),
    value: album => dateValue(album.DATE_ACHAT),
    indexDate: album => album.DATE_ACHAT,
  },
  parution: {
    label: 'Tri par date de parution',
    icon: 'calendar-star',
    orders: recentFirstOrders,
    sort: (albums, reversed) =>
      Helpers.sliceSortByDate(albums, parutionFields, reversed),
    // Same dates as the sort (the unknown day or month is not displayed)
    value: album =>
      Helpers.formatParutionDate(
        album[parutionFields.find(field => album[field])],
      ),
    isPublicationDate: true,
    indexDate: album => album[parutionFields.find(field => album[field])],
  },
  // Order of the server (ex: trends)
  popularite: {
    indexRank: true,
    label: 'Tri par popularité',
    icon: 'trending-up',
    orders: [
      {label: "Les plus populaires d'abord", icon: 'sort-ascending'},
      {label: "Les moins populaires d'abord", icon: 'sort-descending'},
    ],
    sort: (albums, reversed) =>
      reversed ? Array.from(albums).reverse() : Array.from(albums),
  },
};

// Returns a sorted copy of the albums (the albums themselves if the mode is unknown)
export function sortAlbums(albums, mode, reversed = false) {
  const sortMode = AlbumSortModes[mode];
  return albums && sortMode ? sortMode.sort(albums, reversed) : albums;
}

// Index of a list of albums sorted with this mode: position of the first album
// of each label, and name of the index for the screen readers (see
// useIndexWheel). Null if the mode has no index.
export function getAlbumIndex(albums, mode, reversed = false) {
  const sortMode = AlbumSortModes[mode];
  // An album deleted from the local database has no label
  const read = valueOf => album =>
    Helpers.isValid(album) ? valueOf(album) : null;
  if (sortMode?.indexKey) {
    const keyOf = read(sortMode.indexKey);
    return {
      positions: buildListIndex(albums, item => getIndexLetter(keyOf(item))),
      name: 'Index alphabétique',
    };
  }
  if (sortMode?.indexDate) {
    return buildDateIndex(albums, read(sortMode.indexDate));
  }
  if (sortMode?.indexRating) {
    const ratingOf = read(sortMode.indexRating);
    return {
      positions: buildListIndex(albums, item => getRatingLabel(ratingOf(item))),
      name: 'Index des notes',
    };
  }
  if (sortMode?.indexRank) {
    return {
      positions: buildRankIndex(albums, reversed),
      name: 'Index du classement',
    };
  }
  return null;
}

// Whether the albums display the value of the sort criterion of this mode
export function showsAlbumSortValue(mode) {
  return !!AlbumSortModes[mode]?.value;
}

// Value of the sort criterion displayed on an album, with the icon of the
// mode: {icon, label, isPublicationDate} ('' label if the album has no value),
// or null if the mode does not display its value
export function getAlbumSortInfo(mode, album) {
  const sortMode = AlbumSortModes[mode];
  if (!sortMode?.value || !album) {
    return null;
  }
  return {
    icon: sortMode.icon,
    label: sortMode.value(album) || '',
    isPublicationDate: !!sortMode.isPublicationDate,
  };
}
