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
import {useCallback, useRef} from 'react';
import {Image} from 'react-native';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import SettingsManager from '../api/SettingsManager';

// Number of covers downloaded in advance after the last visible one
export const CoverPrefetchCount = 36;

const viewabilityConfig = {itemVisiblePercentThreshold: 1};

// URLs already prefetched (or being prefetched) during this session
const prefetchedURLs = new Set();

function prefetchCover(url) {
  if (prefetchedURLs.has(url)) {
    return;
  }
  prefetchedURLs.add(url);
  Image.prefetch(url).catch(() => prefetchedURLs.delete(url));
}

// Position in 'items' of a visible item: its index for a FlatList, found from
// the item itself for a SectionList (whose indexes are relative to the section,
// and whose grid items are rows of items).
function itemPosition(viewable, items) {
  if (viewable.section === undefined) {
    return viewable.index ?? -1;
  }
  const item = Array.isArray(viewable.item)
    ? viewable.item[viewable.item.length - 1]
    : viewable.item;
  return items.indexOf(item);
}

// Downloads in the image cache the covers following the visible items of a
// list, so that they are already available when they are scrolled into view
// (a grid shows many large covers at once, which would otherwise only start
// downloading when their cell is rendered). 'items' are all the items of the
// list, in display order (for a SectionList, those of all its sections), and
// 'category' is the one of CoverImage. Returns the props to give to the list,
// none when disabled: the lists are remounted when switching between the list
// and the grid modes (changing onViewableItemsChanged is not supported), and
// a SectionList calls keyExtractor for all the visible items, headers included.
export function useCoverPrefetch(data, category, enabled = true) {
  const current = useRef({});
  current.current = {data, category, enabled};

  // Stable: a FlatList does not support changing onViewableItemsChanged
  const onViewableItemsChanged = useCallback(({viewableItems}) => {
    const {data: items, category: cat, enabled: active} = current.current;
    if (!active || !items || !SettingsManager.canDownloadImages()) {
      return;
    }
    const last = viewableItems.reduce(
      (max, viewable) => Math.max(max, itemPosition(viewable, items)),
      -1,
    );
    if (last < 0) {
      return;
    }
    const end = Math.min(items.length, last + 1 + CoverPrefetchCount);
    for (let i = last + 1; i < end; i++) {
      const item = items[i];
      if (Helpers.isValid(item)) {
        prefetchCover(APIManager.getCoverURL(item, cat));
      }
    }
  }, []);

  return enabled ? {onViewableItemsChanged, viewabilityConfig} : {};
}
