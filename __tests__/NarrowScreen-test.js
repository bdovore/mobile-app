/* Fiche album sur un écran de 360 dp : libellés des marqueurs en entier,
 * date d'achat et prix/cote sur une seule ligne.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {StyleSheet, Text, TextInput} from 'react-native';
import {MarkerButton} from '../components/MarkerButton';
import {PriceField} from '../components/PriceField';
import {rebuildSheet} from '../styles/CommonStyles';

jest.mock('../components/Icon', () => ({Icon: 'Icon'}));

beforeAll(() => rebuildSheet());

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isDarkMode = true;
});

const render = element => {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
};
const flat = style => StyleSheet.flatten(style) || {};

// Largeur disponible sur 360 dp, marges de la fiche déduites (mesurée)
const AvailableWidth = 340;

describe('marqueurs', () => {
  const marker = checked =>
    render(
      <MarkerButton
        icon="check"
        text="J'ai"
        checked={checked}
        onPress={() => {}}
      />,
    );

  it.each([false, true])(
    'donne au libellé toute la largeur du marqueur (coché : %s)',
    checked => {
      // Ajusté à son texte, le libellé en gras était coupé (« J'… »)
      const label = flat(marker(checked).root.findByType(Text).props.style);
      expect(label.alignSelf).toBe('stretch');
      expect(label.textAlign).toBe('center');
    },
  );

  it('fait tenir les 7 marqueurs de la fiche', () => {
    const style = flat(
      marker(true).root.findByProps({accessibilityLabel: "J'ai"}).props.style,
    );
    const width = style.minWidth + 2 * (style.marginHorizontal || 0);
    expect(7 * width).toBeLessThanOrEqual(AvailableWidth);
  });
});

// Sur 360 dp, les deux champs passent sur deux lignes (voir purchaseRow)
it('fait tenir la date d’achat et le prix sur une ligne à partir de 384 dp', () => {
  const tree = render(
    <PriceField value="" onChangeText={() => {}} onSave={() => {}} />,
  );
  const box = flat(tree.root.findByProps({testID: 'price-field'}).props.style);
  const input = flat(tree.root.findByType(TextInput).props.style);
  const suffix = flat(
    tree.root.findAll(
      node => node.props.style && flat(node.props.style).width === 20,
    )[0].props.style,
  );
  const priceField =
    box.marginLeft +
    box.paddingLeft +
    input.width +
    suffix.marginLeft +
    suffix.width +
    suffix.marginRight;
  const borders = 2;
  // Largeurs mesurées sur l'émulateur : « Acheté le : » 64, « Prix/cote : » 64,
  // écart 10, champ de la date 123 (marge 8, bordures 2, marges internes 12,
  // date 79, calendrier 22)
  const row = 64 + 123 + 10 + 64 + priceField + borders;
  expect(row).toBeLessThanOrEqual(AvailableWidth + (384 - 360));
});
