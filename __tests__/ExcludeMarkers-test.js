/* Tests of the "Ignorer" markers of albums and series when the server
 * refuses or cannot be reached.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {AlbumMarkers} from '../components/AlbumMarkers';
import {SerieMarkers} from '../components/SerieMarkers';
import {GridMarkerButton} from '../components/GridMarkers';
import {MarkerButton} from '../components/MarkerButton';
import * as APIManager from '../api/APIManager';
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
jest.mock('../api/APIManager', () => ({
  excludeAlbum: jest.fn(),
  excludeSerie: jest.fn(),
}));
jest.mock('../api/Helpers', () => ({
  toDict: item => item,
  checkConnection: () => true,
  checkConnectionToEdit: () => true,
  getNowDateString: () => '2026-01-01',
  convertDate: d => d,
  showToast: jest.fn(),
}));
jest.mock('../api/CollectionManager', () => ({
  isAlbumInCollection: jest.fn(() => false),
  isAlbumInWishlist: jest.fn(() => false),
  isAlbumExcluded: jest.fn(() => false),
  getAlbumInWishlist: jest.fn(() => null),
  getAlbumInCollection: jest.fn(() => null),
  resetAlbumFlags: jest.fn(),
  getNbOfUserAlbumsInSerie: jest.fn(() => 2),
  isSerieComplete: jest.fn(() => false),
  getSerieAlbumsToWish: jest.fn(() => []),
  isSerieExcluded: jest.fn(() => false),
  setAlbumExcludedFlag: jest.fn(),
  setSerieExcludeFlag: jest.fn(),
}));

const serverFails = api =>
  api.mockImplementation((item, callback) =>
    callback({error: 'Erreur réseau'}),
  );

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isConnected = true;
  global.db = {write: fn => fn()};
  jest.clearAllMocks();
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

it('stops the album "Ignorer" button and reports the error when the server fails', async () => {
  serverFails(APIManager.excludeAlbum);
  const tree = render(
    <AlbumMarkers
      item={{ID_TOME: 1, ID_EDITION: 1, FLG_ACHAT: 'N'}}
      gridMode
      showExclude
      availableWidth={500}
    />,
  );
  const button = () =>
    tree.root
      .findAllByType(GridMarkerButton)
      .find(b => b.props.label === 'Ignorer');

  await act(async () => {
    await button().props.onPress();
  });

  expect(button().props.processing).toBe(false);
  expect(Helpers.showToast).toHaveBeenCalledWith(
    true,
    expect.any(String),
    'Erreur réseau',
  );
  expect(CollectionManager.setAlbumExcludedFlag).not.toHaveBeenCalled();
});

it('stops the serie "Ignorer" button and keeps the serie unchanged when the server fails', async () => {
  serverFails(APIManager.excludeSerie);
  const serie = {ID_SERIE: 1, IS_EXCLU: 0};
  const tree = render(
    <SerieMarkers item={serie} serieAlbums={[]} showExclude />,
  );
  const button = () =>
    tree.root.findAllByType(MarkerButton).find(b => b.props.text === 'Ignorer');

  await act(async () => {
    await button().props.onPress();
  });

  expect(button().props.processing).toBe(false);
  expect(button().props.checked).toBe(false);
  expect(CollectionManager.setSerieExcludeFlag).not.toHaveBeenCalled();
  expect(Helpers.showToast).toHaveBeenCalledWith(
    true,
    expect.any(String),
    'Erreur réseau',
  );
});
