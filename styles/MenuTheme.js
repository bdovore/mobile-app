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

import { bdovored, bdovorlightred } from './CommonStyles';

// Palette partagée par les panneaux de menu (menu Plus, Paramètres...).
// Elle est recalculée à chaque appel pour suivre le mode sombre courant.
export function getMenuTheme() {
  const dark = !!global.isDarkMode;
  return {
    dark,
    accent: dark ? bdovorlightred : bdovored,
    sheet: dark ? '#1c1c1c' : '#f2f2f7',
    screen: dark ? '#1c1c1c' : '#ffffff',
    card: dark ? '#242424' : '#ffffff',
    border: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
    separator: dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
    text: dark ? '#f2f2f2' : '#1c1c1c',
    muted: dark ? '#9a9a9a' : '#7a7a7a',
    chip: dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.045)',
    pressed: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
    activeBg: dark ? 'rgba(233,1,1,0.14)' : 'rgba(153,0,0,0.08)',
    activeChip: dark ? 'rgba(233,1,1,0.22)' : 'rgba(153,0,0,0.14)',
    switchOff: dark ? '#4a4a4a' : '#d6d6d6',
    success: dark ? '#5fd068' : '#2e8b3e',
    successBg: dark ? 'rgba(95,208,104,0.16)' : 'rgba(46,139,62,0.12)',
    // Information to notice, without being an error (e.g. offline mode)
    warning: dark ? '#ffcc80' : '#8a5300',
    warningBg: dark ? 'rgba(255,183,77,0.14)' : '#fff3df',

  };
}

// Hauteur du bandeau de navigation principal (hors zone de sécurité du bas)
export const TabBarHeight = 60;
