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
import {SectionHeaderHeight} from '../components/SectionHeader';
import {getSectionRow} from '../components/SectionListLayout';

// Minimum number of items of a list to display its index: a few screens
export const MinIndexedItems = 20;

const noPositions = new Map();

// Index wheel of a long FlatList with a search header, or of a SectionList with
// sticky headers ('sections', 'items' being all their items). 'buildIndex' gives the
// index of the items ({positions, name}, see getAlbumIndex and getSerieIndex) or
// null; it must be stable (useCallback) as the index is built again with it.
// The index is hidden while 'keywords' filter the list.
// Returns the wheel to render over the list (null if none), and the onScroll to
// call at each scroll of the list.
export function useIndexWheel({
  listRef,
  items,
  sections = null,
  keywords = '',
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

  // The sticky header of a section covers the top of the list
  const covered = sections ? SectionHeaderHeight : 0;

  // Offset of the row of the first item of each letter, and the one where the
  // letter begins: at the next row if this one begins with another letter
  const {offsets, starts} = useMemo(() => {
    const result = {offsets: new Map(), starts: new Map()};
    positions.forEach((position, letter) => {
      const row = sections
        ? getSectionRow(sections, position)
        : {
            index: Math.floor(position / numColumns),
            column: position % numColumns,
          };
      if (row) {
        const {offset, length} = getItemLayout(sections, row.index);
        result.offsets.set(letter, offset);
        result.starts.set(
          letter,
          position === 0
            ? -Infinity
            : row.column > 0
            ? offset + length
            : offset,
        );
      }
    });
    return result;
  }, [getItemLayout, numColumns, positions, sections]);

  // Letter of the items at the top of the list for a scroll offset
  const letterAt = useCallback(
    offset => getLetterAt(starts, offset + covered + 1),
    [covered, starts],
  );

  // Shows the first item of the letter at the top of the list
  const onSelect = letter => {
    if (!offsets.has(letter)) {
      return;
    }
    const offset = offsets.get(letter) - covered;
    if (sections) {
      // A SectionList has no scrollToOffset
      listRef.current
        ?.getScrollResponder()
        ?.scrollTo({y: offset, animated: false});
    } else {
      Helpers.safeScrollToOffset(listRef, {offset, animated: false});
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
          top={sections ? covered : ListSearchHeaderHeight}
        />
      ) : null,
  };
}
