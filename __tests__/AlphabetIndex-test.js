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
  getIndexLetter,
  getLetterAt,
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
