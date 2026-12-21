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
  borrowerName,
  formatLoanReminder,
  groupLoansByBorrower,
  loanAlbumName,
  loanReminderMailUrl,
  loansSummary,
} from '../api/Loans';

const album = (id, serie, tome, borrower, extra = {}) => ({
  ID_TOME: id,
  NOM_SERIE: serie,
  NUM_TOME: tome,
  TITRE_TOME: tome ? `${serie}, Tome ${tome}` : serie,
  FLG_PRET: 'O',
  NOM_PRET: borrower,
  EMAIL_PRET: '',
  ...extra,
});

describe('groupLoansByBorrower', () => {
  it('groups the lent albums by borrower, the biggest groups first', () => {
    const groups = groupLoansByBorrower([
      album(1, 'Blake et Mortimer', 29, 'Bruno'),
      album(2, 'Astérix', 4, 'Alice'),
      album(3, 'Kariba', 0, ''),
      album(4, 'Astérix', 2, ' alice ', {EMAIL_PRET: 'alice@example.org'}),
      album(5, 'Druuna', 3, 'Chloé'),
      album(6, 'Tintin', 19, 'Alice', {FLG_PRET: 'N'}),
      album(7, 'XIII', 1, null),
    ]);
    expect(groups.map(group => group.borrower)).toEqual([
      'Alice',
      'Bruno',
      'Chloé',
      '',
    ]);
    // Same borrower whatever the case and spaces; albums by serie and tome
    expect(groups[0].albums.map(a => a.ID_TOME)).toEqual([4, 2]);
    expect(groups[0].email).toBe('alice@example.org');
    expect(groups[1].email).toBe('');
    // Albums without borrower, at the end
    expect(groups[3].albums.map(a => a.ID_TOME)).toEqual([3, 7]);
  });

  it('merges the names with or without accents', () => {
    const groups = groupLoansByBorrower([
      album(1, 'A', 1, 'Chloé'),
      album(2, 'B', 1, 'chloe'),
    ]);
    expect(groups.length).toBe(1);
    expect(groups[0].borrower).toBe('Chloé');
  });

  it('gives no group without albums lent', () => {
    expect(groupLoansByBorrower([])).toEqual([]);
    expect(groupLoansByBorrower(null)).toEqual([]);
    expect(borrowerName({NOM_PRET: '  Léo '})).toBe('Léo');
    expect(borrowerName(null)).toBe('');
  });
});

describe('reminder', () => {
  it('names the albums with their serie and tome', () => {
    expect(loanAlbumName(album(1, 'Astérix', 4, ''))).toBe('Astérix, tome 4');
    expect(
      loanAlbumName({
        NOM_SERIE: 'Blake et Mortimer',
        NUM_TOME: 29,
        TITRE_TOME: 'Huit heures à Berlin',
      }),
    ).toBe('Blake et Mortimer, tome 29 : Huit heures à Berlin');
    expect(loanAlbumName({NOM_SERIE: 'Kariba', TITRE_TOME: 'Kariba'})).toBe(
      'Kariba',
    );
    expect(loanAlbumName({TITRE_TOME: 'Sans série'})).toBe('Sans série');
  });

  it('lists the albums of the borrower', () => {
    const [group] = groupLoansByBorrower([
      album(1, 'Astérix', 4, 'Alice'),
      album(2, 'Astérix', 2, 'Alice', {EMAIL_PRET: 'alice@example.org'}),
    ]);
    const {subject, text} = formatLoanReminder(group);
    expect(subject).toBe('Mes BD prêtées');
    expect(text).toBe(
      [
        'Bonjour Alice,',
        '',
        'Petit rappel : tu as toujours ces BD que je t’ai prêtées :',
        '- Astérix, tome 2',
        '- Astérix, tome 4',
        '',
        'Bonne lecture, et merci de me les rendre quand tu auras fini !',
      ].join('\n'),
    );
    const url = loanReminderMailUrl(group);
    expect(url.startsWith('mailto:alice%40example.org?subject=')).toBe(true);
    expect(decodeURIComponent(url.split('&body=')[1])).toBe(text);
  });

  it('speaks of a single album', () => {
    const {subject, text} = formatLoanReminder({
      borrower: '',
      albums: [album(1, 'Kariba', 0, '')],
    });
    expect(subject).toBe('Ma BD prêtée');
    expect(text).toContain('Bonjour,');
    expect(text).toContain('cette BD que je t’ai prêtée');
    expect(text).toContain('me la rendre');
  });
});

it('sums up the loans', () => {
  expect(loansSummary([])).toBe('Aucun album prêté');
  expect(
    loansSummary([
      {borrower: 'Alice', albums: [{}, {}]},
      {borrower: 'Bruno', albums: [{}]},
      {borrower: '', albums: [{}]},
    ]),
  ).toBe('4 albums prêtés à 2 personnes');
  expect(loansSummary([{borrower: 'Alice', albums: [{}]}])).toBe(
    '1 album prêté à 1 personne',
  );
  expect(loansSummary([{borrower: '', albums: [{}]}])).toBe('1 album prêté');
  // Borrower who gave everything back
  expect(
    loansSummary([
      {borrower: 'Alice', albums: [{}]},
      {borrower: 'Bruno', albums: []},
    ]),
  ).toBe('1 album prêté à 1 personne');
});
