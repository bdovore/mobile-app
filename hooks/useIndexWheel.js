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

import React, {useCallback, useMemo, useRef} from 'react';

import {getLetterAt} from '../api/AlphabetIndex';
import * as Helpers from '../api/Helpers';
import {AlphabetIndexWheel} from '../components/AlphabetIndexWheel';
import {ListSearchHeaderHeight} from '../components/GridLayout';

// Minimum number of items of a list to display its index: a few screens
export const MinIndexedItems = 20;

const noPositions = new Map();

// Index wheel of a long FlatList with a search header. 'buildIndex' gives the
// index of the items ({positions, name}, see getAlbumIndex and getSerieIndex) or
// null; it must be stable (useCallback) as the index is built again with it.
// The index is hidden while 'keywords' filter the list.
// Returns the wheel to render over the list (null if none), and the onScroll to
// call at each scroll of the list.
export function useIndexWheel({
  listRef,
  items,
  keywords,
  buildIndex,
  getItemLayout,
  numColumns = 1,
}) {
  const wheel = useRef(null);
  const index = useMemo(
    () =>
      keywords === '' && items?.length >= MinIndexedItems
        ? buildIndex(items)
        : null,
    [buildIndex, items, keywords],
  );
  const positions = index?.positions ?? noPositions;
  const letters = useMemo(() => [...positions.keys()], [positions]);

  // Letter of the items at the top of the list for a scroll offset
  const letterAt = useCallback(
    offset => {
      const first = getItemLayout(null, 0);
      const row = Math.max(
        0,
        Math.floor((offset - first.offset + 1) / first.length),
      );
      return getLetterAt(positions, row * numColumns);
    },
    [getItemLayout, positions, numColumns],
  );

  // Shows the first item of the letter at the top of the list
  const onSelect = letter => {
    const position = positions.get(letter);
    if (position !== undefined) {
      Helpers.safeScrollToOffset(listRef, {
        offset: getItemLayout(null, Math.floor(position / numColumns)).offset,
        animated: false,
      });
    }
  };

  const onScroll = useCallback(({nativeEvent}) => {
    wheel.current?.onScroll({
      offset: nativeEvent.contentOffset.y,
      contentHeight: nativeEvent.contentSize?.height ?? 0,
      viewHeight: nativeEvent.layoutMeasurement?.height ?? 0,
    });
  }, []);

  return {
    onScroll,
    // A single label would not help to go through the list
    indexWheel:
      letters.length > 1 ? (
        <AlphabetIndexWheel
          ref={wheel}
          accessibilityLabel={index.name}
          letters={letters}
          letterAt={letterAt}
          onSelect={onSelect}
          top={ListSearchHeaderHeight}
        />
      ) : null,
  };
}
