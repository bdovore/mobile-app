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

// Loans of the collection: the albums lent, grouped by borrower, and the
// reminder sent to a borrower. No date: the server does not keep the one of
// the loan.

const collator =
  typeof Intl !== 'undefined' && Intl.Collator
    ? new Intl.Collator('fr', {sensitivity: 'base', numeric: true})
    : {compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0)};
const compare = (a, b) => collator.compare(String(a ?? ''), String(b ?? ''));

// Name of a borrower as typed ('' if none): spaces around are ignored
export const borrowerName = album => String(album?.NOM_PRET ?? '').trim();

// Key of the group of a borrower: the same name, whatever its case or accents
const borrowerKey = name =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');

const compareAlbums = (album1, album2) =>
  compare(album1.NOM_SERIE, album2.NOM_SERIE) ||
  (parseFloat(album1.NUM_TOME) || 0) - (parseFloat(album2.NUM_TOME) || 0) ||
  compare(album1.TITRE_TOME, album2.TITRE_TOME);

// Groups of the lent albums: [{key, borrower, email, albums}], the borrowers
// with the most albums first (then by name), the albums without borrower last
// (borrower ''). The albums of a group are sorted by serie and tome; 'email'
// is the first one given for the borrower ('' if none).
export function groupLoansByBorrower(albums) {
  const groups = new Map();
  for (const album of albums ?? []) {
    if (album?.FLG_PRET !== 'O') {
      continue;
    }
    const borrower = borrowerName(album);
    const key = borrowerKey(borrower);
    let group = groups.get(key);
    if (!group) {
      group = {key, borrower, email: '', albums: []};
      groups.set(key, group);
    }
    if (!group.email && album.EMAIL_PRET) {
      group.email = String(album.EMAIL_PRET).trim();
    }
    group.albums.push(album);
  }
  const result = [...groups.values()];
  result.forEach(group => group.albums.sort(compareAlbums));
  return result.sort(
    (group1, group2) =>
      !group1.borrower - !group2.borrower ||
      group2.albums.length - group1.albums.length ||
      compare(group1.borrower, group2.borrower),
  );
}

// Name of an album in a reminder: serie and tome, then the title when it is
// not the name of the serie
export function loanAlbumName(album) {
  const serie = String(album.NOM_SERIE ?? '').trim();
  const title = String(album.TITRE_TOME ?? '')
    .replace(/, Tome \d+$/, '')
    .trim();
  const tome = parseFloat(album.NUM_TOME) > 0 ? `, tome ${album.NUM_TOME}` : '';
  if (!serie) {
    return title;
  }
  return compare(serie, title) === 0 || !title
    ? serie + tome
    : `${serie}${tome} : ${title}`;
}

// Reminder to a borrower: subject and text of the message
export function formatLoanReminder(group) {
  const albums = group.albums;
  const hello = group.borrower ? `Bonjour ${group.borrower},` : 'Bonjour,';
  const intro =
    albums.length > 1
      ? 'Petit rappel : tu as toujours ces BD que je t’ai prêtées :'
      : 'Petit rappel : tu as toujours cette BD que je t’ai prêtée :';
  return {
    subject: albums.length > 1 ? 'Mes BD prêtées' : 'Ma BD prêtée',
    text: [
      hello,
      '',
      intro,
      ...albums.map(album => '- ' + loanAlbumName(album)),
      '',
      albums.length > 1
        ? 'Bonne lecture, et merci de me les rendre quand tu auras fini !'
        : 'Bonne lecture, et merci de me la rendre quand tu auras fini !',
    ].join('\n'),
  };
}

// Link to send the reminder by email
export function loanReminderMailUrl(group) {
  const {subject, text} = formatLoanReminder(group);
  return (
    `mailto:${encodeURIComponent(group.email)}` +
    `?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`
  );
}

// Summary of the loans: '5 albums prêtés à 3 personnes'
export function loansSummary(groups) {
  const count = groups.reduce((total, group) => total + group.albums.length, 0);
  if (count === 0) {
    return 'Aucun album prêté';
  }
  const people = groups.filter(
    group => group.borrower && group.albums.length > 0,
  ).length;
  const albums = `${count} album${count > 1 ? 's' : ''} prêté${
    count > 1 ? 's' : ''
  }`;
  return people > 0
    ? `${albums} à ${people} personne${people > 1 ? 's' : ''}`
    : albums;
}
