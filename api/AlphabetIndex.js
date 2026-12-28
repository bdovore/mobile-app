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

// Label of a date in the index of the lists covering a few months: 'MM/YY'
// ('' if the month is unknown)
export function getMonthLabel(date) {
  const year = getYearLabel(date);
  const month = year ? date.substring(5, 7) : '';
  return month >= '01' && month <= '12' ? month + '/' + year.substring(2) : '';
}

// Label of a date in the index of the lists covering a few days: 'DD/MM' (''
// if the day is unknown)
export function getDayLabel(date) {
  const day = getMonthLabel(date) ? date.substring(8, 10) : '';
  return day >= '01' && day <= '31' ? day + '/' + date.substring(5, 7) : '';
}

// Below this number of years (or months), a list is indexed by month (or day)
const MinDateLabels = 3;

// Position of the first item of each year of a list sorted by date, or of each
// month, or day, when the list only covers a short period (e.g. the news).
// 'dateOf' gives the date of an item.
export function buildDateIndex(items, dateOf) {
  const build = (labelOf, name) => ({
    positions: buildListIndex(items, item => labelOf(dateOf(item))),
    name,
  });
  const years = build(getYearLabel, 'Index des années');
  if (years.positions.size >= MinDateLabels) {
    return years;
  }
  const months = build(getMonthLabel, 'Index des mois');
  if (months.positions.size >= MinDateLabels) {
    return months;
  }
  const days = build(getDayLabel, 'Index des jours');
  // The most precise one, unless the months or days are unknown
  return [days, months, years].reduce((best, index) =>
    index.positions.size > best.positions.size ? index : best,
  );
}

// Position of the first item of each ten of a list sorted by rank ('10' for the
// ten first ranks, then '20'...), from the last rank if reversed
export function buildRankIndex(items, reversed = false) {
  const count = items?.length ?? 0;
  let position = 0;
  return buildListIndex(items, () => {
    const rank = reversed ? count - position : position + 1;
    position++;
    return String(Math.ceil(rank / 10) * 10);
  });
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
