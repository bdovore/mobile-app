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

// Sort menu of an album list: the given sort modes (see AlbumSortModes), and
// the reversed order switch. 'sort' is the state given by useAlbumSort.
// 'orders' may replace the orders of some modes (ex: forthcoming albums).
// The menu stays open when a mode is chosen, to also choose the order.
export function AlbumSortSheet({modes, sort, orders, title = 'Trier'}) {
  const mode = AlbumSortModes[sort.sortMode];
  return (
    <OptionSheet
      isVisible={sort.showSortSheet}
      visibleSetter={sort.setShowSortSheet}
      title={title}
      options={modes.map(key => ({
        key,
        label: AlbumSortModes[key].label,
        icon: AlbumSortModes[key].icon,
      }))}
      selectedKey={sort.sortMode}
      onSelect={sort.setSortMode}>
      {mode ? (
        <ReverseOrderCard
          orders={orders?.[sort.sortMode] ?? mode.orders}
          reversed={sort.reversed}
          onChange={sort.setReversed}
        />
      ) : null}
    </OptionSheet>
  );
}
