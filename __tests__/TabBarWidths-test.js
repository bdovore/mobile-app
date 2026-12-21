/* Barre d'onglets du bas : largeur des onglets (« Ma collection » prend la
 * place dont « Plus » n'a pas besoin, pour ne plus être coupé) et pastille de
 * l'onglet actif.
 */

jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(async () => {}),
  hasSession: jest.fn(),
}));

const {TabFlex, tabStyles} = require('../routes/MainTab');

// 6 onglets visibles : 4 de largeur normale, « Ma collection » et « Plus »
const tabWidths = screenWidth => {
  const unit = screenWidth / (4 + TabFlex.wide + TabFlex.narrow);
  return {
    wide: unit * TabFlex.wide,
    normal: unit,
    narrow: unit * TabFlex.narrow,
  };
};

// Largeurs des libellés mesurées sur l'émulateur (police de 10,5 sp)
const MaCollectionLabel = 65;
const LongestOtherLabel = 59; // « À compléter »
const PlusPill = 48; // pastille de l'onglet actif

it('garde la largeur totale de la barre', () => {
  expect(TabFlex.wide + TabFlex.narrow).toBe(2);
});

it.each([360, 384, 411])(
  'affiche les libellés en entier sur un écran de %i dp',
  screenWidth => {
    const widths = tabWidths(screenWidth);
    expect(widths.wide).toBeGreaterThanOrEqual(MaCollectionLabel);
    expect(widths.normal).toBeGreaterThanOrEqual(LongestOtherLabel);
    expect(widths.narrow).toBeGreaterThanOrEqual(PlusPill);
  },
);

it("arrondit la pastille de l'onglet actif, « Plus » compris", () => {
  const pill = tabStyles.iconPill;
  expect(pill.borderRadius).toBe(pill.height / 2);
  // Sur Android, la pastille de « Plus » restait rectangulaire sans découpe
  expect(pill.overflow).toBe('hidden');
});
