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

// History of the purchases of the collection (as the "L'Addition" page of the
// website), computed from the albums stored on the device: number of albums
// and their cost per week, month or year, purchases and gifts apart.

export const Granularities = {
  week: {label: 'Semaines', count: 12},
  month: {label: 'Mois', count: 12},
  year: {label: 'Années'}, // since the first purchase
};

const MonthNames = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

const MonthLongNames = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const pad = n => String(n).padStart(2, '0');

// Purchase date of an album ("YYYY-MM-DD hh:mm:ss", the server gives the date
// it was added when there is no purchase date), as a local date at midnight
export function purchaseDate(album) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(album.DATE_ACHAT ?? '');
  if (!match) {
    return null;
  }
  const date = new Date(+match[1], +match[2] - 1, +match[3]);
  return isNaN(date.getTime()) ? null : date;
}

// Price of an album: the price set by the user, else the observed price
// (PRIX_BDNET, "prix constaté" of the album screen). The albums without price
// count for 0 (the default prices of the user, used by the website, are not
// available to the app).
export function albumPrice(album) {
  const cote = parseFloat(album.cote);
  if (cote > 0) {
    return cote;
  }
  const price = parseFloat(album.PRIX_BDNET);
  return price > 0 ? price : 0;
}

export const isGift = album => album.FLG_CADEAU === 'O';

// Monday of the week of a date
const weekStart = date => {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
};

// Period containing a date: its key, short label (chart axis) and long label
function periodOf(date, granularity) {
  switch (granularity) {
    case 'week': {
      const start = weekStart(date);
      const short = pad(start.getDate()) + '/' + pad(start.getMonth() + 1);
      return {
        key: 'w' + start.getFullYear() + short,
        label: short,
        longLabel: 'Semaine du ' + short + '/' + start.getFullYear(),
      };
    }
    case 'month':
      return {
        key: 'm' + date.getFullYear() + pad(date.getMonth() + 1),
        label:
          MonthNames[date.getMonth()] +
          ' ' +
          String(date.getFullYear()).slice(2),
        longLabel: MonthLongNames[date.getMonth()] + ' ' + date.getFullYear(),
      };
    default:
      return {
        key: 'y' + date.getFullYear(),
        label: String(date.getFullYear()),
        longLabel: String(date.getFullYear()),
      };
  }
}

// Start of the period preceding the one starting at 'date'
function previousPeriod(date, granularity) {
  switch (granularity) {
    case 'week':
      return new Date(date.getFullYear(), date.getMonth(), date.getDate() - 7);
    case 'month':
      return new Date(date.getFullYear(), date.getMonth() - 1, 1);
    default:
      return new Date(date.getFullYear() - 1, 0, 1);
  }
}

function periodStart(date, granularity) {
  switch (granularity) {
    case 'week':
      return weekStart(date);
    case 'month':
      return new Date(date.getFullYear(), date.getMonth(), 1);
    default:
      return new Date(date.getFullYear(), 0, 1);
  }
}

// Periods (oldest first) up to the one of 'now', each with the number and the
// cost of the albums purchased and received as gifts:
// [{key, label, longLabel, purchases: {count, cost}, gifts: {count, cost}}]
// Weeks and months: the last ones (see Granularities). Years: from the year of
// the first purchase. The albums purchased after 'now' are ignored.
export function purchaseHistory(albums, granularity, now = new Date()) {
  const dates = [];
  for (const album of albums) {
    const date = purchaseDate(album);
    if (date && date <= now) {
      dates.push([album, date]);
    }
  }

  let count = Granularities[granularity]?.count;
  if (!count) {
    const first = Math.min(
      now.getFullYear(),
      ...dates.map(([, date]) => date.getFullYear()),
    );
    count = now.getFullYear() - first + 1;
  }

  const periods = [];
  const byKey = {};
  let start = periodStart(now, granularity);
  for (let i = 0; i < count; i++) {
    const period = {
      ...periodOf(start, granularity),
      purchases: {count: 0, cost: 0},
      gifts: {count: 0, cost: 0},
    };
    periods.unshift(period);
    byKey[period.key] = period;
    start = previousPeriod(start, granularity);
  }

  for (const [album, date] of dates) {
    const period = byKey[periodOf(date, granularity).key];
    if (period) {
      const total = isGift(album) ? period.gifts : period.purchases;
      total.count++;
      total.cost += albumPrice(album);
    }
  }
  return periods;
}
