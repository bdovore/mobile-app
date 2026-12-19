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

import {useEffect, useRef, useState} from 'react';

import SettingsManager from '../api/SettingsManager';

// Sort state of a list (albums: see AlbumSortModes, series: see
// SerieSortModes): sort mode, reversed order, and visibility of the sort menu.
// The sort is saved under 'key' and restored at the next launch if its mode is
// still one of 'modes'. The reversed order is kept when the mode changes.
// 'onChange' is called after each change (e.g. to go back to the top of the
// list). 'isDefault' tells whether the default sort is applied.
export function useListSort(key, modes, defaultMode, onChange = null) {
  const savedSort = () => {
    const saved = SettingsManager.getListSort(key);
    return saved && modes.some(mode => String(mode) === String(saved.mode))
      ? saved
      : null;
  };
  const [sort, setSort] = useState(
    () => savedSort() ?? {mode: defaultMode, reversed: false},
  );
  const [showSortSheet, setShowSortSheet] = useState(false);
  const changedByUser = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // The saved settings may be loaded after the list is displayed
  useEffect(() => {
    let mounted = true;
    SettingsManager.whenLoaded().then(() => {
      const saved = savedSort();
      if (mounted && saved && !changedByUser.current) {
        setSort(current =>
          String(current.mode) === String(saved.mode) &&
          current.reversed === saved.reversed
            ? current
            : saved,
        );
      }
    });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const change = update => {
    changedByUser.current = true;
    setSort(current => {
      const next = {...current, ...update};
      if (
        String(next.mode) === String(current.mode) &&
        next.reversed === current.reversed
      ) {
        return current;
      }
      return next;
    });
  };

  // Saved at each change (not at the first display), then the list is told
  const isFirstSort = useRef(true);
  useEffect(() => {
    if (isFirstSort.current) {
      isFirstSort.current = false;
      return;
    }
    if (changedByUser.current) {
      SettingsManager.setListSort(key, sort.mode, sort.reversed);
    }
    onChangeRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort]);

  return {
    sortMode: sort.mode,
    setSortMode: mode => change({mode}),
    reversed: sort.reversed,
    setReversed: reversed => change({reversed: !!reversed}),
    showSortSheet,
    setShowSortSheet,
    isDefault: String(sort.mode) === String(defaultMode) && !sort.reversed,
  };
}
