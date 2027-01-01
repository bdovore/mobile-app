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

import {compareNames} from './Helpers';

// Private details of a copy owned by the user: shelf, condition, seller, for
// sale, and limited edition. They are optional, and attached to an edition.

// Field of the local database => parameter of majcollection
export const CopyDetailParams = {
  ETAGERE: 'etagere',
  ETAT: 'etat',
  VENDEUR: 'vendeur',
  FLG_A_VENDRE: 'flg_a_vendre',
  FLG_TIRAGE_LIMITE: 'flg_tirage_limite',
  NUM_EXEMPLAIRE: 'num_exemplaire',
  NB_TIRAGE: 'nb_tirage',
};

// Conditions, from the best to the worst
export const CopyConditions = [
  {value: 5, label: 'Comme neuf'},
  {value: 4, label: 'Très bon état'},
  {value: 3, label: 'Bon état'},
  {value: 2, label: 'État moyen'},
  {value: 1, label: 'Mauvais état'},
];

// Longest texts accepted by the server
export const CopyTextLengths = {
  ETAGERE: 100,
  VENDEUR: 150,
  NUM_EXEMPLAIRE: 30,
};

const MAX_PRINT_RUN = 4294967295;

const isFlag = field => field.startsWith('FLG_');

// Value of a detail to save in the local database, null if there is none.
// Throws an error, with a message for the user, if the server would refuse it.
export function parseCopyDetail(field, value) {
  const text = String(value ?? '').trim();
  if (isFlag(field)) {
    return value === true || text === 'O' ? 'O' : 'N';
  }
  if (text === '') {
    return null;
  }
  if (field === 'ETAT') {
    const condition = CopyConditions.find(({value: id}) => String(id) === text);
    if (!condition) {
      throw new Error('État inconnu.');
    }
    return condition.value;
  }
  if (field === 'NB_TIRAGE') {
    const number = /^\d{1,10}$/.test(text) ? parseInt(text, 10) : 0;
    if (number < 1 || number > MAX_PRINT_RUN) {
      throw new Error('Le tirage doit être un entier positif.');
    }
    return number;
  }
  const maxLength = CopyTextLengths[field];
  // Counted in characters, as the server does
  if (Array.from(text).length > maxLength) {
    throw new Error(`Ce champ est limité à ${maxLength} caractères.`);
  }
  return text;
}

// Parameters of majcollection for the given fields of an album, an empty text
// clearing the value. The server keeps the details that are not given: only the
// ones changed by the user must be sent, as the local ones may be outdated.
export function getCopyDetailParams(album, fields) {
  const params = {};
  for (const field of fields) {
    if (field in CopyDetailParams) {
      params[CopyDetailParams[field]] = String(
        album[field] ?? (isFlag(field) ? 'N' : ''),
      );
    }
  }
  return params;
}

// A digital edition has no shelf nor condition
export const isPhysicalCopy = album => album?.FLG_NUM !== 'O';

// Values already used in the albums owned for a text detail (shelf, seller),
// the most used first
export function getCopyDetailSuggestions(albums, field) {
  const counts = new Map();
  for (const album of albums) {
    const text = String(album[field] ?? '').trim();
    if (text) {
      counts.set(text, (counts.get(text) ?? 0) + 1);
    }
  }
  return [...counts]
    .sort(
      ([text1, count1], [text2, count2]) =>
        count2 - count1 || compareNames(text1, text2),
    )
    .map(([text]) => text);
}
