import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {AlbumMarkers} from '../components/AlbumMarkers';
import {AlbumGridItem} from '../components/AlbumGridItem';
import {
  GridMarkerButton,
  GridMoreButton,
  gridPillWidth,
} from '../components/GridMarkers';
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
  checkConnection: () => true,
  getNowDateString: () => '2026-01-01',
  convertDate: d => d,
}));
jest.mock('../api/CollectionManager', () => ({
  isAlbumInCollection: jest.fn(() => false),
  isAlbumInWishlist: jest.fn(() => false),
  isAlbumExcluded: jest.fn(() => false),
  getAlbumInWishlist: jest.fn(() => null),
  getAlbumInCollection: jest.fn(() => null),
  resetAlbumFlags: jest.fn(),
  getNbOfUserAlbumsInSerie: jest.fn(() => 0),
}));

const album = {ID_TOME: 1, ID_EDITION: 1, TITRE_TOME: 'Tome', FLG_ACHAT: 'N'};

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
});

const render = element => {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
};

const labels = tree =>
  tree.root.findAllByType(GridMarkerButton).map(b => b.props.label);

it('shows own, wish, exclude and more buttons when there is enough room', () => {
  const tree = render(
    <AlbumMarkers
      item={album}
      gridMode
      showExclude
      availableWidth={500}
      onMorePress={jest.fn()}
    />,
  );
  expect(labels(tree)).toEqual([
    "J'ai",
    'Je veux',
    'Ignorer',
    "Plus d'actions",
  ]);
  expect(
    tree.root.findAllByType(GridMarkerButton).every(b => b.props.onPress),
  ).toBe(true);
  act(() => tree.unmount());
});

it('only keeps a status badge and the more button when the cover is too narrow', () => {
  album.FLG_ACHAT = 'O';
  const tree = render(
    <AlbumMarkers
      item={album}
      gridMode
      showExclude
      availableWidth={gridPillWidth(3)}
      onMorePress={jest.fn()}
    />,
  );
  const buttons = tree.root.findAllByType(GridMarkerButton);
  expect(buttons.map(b => b.props.label)).toEqual([
    'Je veux',
    "Plus d'actions",
  ]);
  // The badge is not interactive in compact mode
  expect(buttons[0].props.onPress).toBeUndefined();
  album.FLG_ACHAT = 'N';
  act(() => tree.unmount());
});

it('hides wish for owned albums and own when requested', () => {
  CollectionManager.isAlbumInCollection.mockReturnValue(true);
  let tree = render(
    <AlbumMarkers item={album} gridMode availableWidth={500} />,
  );
  expect(labels(tree)).toEqual(["J'ai"]);
  act(() => tree.unmount());
  CollectionManager.isAlbumInCollection.mockReturnValue(false);
  tree = render(
    <AlbumMarkers item={album} gridMode showOwn={false} availableWidth={500} />,
  );
  expect(labels(tree)).toEqual(['Je veux']);
  act(() => tree.unmount());
});

it('opens the full markers panel from the more button and on long press', () => {
  const refresh = jest.fn();
  const tree = render(
    <AlbumGridItem
      navigation={{push: jest.fn()}}
      item={album}
      width={150}
      refreshCallback={refresh}
    />,
  );
  expect(tree.root.findAllByType('BottomSheet')).toHaveLength(0);
  act(() => tree.root.findByType(GridMoreButton).props.onPress());
  const sheet = tree.root.findByType('BottomSheet');
  expect(sheet.props.isVisible).toBe(true);
  const fullMarkers = sheet.findByType(AlbumMarkers);
  expect(fullMarkers.props.reduceMode).toBe(false);
  expect(fullMarkers.props.gridMode).toBeFalsy();

  // Changes made in the panel refresh the screen only once it is closed
  act(() => fullMarkers.props.refreshCallback());
  expect(refresh).not.toHaveBeenCalled();
  act(() => sheet.props.visibleSetter(false));
  act(() => sheet.props.modalProps.onModalHide());
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByType('BottomSheet')).toHaveLength(0);

  // Long press on the card
  const card = tree.root.findByProps({accessibilityLabel: 'Tome'});
  act(() => card.props.onLongPress());
  expect(tree.root.findByType('BottomSheet').props.isVisible).toBe(true);
  act(() => tree.unmount());
});
