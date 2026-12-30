/* Retour des marqueurs d'album (Lu, Prêt, Ed. Num., Cadeau, Dédicace, E.O.) et
 * de série : un changement non enregistré est signalé, et hors connexion le
 * marqueur explique pourquoi rien ne se passe.
 */
import React from 'react';
import {Alert} from 'react-native';
import renderer, {act} from 'react-test-renderer';
import {AlbumMarkers} from '../components/AlbumMarkers';
import {SerieMarkers} from '../components/SerieMarkers';
import {MarkerButton} from '../components/MarkerButton';
import * as Helpers from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';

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
jest.mock('../api/Helpers', () => ({
  toDict: item => item,
  checkConnectionToEdit: jest.fn(() => true),
  getNowDateString: () => '2026-01-01',
  convertDate: d => d,
  showToast: jest.fn(),
}));
jest.mock('../api/CollectionManager', () => ({
  isAlbumInCollection: jest.fn(() => true),
  isAlbumInWishlist: jest.fn(() => false),
  isAlbumExcluded: jest.fn(() => false),
  getAlbumInWishlist: jest.fn(() => null),
  getAlbumInCollection: jest.fn(item => item),
  resetAlbumFlags: jest.fn(),
  getNbOfUserAlbumsInSerie: jest.fn(() => 2),
  setAlbumReadFlag: jest.fn(),
  setAlbumLendFlag: jest.fn(),
  setAlbumNumEdFlag: jest.fn(),
  setAlbumGiftFlag: jest.fn(),
  setAlbumDedicaceFlag: jest.fn(),
  setAlbumHeadPrintFlag: jest.fn(),
  isSerieComplete: jest.fn(() => false),
  getSerieAlbumsToWish: jest.fn(() => [{ID_TOME: 2}]),
  isSerieExcluded: jest.fn(() => false),
}));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  Helpers.checkConnectionToEdit.mockReturnValue(true);
});

let mounted = [];
afterEach(() => {
  act(() => mounted.forEach(tree => tree.unmount()));
  mounted = [];
});

const render = element => {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  mounted.push(tree);
  return tree;
};

const album = {ID_TOME: 1, ID_EDITION: 2, ID_SERIE: 3, FLG_ACHAT: 'N'};
const marker = (tree, text) =>
  tree.root.findAllByType(MarkerButton).find(b => b.props.text === text);
// Nothing returned: act would wait for the promise of an async handler, and the
// next tests would not be rendered
const press = (tree, text) =>
  act(() => {
    marker(tree, text).props.onPress();
  });

it('ne fait défiler les marqueurs que s’ils dépassent, pour laisser le balayage de la fiche', () => {
  const tree = render(<AlbumMarkers item={album} reduceMode={false} />);
  const row = () => tree.root.findAllByProps({testID: 'markers-row'})[0].props;
  const measure = (content, place) =>
    act(() => {
      row().onContentSizeChange(content, 60);
      row().onLayout({nativeEvent: {layout: {width: place}}});
    });
  measure(350, 400);
  expect(row().scrollEnabled).toBe(false);
  measure(350, 300);
  expect(row().scrollEnabled).toBe(true);
});

it.each([
  ['Lu', 'setAlbumReadFlag'],
  ['Prêt', 'setAlbumLendFlag'],
  ['Ed. Num.', 'setAlbumNumEdFlag'],
  ['Cadeau', 'setAlbumGiftFlag'],
  ['Dédicace', 'setAlbumDedicaceFlag'],
  ['E.O.', 'setAlbumHeadPrintFlag'],
])('signale « %s » non enregistré', (text, setter) => {
  const tree = render(<AlbumMarkers item={album} reduceMode={false} />);
  press(tree, text);
  expect(marker(tree, text).props.processing).toBe(true);

  const callback = CollectionManager[setter].mock.calls[0][2];
  act(() => callback({error: 'Erreur réseau'}));
  expect(marker(tree, text).props.processing).toBe(false);
  expect(Helpers.showToast).toHaveBeenCalledWith(
    true,
    `« ${text} » n'a pas pu être enregistré`,
    'Erreur réseau',
    2500,
  );
});

it('ne signale rien quand le marqueur est enregistré', () => {
  const tree = render(<AlbumMarkers item={album} reduceMode={false} />);
  press(tree, 'E.O.');
  act(() =>
    CollectionManager.setAlbumHeadPrintFlag.mock.calls[0][2]({error: ''}),
  );
  expect(Helpers.showToast).not.toHaveBeenCalled();
});

it('n’envoie rien hors connexion et le dit', () => {
  Helpers.checkConnectionToEdit.mockReturnValue(false);
  const tree = render(<AlbumMarkers item={album} reduceMode={false} />);
  press(tree, 'Lu');
  expect(CollectionManager.setAlbumReadFlag).not.toHaveBeenCalled();
  expect(marker(tree, 'Lu').props.processing).toBe(false);
  expect(Helpers.checkConnectionToEdit).toHaveBeenCalled();
});

it.each([
  ["J'ai tout !", 0],
  ['Je veux tout !', 1],
  ['Ignorer', 1],
])(
  'le marqueur de série « %s » le dit aussi hors connexion',
  (text, nbOfUserAlbums) => {
    Helpers.checkConnectionToEdit.mockReturnValue(false);
    // "J'ai tout !" is shown with no album of the serie in the collection,
    // "Ignorer" with some
    CollectionManager.getNbOfUserAlbumsInSerie.mockReturnValue(nbOfUserAlbums);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = render(
      <SerieMarkers
        item={{ID_SERIE: 3, NOM_SERIE: 'Série', IS_EXCLU: 0}}
        serieAlbums={[album]}
        showExclude
      />,
    );
    press(tree, text);
    expect(Helpers.checkConnectionToEdit).toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  },
);

describe('fiche album', () => {
  const labels = tree => [
    ...new Set(
      tree.root
        .findAll(node => node.props.accessibilityRole === 'checkbox')
        .map(node => node.props.accessibilityLabel),
    ),
  ];

  it('sépare les grands boutons des marqueurs de l’exemplaire', () => {
    const status = render(
      <AlbumMarkers item={album} reduceMode={false} part="status" />,
    );
    expect(labels(status)).toEqual(["J'ai"]);
    const copy = render(
      <AlbumMarkers item={album} reduceMode={false} part="copy" />,
    );
    expect(labels(copy)).toEqual([
      'Lu',
      'Prêt',
      'Ed. Num.',
      'Cadeau',
      'Dédicace',
      'E.O.',
    ]);
  });

  it('propose J’ai, Je veux et Ignorer pour un album non possédé', () => {
    CollectionManager.isAlbumInCollection.mockReturnValue(false);
    const tree = render(
      <AlbumMarkers
        item={album}
        reduceMode={false}
        part="status"
        showExclude
      />,
    );
    expect(labels(tree)).toEqual(["J'ai", 'Je veux', 'Ignorer']);
    CollectionManager.isAlbumInCollection.mockReturnValue(true);
  });
});
