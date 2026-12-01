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

import {useCallback, useEffect, useState} from 'react';
import {useWindowDimensions} from 'react-native';
import SettingsManager, {GridSizes} from '../api/SettingsManager';
import {getGridItemHeight} from '../components/GridLayout';

export const MinGridColumns = 2;

export function getGridColumns(listWidth, size) {
  const target = GridSizes[size] ?? GridSizes.medium;
  return Math.max(MinGridColumns, Math.round(listWidth / target));
}

// Rendering settings of a grid list: FlatList counts rows, not items, so the
// list defaults (tuned for one album per row) would render far too many covers.
export function getGridListTuning(rowHeight, windowHeight) {
  const rowsPerScreen = Math.max(1, Math.ceil(windowHeight / rowHeight));
  return {
    initialNumToRender: rowsPerScreen + 1,
    maxToRenderPerBatch: Math.max(2, rowsPerScreen),
    windowSize: 7,
  };
}

export function makeGridItemLayout(
  itemWidth,
  nbDetails,
  fontScale,
  headerHeight = 0,
) {
  const length = getGridItemHeight(itemWidth, nbDetails, fontScale);
  return (data, index) => ({
    length,
    offset: headerHeight + length * index,
    index,
  });
}

export function useAlbumPresentation() {
  const {width, height: windowHeight, fontScale} = useWindowDimensions();
  const [listWidth, setListWidth] = useState(width);
  const [gridMode, setGridMode] = useState(() =>
    SettingsManager.getAlbumGridMode(),
  );
  const [gridSize, setGridSize] = useState(() =>
    SettingsManager.getAlbumGridSize(),
  );

  useEffect(() => SettingsManager.subscribeToGridMode(setGridMode), []);
  useEffect(() => SettingsManager.subscribeToGridSize(setGridSize), []);

  const gridColumns = getGridColumns(listWidth, gridSize);
  const itemWidth = Math.floor(listWidth / gridColumns);

  // getItemLayout for a grid list whose cards have nbDetails detail lines,
  // below a list header of headerHeight.
  const getGridItemLayout = useCallback(
    (nbDetails, headerHeight = 0) =>
      makeGridItemLayout(itemWidth, nbDetails, fontScale, headerHeight),
    [itemWidth, fontScale],
  );

  // Rendering settings to spread over the list props, for cards with nbDetails
  // detail lines. Empty in list mode, so that each screen keeps its own settings.
  const getListTuning = useCallback(
    nbDetails =>
      gridMode
        ? getGridListTuning(
            getGridItemHeight(itemWidth, nbDetails, fontScale),
            windowHeight,
          )
        : {},
    [gridMode, itemWidth, fontScale, windowHeight],
  );

  return {
    gridMode,
    gridSize,
    numColumns: gridMode ? gridColumns : 1,
    itemWidth,
    fontScale,
    getGridItemLayout,
    getListTuning,
    // Changing numColumns of a FlatList requires remounting it.
    listKey: gridMode ? `grid-${gridColumns}` : 'list',
    onLayout: event => {
      const newWidth = event.nativeEvent.layout.width;
      if (newWidth > 0) {
        setListWidth(newWidth);
      }
    },
    togglePresentation: () => SettingsManager.toggleAlbumGridMode(),
  };
}

// SectionList has no numColumns support: split each section data into rows
// of numColumns items. The original items are kept in section.items.
export function chunkSections(sections, numColumns) {
  return sections.map(section => {
    const rows = [];
    for (let i = 0; i < section.data.length; i += numColumns) {
      rows.push(section.data.slice(i, i + numColumns));
    }
    return {...section, items: section.data, data: rows};
  });
}

// Returns the items of a section, whether it has been chunked or not.
export function sectionItems(section) {
  return section.items ?? section.data;
}
