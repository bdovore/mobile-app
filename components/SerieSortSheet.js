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

import React from 'react';

import {OptionSheet, ReverseOrderCard} from './MenuSheet';
import {AlbumSortModes} from '../api/AlbumSort';
import {
  buildDateIndex,
  buildListIndex,
  getIndexLetter,
} from '../api/AlphabetIndex';
import * as Helpers from '../api/Helpers';

// Orders of the series (natural one, then reversed one)
const alphabeticalOrders = [
  {label: 'De A à Z', icon: 'sort-alphabetical-ascending'},
  {label: 'De Z à A', icon: 'sort-alphabetical-descending'},
];

// Sort modes of the series (criteria in Helpers.SerieSortCriteria): label and
// icon in the sort menu (the icon is also displayed with the value of the
// criterion on the series), orders, and whether the series are sorted by a
// name (title or value of the criterion: alphabetical index of the list)
export const SerieSortModes = {
  0: {
    label: 'Tri par titre',
    icon: AlbumSortModes.titre.icon,
    orders: AlbumSortModes.titre.orders,
    alphabetical: true,
  },
  1: {
    label: 'Tri par scénariste',
    icon: 'fountain-pen-tip',
    orders: alphabeticalOrders,
    alphabetical: true,
  },
  2: {
    label: 'Tri par dessinateur',
    icon: 'brush',
    orders: alphabeticalOrders,
    alphabetical: true,
  },
  3: {
    label: 'Tri par éditeur',
    icon: 'domain',
    orders: alphabeticalOrders,
    alphabetical: true,
  },
  4: {
    label: "Tri par date d'ajout",
    icon: 'calendar-clock',
    orders: AlbumSortModes.ajout.orders,
    // Index of the list by year
    byDate: true,
  },
  5: {
    label: "Tri par nombre d'albums manquants",
    icon: 'puzzle-outline',
    orders: [
      {label: "Les plus incomplètes d'abord", icon: 'sort-numeric-ascending'},
      {label: "Les moins incomplètes d'abord", icon: 'sort-numeric-descending'},
    ],
    // Index of the list by number
    byCount: true,
  },
};

// Index of a list of series sorted with this mode, as getAlbumIndex. 'values' are
// the ones of the sort criterion (null when sorted by title).
export function getSerieIndex(series, mode, values) {
  const sortMode = SerieSortModes[mode];
  // A serie deleted from the local database has no label
  const valueOf = serie =>
    !Helpers.isValid(serie)
      ? null
      : values
      ? values.get(parseInt(serie.ID_SERIE, 10))
      : Helpers.titleSortKey(serie.NOM_SERIE);
  if (!sortMode || (!values && String(mode) !== '0')) {
    return null;
  }
  if (sortMode.byDate) {
    return buildDateIndex(series, valueOf);
  }
  if (sortMode.byCount) {
    return {
      positions: buildListIndex(series, serie =>
        valueOf(serie) > 0 ? String(valueOf(serie)) : '',
      ),
      name: "Index des nombres d'albums manquants",
    };
  }
  return {
    positions: buildListIndex(series, serie => getIndexLetter(valueOf(serie))),
    name: 'Index alphabétique',
  };
}

// Sort menu of a serie list: the given sort modes (keys of SerieSortModes),
// and the reversed order switch. The menu stays open when a mode is chosen, to
// also choose the order.
export function SerieSortSheet({modes, sort}) {
  return (
    <OptionSheet
      isVisible={sort.showSortSheet}
      visibleSetter={sort.setShowSortSheet}
      title="Trier les séries"
      options={modes.map(mode => ({
        key: String(mode),
        label: SerieSortModes[mode].label,
        icon: SerieSortModes[mode].icon,
      }))}
      selectedKey={sort.sortMode}
      onSelect={sort.setSortMode}>
      <ReverseOrderCard
        orders={(SerieSortModes[sort.sortMode] ?? SerieSortModes[0]).orders}
        reversed={sort.reversed}
        onChange={sort.setReversed}
      />
    </OptionSheet>
  );
}
