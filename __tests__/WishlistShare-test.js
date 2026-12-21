/* Tests of the text of the wishlist sent to someone (gift ideas). */
import {Share} from 'react-native';
import {formatWishlistText, shareWishlistText} from '../api/ShareManager';

const album = (TITRE_TOME, NOM_SERIE, NUM_TOME, extra = {}) => ({
  TITRE_TOME,
  NOM_SERIE,
  NUM_TOME,
  NOM_EDITEUR: 'Dupuis',
  ...extra,
});

describe('formatWishlistText', () => {
  it('groups the albums by serie, in order, with their ISBN', () => {
    const text = formatWishlistText([
      album('Le pirate', 'Spirou', '12', {EAN_EDITION: '9782800100012'}),
      album('Norska', 'La horde du contrevent', '5', {
        NOM_EDITEUR: 'Delcourt',
        EAN_EDITION: '9782413093169',
      }),
      album('Le prisonnier', 'Spirou', '2', {
        EAN_EDITION: '',
        ISBN_EDITION: '2800100022',
      }),
      album('Testosterror', 'Testosterror', '0', {NOM_EDITEUR: ''}),
    ]);
    expect(text).toBe(
      [
        'Ma wishlist BDovore : 4 albums',
        '',
        'La horde du contrevent',
        '• T5 - Norska (Delcourt) - ISBN 9782413093169',
        '',
        'Spirou',
        '• T2 - Le prisonnier (Dupuis) - ISBN 2800100022',
        '• T12 - Le pirate (Dupuis) - ISBN 9782800100012',
        '',
        '• Testosterror',
      ].join('\n'),
    );
  });

  it('names the collection shown, and counts a single album', () => {
    const text = formatWishlistText(
      [album('Akira', 'Akira', '1', {NOM_EDITEUR: 'Glénat'})],
      'Mangas',
    );
    expect(text.split('\n')[0]).toBe('Ma wishlist BDovore (Mangas) : 1 album');
    // A serie of one album whose title is not the name of the serie
    expect(text).toContain('Akira\n• T1 - Akira (Glénat)');
  });

  it('puts the albums without number after the numbered ones', () => {
    const text = formatWishlistText([
      album('Hors-série', 'Spirou', null),
      album('Le pirate', 'Spirou', '12'),
    ]);
    expect(text.indexOf('Le pirate')).toBeLessThan(text.indexOf('Hors-série'));
  });
});

it('sends the text with the share sheet of the system', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({});
  await shareWishlistText([album('Le pirate', 'Spirou', '12')]);
  expect(share).toHaveBeenCalledWith({
    message: expect.stringContaining('• T12 - Le pirate (Dupuis)'),
  });
  share.mockRestore();
});
