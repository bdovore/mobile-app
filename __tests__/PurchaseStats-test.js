/* History of the purchases of the collection (purchaseHistory), computed from
 * the albums stored on the device.
 */
import {albumPrice, purchaseDate, purchaseHistory} from '../api/PurchaseStats';
import {formatCompact, formatPrice} from '../components/PurchaseChart';

jest.mock('../api/Helpers', () => ({
  pluralWord: (nb, word) => nb + ' ' + word + (nb > 1 ? 's' : ''),
}));

const now = new Date(2026, 11, 2, 15, 30); // Wednesday 2 December 2026

const album = (date, extra = {}) => ({
  DATE_ACHAT: date + ' 10:00:00',
  ...extra,
});

it('reads the purchase date and the price of an album', () => {
  expect(purchaseDate(album('2025-03-09'))).toEqual(new Date(2025, 2, 9));
  expect(purchaseDate({DATE_ACHAT: ''})).toBeNull();
  expect(purchaseDate({})).toBeNull();

  // Price set by the user, else observed price, else 0
  expect(albumPrice({cote: '12.5', PRIX_BDNET: '10'})).toBe(12.5);
  expect(albumPrice({cote: '', PRIX_BDNET: '10.95'})).toBe(10.95);
  expect(albumPrice({cote: '0', PRIX_BDNET: null})).toBe(0);
});

it('counts the purchases and gifts of the last 12 months', () => {
  const albums = [
    album('2026-12-01', {cote: '20'}),
    album('2026-12-02', {PRIX_BDNET: '15.5', FLG_CADEAU: 'O'}),
    album('2026-11-30', {PRIX_BDNET: '10'}),
    album('2026-01-15'),
    album('2025-12-31'), // 13 months ago: not shown
    album('2027-01-01'), // in the future: ignored
    {DATE_ACHAT: null},
  ];
  const months = purchaseHistory(albums, 'month', now);

  expect(months).toHaveLength(12);
  expect(months[0].label).toBe('janv. 26');
  expect(months[11]).toEqual({
    key: 'm202612',
    label: 'déc. 26',
    longLabel: 'décembre 2026',
    purchases: {count: 1, cost: 20},
    gifts: {count: 1, cost: 15.5},
  });
  expect(months[10].purchases).toEqual({count: 1, cost: 10});
  expect(months[0].purchases.count).toBe(1);
  const total = months.reduce(
    (sum, m) => sum + m.purchases.count + m.gifts.count,
    0,
  );
  expect(total).toBe(4);
});

it('groups the purchases per week starting on Monday', () => {
  const weeks = purchaseHistory(
    [album('2026-11-30'), album('2026-11-29'), album('2026-09-07')],
    'week',
    now,
  );
  expect(weeks).toHaveLength(12);
  // Week of Monday 30 November: the Sunday before belongs to the previous one
  expect(weeks[11].label).toBe('30/11');
  expect(weeks[11].longLabel).toBe('Semaine du 30/11/2026');
  expect(weeks[11].purchases.count).toBe(1);
  expect(weeks[10].label).toBe('23/11');
  expect(weeks[10].purchases.count).toBe(1);
  // 12 weeks: from the week of Monday 14 September
  expect(weeks[0].label).toBe('14/09');
});

it('shows every year since the first purchase', () => {
  const years = purchaseHistory(
    [album('2019-05-01'), album('2021-06-01'), album('2021-07-01')],
    'year',
    now,
  );
  expect(years.map(y => y.label)).toEqual([
    '2019',
    '2020',
    '2021',
    '2022',
    '2023',
    '2024',
    '2025',
    '2026',
  ]);
  expect(years[2].purchases.count).toBe(2);
  expect(years[1].purchases.count).toBe(0);

  // Empty collection: the current year only
  expect(purchaseHistory([], 'year', now).map(y => y.label)).toEqual(['2026']);
});

it('formats the prices', () => {
  expect(formatPrice(13784.7)).toBe('13\u00a0784,70\u00a0€');
  expect(formatPrice(0)).toBe('0,00\u00a0€');
  expect(formatCompact(950)).toBe('950');
  expect(formatCompact(1740)).toBe('1,7k');
  expect(formatCompact(13784.7)).toBe('14k');
});
