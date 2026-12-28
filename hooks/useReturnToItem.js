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

import {useCallback, useEffect, useRef} from 'react';
import {findItem, takeLastItem} from '../components/BrowsedLists';
import {useLatestCallback} from './useLatestCallback';

// The screens refresh their list when they get the focus
export const ReturnDelay = 50;
// Rows not laid out yet: the list draws some more of them before each attempt
const RetryDelay = 100;
const MaxRetries = 10;

// Location of the index-th item of a SectionList, whose sections hold items or
// rows of items (see chunkSections)
export function getSectionLocation(sections, index) {
  let left = index;
  for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
    const {data} = sections[sectionIndex];
    for (let itemIndex = 0; itemIndex < data.length; itemIndex++) {
      left -= Array.isArray(data[itemIndex]) ? data[itemIndex].length : 1;
      if (left < 0) {
        return {sectionIndex, itemIndex};
      }
    }
  }
  return null;
}

// Back from the sheet of an album or a serie where the user went to other ones:
// the list shows the last one. 'getSiblings' is the function given to openAlbum
// or openSerie, 'sections' the ones of a SectionList, 'numColumns' the columns of
// a FlatList.
// Returns the onScrollToIndexFailed of the lists without getItemLayout.
export function useReturnToItem(
  navigation,
  listRef,
  getSiblings,
  {sections = null, numColumns = 1} = {},
) {
  const timer = useRef(null);
  const target = useRef(null);
  const retries = useRef(0);

  const scrollToTarget = useLatestCallback(() => {
    const list = listRef.current;
    const index =
      list && target.current
        ? findItem(getSiblings(), target.current.item, target.current.type)
        : -1;
    if (index < 0) {
      return;
    }
    const options = {viewPosition: 0.5, animated: false};
    if (sections) {
      const location = getSectionLocation(sections, index);
      if (location) {
        list.scrollToLocation({...location, ...options});
      }
    } else {
      list.scrollToIndex({index: Math.floor(index / numColumns), ...options});
    }
  });

  useEffect(() => {
    const cancel = () => clearTimeout(timer.current);
    const removeFocus = navigation.addListener('focus', () => {
      cancel();
      target.current = takeLastItem(getSiblings);
      retries.current = 0;
      if (target.current) {
        timer.current = setTimeout(scrollToTarget, ReturnDelay);
      }
    });
    return () => {
      cancel();
      removeFocus();
    };
  }, [navigation, getSiblings, scrollToTarget]);

  return useCallback(
    ({index, averageItemLength}) => {
      if (!target.current || retries.current >= MaxRetries) {
        return;
      }
      retries.current++;
      listRef.current?.getScrollResponder()?.scrollTo({
        y: index * averageItemLength,
        animated: false,
      });
      clearTimeout(timer.current);
      timer.current = setTimeout(scrollToTarget, RetryDelay);
    },
    [listRef, scrollToTarget],
  );
}
