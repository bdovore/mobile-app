/* Ligne "Mon exemplaire" de la fiche album : elle remplace l'ancien bouton "⋮"
 * (collé au marqueur E.O.) pour déplier la date d'achat, le prix, le mémo et
 * les infos de prêt.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {
  CopyDetailsToggle,
  getCopySummary,
} from '../components/CopyDetailsToggle';
import {AlbumMarkers} from '../components/AlbumMarkers';

jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));
jest.mock('../components/BottomSheet', () => ({BottomSheet: 'BottomSheet'}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {
    markIconEnabled: {},
    markIconDisabled: {},
    markWishIconEnabled: {},
  },
  bdovored: 'red',
  bdovorlightred: 'red',
}));
jest.mock('../api/APIManager', () => ({}));
jest.mock('../api/CollectionManager', () => ({
  isAlbumInCollection: jest.fn(() => true),
  isAlbumInWishlist: jest.fn(() => false),
  isAlbumExcluded: jest.fn(() => false),
  getAlbumInWishlist: jest.fn(() => null),
  getAlbumInCollection: jest.fn(() => null),
  resetAlbumFlags: jest.fn(),
  getNbOfUserAlbumsInSerie: jest.fn(() => 2),
}));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

const render = element => {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
};

const texts = tree =>
  tree.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));

describe('getCopySummary', () => {
  it('résume les infos saisies dans l’ordre prêt, prix, année d’achat, mémo', () => {
    expect(
      getCopySummary({
        price: '29,00',
        purchaseDate: '2021-06-24',
        comment: 'Signé',
        isBorrowed: true,
      }),
    ).toBe('prêté · 29,00 € · acheté en 2021 · mémo');
  });

  it('ignore les infos vides', () => {
    expect(getCopySummary({price: '29,00', comment: ''})).toBe('29,00 €');
    expect(
      getCopySummary({price: '', purchaseDate: '', isBorrowed: false}),
    ).toBe('');
  });
});

describe('CopyDetailsToggle', () => {
  it('affiche le titre et le résumé quand la ligne est repliée', () => {
    const tree = render(
      <CopyDetailsToggle expanded={false} summary="29,00 € · mémo" />,
    );
    expect(texts(tree)).toEqual(['Mon exemplaire', '29,00 € · mémo']);
    expect(tree.root.findByProps({name: 'chevron-down'})).toBeTruthy();
    const button = tree.root.findByProps({testID: 'copy-details-toggle'});
    expect(button.props.accessibilityState).toEqual({expanded: false});
  });

  it('masque le résumé et retourne le chevron une fois dépliée', () => {
    const tree = render(
      <CopyDetailsToggle expanded={true} summary="29,00 € · mémo" />,
    );
    expect(texts(tree)).toEqual(['Mon exemplaire']);
    expect(tree.root.findByProps({name: 'chevron-up'})).toBeTruthy();
  });

  it('n’affiche pas de résumé vide', () => {
    const tree = render(<CopyDetailsToggle expanded={false} summary="" />);
    expect(texts(tree)).toEqual(['Mon exemplaire']);
  });

  it('appelle onPress au toucher', () => {
    const onPress = jest.fn();
    const tree = render(
      <CopyDetailsToggle expanded={false} summary="" onPress={onPress} />,
    );
    act(() =>
      tree.root.findByProps({testID: 'copy-details-toggle'}).props.onPress(),
    );
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

it('les marqueurs de la fiche album n’affichent plus le bouton "⋮"', () => {
  const tree = render(
    <AlbumMarkers
      item={{ID_TOME: 1, ID_EDITION: 2, ID_SERIE: 3, FLG_ACHAT: 'N'}}
      reduceMode={false}
    />,
  );
  expect(
    tree.root.findAllByProps({name: 'MaterialIcons/more-vert'}),
  ).toHaveLength(0);
  expect(texts(tree)).toContain('E.O.');
  act(() => tree.unmount());
});
