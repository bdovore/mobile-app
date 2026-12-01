/* Tests of the album type detection (CollectionManager.getAlbumType). */

jest.mock('realm', () => ({
  open: jest.fn(() => new Promise(() => {})),
  deleteFile: jest.fn(),
}));
jest.mock('../api/APIManager', () => ({}));
jest.mock('../api/Helpers', () => ({
  setAndSaveGlobal: jest.fn(),
  showToast: jest.fn(),
}));

const CollectionManager = require('../api/CollectionManager').default;

describe('getAlbumType', () => {
  it('detects the album types', () => {
    expect(CollectionManager.getAlbumType({TITRE_TOME: "L'île rouge"})).toBe(0);
    expect(
      CollectionManager.getAlbumType({
        TITRE_TOME: 'Intégrale',
        FLG_INT_TOME: 'O',
      }),
    ).toBe(1);
    expect(
      CollectionManager.getAlbumType({TITRE_TOME: 'Coffret', FLG_TYPE_TOME: 1}),
    ).toBe(2);
    expect(CollectionManager.getAlbumType({TITRE_TOME: 'Pack Spirou'})).toBe(2);
    expect(
      CollectionManager.getAlbumType({
        TITRE_TOME: "L'Apothicaire du diable - TL",
      }),
    ).toBe(3);
    expect(
      CollectionManager.getAlbumType({TITRE_TOME: 'Rédemption (TT)'}),
    ).toBe(3);
  });

  it('does not crash on an album without title', () => {
    expect(CollectionManager.getAlbumType({TITRE_TOME: null})).toBe(0);
    expect(CollectionManager.getAlbumType({})).toBe(0);
    expect(CollectionManager.getAlbumType({FLG_INT_TOME: 'O'})).toBe(1);
  });
});
