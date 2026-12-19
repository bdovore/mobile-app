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

// State of a list saved in the settings (e.g. its sort or its filter): the
// value saved under 'key' in the global 'store' is restored if 'isValid'
// accepts it, at the first display or once the saved settings are loaded.
// Each change made with the returned setter is saved, then 'onChange' is
// called (not at the first display). 'isSame' tells whether two values are
// equivalent: setting an equivalent value changes nothing.
export function useSavedListState(
  store,
  key,
  defaultValue,
  {isValid = () => true, isSame = (a, b) => a === b, onChange = null} = {},
) {
  const savedValue = () => {
    const saved = SettingsManager.getListSetting(store, key);
    return saved !== undefined && saved !== null && isValid(saved)
      ? saved
      : null;
  };
  const [value, setValue] = useState(() => savedValue() ?? defaultValue);
  const changedByUser = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // The saved settings may be loaded after the list is displayed
  useEffect(() => {
    let mounted = true;
    SettingsManager.whenLoaded().then(() => {
      const saved = savedValue();
      if (mounted && saved !== null && !changedByUser.current) {
        setValue(current => (isSame(current, saved) ? current : saved));
      }
    });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, key]);

  // 'update' gives the new value from the current one
  const change = update => {
    changedByUser.current = true;
    setValue(current => {
      const next = update(current);
      return isSame(current, next) ? current : next;
    });
  };

  // Saved at each change (not at the first display), then the list is told
  const isFirstValue = useRef(true);
  useEffect(() => {
    if (isFirstValue.current) {
      isFirstValue.current = false;
      return;
    }
    if (changedByUser.current) {
      SettingsManager.setListSetting(store, key, value);
    }
    onChangeRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return [value, change];
}
