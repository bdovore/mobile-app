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

// Alphabetical index of the long lists sorted by name: a letter for each item
// (first letter of its sort key, without accent; '#' for digits and signs),
// and the position of the first item of each letter.

const removeAccents = text => {
  try {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  } catch (error) {
    return text;
  }
};

// Letter of a sort key ('' if none)
export function getIndexLetter(key) {
  if (key === null || key === undefined) {
    return '';
  }
  const text = removeAccents(String(key).trim()).toUpperCase();
  if (text === '') {
    return '';
  }
  // Ligatures are sorted as their first letter
  const letter = {Œ: 'O', Æ: 'A'}[text.charAt(0)] ?? text.charAt(0);
  return letter >= 'A' && letter <= 'Z' ? letter : '#';
}

// Position of the first item of each letter in the sorted items: Map(letter =>
// position). 'keyOf' gives the sort key of an item (no letter without key,
// e.g. series without scenarist, sorted at the end).
export function buildAlphabetIndex(items, keyOf) {
  return buildListIndex(items, item => getIndexLetter(keyOf(item)));
}

// Position of the first item of each label in the sorted items: Map(label =>
// position). 'labelOf' gives the label of an item ('' or null if none, e.g.
// albums without date, sorted at the end).
export function buildListIndex(items, labelOf) {
  const positions = new Map();
  let position = 0;
  for (const item of items ?? []) {
    const label = labelOf(item);
    if (label && !positions.has(label)) {
      positions.set(label, position);
    }
    position++;
  }
  return positions;
}

// Label of a date 'YYYY-MM-DD[ HH:MM:SS]' in the index of the lists sorted by
// date: its year ('' if none)
export function getYearLabel(date) {
  const match = /^(\d{4})-\d{2}/.exec(typeof date === 'string' ? date : '');
  return match && match[1] !== '0000' ? match[1] : '';
}

// Label of a rating (out of 10, displayed out of 5) in the index of the lists
// sorted by rating: its number of whole stars ('' if not rated)
export function getRatingLabel(rating) {
  const value = parseFloat(rating);
  if (!(value > 0)) {
    return '';
  }
  return Math.min(5, Math.floor(value / 2)) + '★';
}

// Letter of the item at a position of the list: the one of the last letter
// beginning before or at this position ('' if none)
export function getLetterAt(positions, position) {
  let letter = '';
  for (const [key, start] of positions) {
    if (start <= position) {
      letter = key;
    } else {
      break;
    }
  }
  return letter;
}
