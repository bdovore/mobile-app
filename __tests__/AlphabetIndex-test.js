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

import {
  buildAlphabetIndex,
  buildDateIndex,
  buildListIndex,
  buildRankIndex,
  getIndexLetter,
  getLetterAt,
  getMonthLabel,
  getRatingLabel,
  getYearLabel,
} from '../api/AlphabetIndex';

describe('getIndexLetter', () => {
  it.each([
    ['Astérix', 'A'],
    ['astérix', 'A'],
    ['Élfes', 'E'],
    ['  Zorro', 'Z'],
    ['Œuvres', 'O'],
    ['æther', 'A'],
    ['13 rue de l’espoir', '#'],
    ["'Allo", '#'],
    ['', ''],
    ['   ', ''],
    [null, ''],
    [undefined, ''],
    [2024, '#'],
  ])('%p gives %p', (key, letter) => {
    expect(getIndexLetter(key)).toBe(letter);
  });
});

it('gives the position of the first item of each letter', () => {
  const items = ['1984', 'Alix', 'Astérix', null, 'Blake', 'Écho', 'Zorglub'];
  const positions = buildAlphabetIndex(items, item => item);
  expect([...positions.entries()]).toEqual([
    ['#', 0],
    ['A', 1],
    ['B', 4],
    ['E', 5],
    ['Z', 6],
  ]);
  expect(buildAlphabetIndex(null, item => item).size).toBe(0);
});

it('gives the letter of the item at a position', () => {
  const positions = new Map([
    ['#', 0],
    ['A', 2],
    ['C', 5],
  ]);
  expect(getLetterAt(positions, 0)).toBe('#');
  expect(getLetterAt(positions, 1)).toBe('#');
  expect(getLetterAt(positions, 2)).toBe('A');
  expect(getLetterAt(positions, 4)).toBe('A');
  expect(getLetterAt(positions, 500)).toBe('C');
  expect(getLetterAt(new Map([['B', 3]]), 0)).toBe('');
  expect(getLetterAt(new Map(), 0)).toBe('');
});

describe('index of the lists sorted by date or rating', () => {
  it.each([
    ['2024-03-12 10:22:01', '2024'],
    ['1987-01-01', '1987'],
    ['0000-00-00', ''],
    ['0000-00-00 00:00:00', ''],
    ['', ''],
    [null, ''],
    [undefined, ''],
    ['12/03/2024', ''],
  ])('the year of %p is %p', (date, label) => {
    expect(getYearLabel(date)).toBe(label);
  });

  it.each([
    [10, '5★'],
    ['9.5', '4★'],
    [8, '4★'],
    [7.9, '3★'],
    [1, '0★'],
    [12, '5★'],
    [0, ''],
    ['0', ''],
    [null, ''],
    [undefined, ''],
    ['abc', ''],
  ])('the stars of the rating %p are %p', (rating, label) => {
    expect(getRatingLabel(rating)).toBe(label);
  });

  it('gives the position of the first item of each label, in the list order', () => {
    const dates = [
      '2026-05-01',
      '2026-01-02',
      '2024-12-31',
      '2026-03-03', // not sorted: only its first position counts
      '2019-07-14',
      null,
      '0000-00-00',
    ];
    const positions = buildListIndex(dates, getYearLabel);
    expect([...positions.entries()]).toEqual([
      ['2026', 0],
      ['2024', 2],
      ['2019', 4],
    ]);
    expect(getLetterAt(positions, 3)).toBe('2024');
    expect(buildListIndex(null, getYearLabel).size).toBe(0);
  });
});

describe('index of the lists of a few months', () => {
  it.each([
    ['2026-10-01', '10/26'],
    ['2027-01-15 08:00:00', '01/27'],
    ['2026-00-00', ''], // unknown month
    ['0000-00-00', ''],
    [null, ''],
  ])('the month of %p is %p', (date, label) => {
    expect(getMonthLabel(date)).toBe(label);
  });

  const labels = index => [...index.positions.entries()];

  it('indexes the months when there are only one or two years', () => {
    const dates = ['2027-02-01', '2026-12-31', '2026-12-01', '2026-02-01'];
    const index = buildDateIndex(dates, date => date);
    // The same month of two years has two labels
    expect(labels(index)).toEqual([
      ['02/27', 0],
      ['12/26', 1],
      ['02/26', 3],
    ]);
    expect(index.name).toBe('Index des mois');
  });

  it('indexes the days when there are only one or two months', () => {
    const dates = ['2027-02-01', '2027-01-20', '2027-01-20', '2027-01-06'];
    const index = buildDateIndex(dates, date => date);
    expect(labels(index)).toEqual([
      ['01/02', 0],
      ['20/01', 1],
      ['06/01', 3],
    ]);
    expect(index.name).toBe('Index des jours');
  });

  it('keeps the months or the years when the days are unknown', () => {
    const months = ['2027-02-00', '2027-01-00'];
    expect(labels(buildDateIndex(months, date => date))).toEqual([
      ['02/27', 0],
      ['01/27', 1],
    ]);
    const years = ['2027-00-00', '2026-00-00'];
    expect(labels(buildDateIndex(years, date => date))).toEqual([
      ['2027', 0],
      ['2026', 1],
    ]);
  });

  it('indexes the years from three years', () => {
    const dates = ['2026-12-01', '2025-12-31', '2025-02-01', '2019-02-01'];
    const index = buildDateIndex(dates, date => date);
    expect(labels(index)).toEqual([
      ['2026', 0],
      ['2025', 1],
      ['2019', 3],
    ]);
    expect(index.name).toBe('Index des années');
  });

  it('has no label without any date', () => {
    expect(buildDateIndex([null, ''], date => date).positions.size).toBe(0);
  });
});

it('indexes the ranks by ten, in both directions', () => {
  const items = new Array(25).fill({});
  expect([...buildRankIndex(items).entries()]).toEqual([
    ['10', 0],
    ['20', 10],
    ['30', 20],
  ]);
  expect([...buildRankIndex(items, true).entries()]).toEqual([
    ['30', 0],
    ['20', 5],
    ['10', 15],
  ]);
  expect(buildRankIndex(null).size).toBe(0);
});
