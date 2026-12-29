/* Tests of the "Ignorer" markers of albums and series when the server
 * refuses or cannot be reached.
 */
import React from 'react';
import {Alert} from 'react-native';
import renderer, {act} from 'react-test-renderer';
import {AlbumMarkers} from '../components/AlbumMarkers';
import {AlbumGridItem} from '../components/AlbumGridItem';
import {SerieMarkers} from '../components/SerieMarkers';
import {GridMarkerButton, GridMoreButton} from '../components/GridMarkers';
import {MarkerButton} from '../components/MarkerButton';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import Toast from 'react-native-toast-message';
import {AppToast, UndoDelay, useUndone} from '../components/UndoToast';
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
  includeAlbum: jest.fn(),
  includeSerie: jest.fn(),
}));
jest.mock('../api/Helpers', () => ({
  toDict: item => item,
  checkConnection: () => true,
  checkConnectionToEdit: () => true,
  getNowDateString: () => '2026-01-01',
  convertDate: d => d,
  isValid: () => true,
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
  isSerieExcluded: jest.fn(serie => serie.IS_EXCLU == 1),
  isExcludedBySerie: jest.fn(() => false),
  setAlbumExcludedFlag: jest.fn(),
  setSerieExcludeFlag: jest.fn(),
}));

const setSerieExcludeFlag = (serie, value) => {
  serie.IS_EXCLU = value ? 1 : 0;
};

const serverFails = api =>
  api.mockImplementation((item, callback) =>
    callback({error: 'Erreur réseau'}),
  );

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isConnected = true;
  global.db = {write: fn => fn()};
  jest.clearAllMocks();
  CollectionManager.setSerieExcludeFlag.mockImplementation(setSerieExcludeFlag);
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

describe('undo of "Ignorer"', () => {
  const succeeds = (item, callback) => callback({error: ''});
  const excluded = new Set();
  const album = {
    ID_TOME: 7,
    ID_SERIE: 9,
    ID_EDITION: 1,
    TITRE_TOME: 'La Marque',
  };
  let refresh;
  let undone;

  // A list told of what is undone, and the messages of the app
  const Screen = ({children}) => {
    useUndone(undone);
    return (
      <>
        {children}
        <AppToast />
      </>
    );
  };
  const albumMarkers = () => (
    <AlbumMarkers
      item={album}
      gridMode
      showExclude
      availableWidth={500}
      refreshCallback={refresh}
    />
  );

  beforeEach(() => {
    jest.useFakeTimers();
    excluded.clear();
    refresh = jest.fn();
    undone = jest.fn();
    for (const name of [
      'excludeAlbum',
      'includeAlbum',
      'excludeSerie',
      'includeSerie',
    ]) {
      APIManager[name].mockImplementation(succeeds);
    }
    CollectionManager.isAlbumExcluded.mockImplementation(a =>
      excluded.has(a.ID_TOME),
    );
    CollectionManager.setAlbumExcludedFlag.mockImplementation((a, value) =>
      value ? excluded.add(a.ID_TOME) : excluded.delete(a.ID_TOME),
    );
  });
  afterEach(() => {
    act(() => {
      Toast.hide();
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
    CollectionManager.isAlbumExcluded.mockImplementation(() => false);
    CollectionManager.setAlbumExcludedFlag.mockImplementation(() => {});
  });

  const marker = tree =>
    tree.root
      .findAllByType(GridMarkerButton)
      .find(b => b.props.label === 'Ignorer');
  const pressMarker = tree =>
    act(async () => {
      await marker(tree).props.onPress();
    });
  const undoButton = tree =>
    tree.root
      .findAll(
        node =>
          node.props.accessibilityLabel === 'Annuler' && node.props.onPress,
      )
      .at(0);
  const pressUndo = button => act(() => button.props.onPress());
  const texts = tree =>
    tree.root
      .findAllByType('Text')
      .map(text => text.props.children)
      .flat();

  it('includes the album again', async () => {
    const tree = render(<Screen>{albumMarkers()}</Screen>);
    await pressMarker(tree);
    expect(excluded.has(7)).toBe(true);
    expect(texts(tree)).toEqual(
      expect.arrayContaining(['Album ignoré', 'La Marque', 'Annuler']),
    );
    expect(undone).not.toHaveBeenCalled();

    pressUndo(undoButton(tree));
    expect(APIManager.includeAlbum).toHaveBeenCalledTimes(1);
    expect(APIManager.includeAlbum.mock.calls[0][0]).toBe(album);
    expect(excluded.has(7)).toBe(false);
    expect(marker(tree).props.checked).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(undone).toHaveBeenCalledTimes(1);
  });

  it('still includes the album once its row is gone', async () => {
    const tree = render(<Screen>{albumMarkers()}</Screen>);
    await pressMarker(tree);
    act(() => tree.update(<Screen />));
    pressUndo(undoButton(tree));
    expect(excluded.has(7)).toBe(false);
    expect(undone).toHaveBeenCalledTimes(1);
  });

  it('does nothing if the marker was changed meanwhile', async () => {
    const tree = render(<Screen>{albumMarkers()}</Screen>);
    await pressMarker(tree);
    const button = undoButton(tree);
    global.collectionManquantsUpdated = true;
    await pressMarker(tree); // not ignored any more
    // The missing albums must be fetched again
    expect(global.collectionManquantsUpdated).toBe(false);
    expect(APIManager.includeAlbum).toHaveBeenCalledTimes(1);
    pressUndo(button);
    expect(APIManager.includeAlbum).toHaveBeenCalledTimes(1);
    expect(undone).not.toHaveBeenCalled();
  });

  it('keeps the album ignored when the server refuses to undo', async () => {
    const tree = render(<Screen>{albumMarkers()}</Screen>);
    await pressMarker(tree);
    serverFails(APIManager.includeAlbum);
    pressUndo(undoButton(tree));
    expect(excluded.has(7)).toBe(true);
    expect(undone).not.toHaveBeenCalled();
    expect(Helpers.showToast).toHaveBeenCalledWith(
      true,
      expect.any(String),
      'Erreur réseau',
    );
  });

  it('is not proposed when the server refuses to ignore the album', async () => {
    serverFails(APIManager.excludeAlbum);
    const show = jest.spyOn(Toast, 'show');
    const tree = render(<Screen>{albumMarkers()}</Screen>);
    await pressMarker(tree);
    expect(show).not.toHaveBeenCalled();
    show.mockRestore();
  });

  it('proposes to bring back the whole serie from one of its albums', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let serieExcluded = true;
    excluded.add(7);
    CollectionManager.isExcludedBySerie.mockImplementation(() => serieExcluded);
    CollectionManager.setSerieExcludeFlag.mockImplementation((serie, value) => {
      serieExcluded = value;
      excluded.clear();
    });
    const tree = render(<Screen>{albumMarkers()}</Screen>);
    expect(marker(tree).props.checked).toBe(true);
    await pressMarker(tree);
    expect(APIManager.includeAlbum).not.toHaveBeenCalled();
    expect(APIManager.includeSerie).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2];

    // Refused by the server
    serverFails(APIManager.includeSerie);
    act(() => buttons[0].onPress());
    expect(marker(tree).props.checked).toBe(true);
    expect(undone).not.toHaveBeenCalled();

    APIManager.includeSerie.mockImplementation(succeeds);
    global.collectionManquantsUpdated = true;
    act(() => buttons[0].onPress());
    expect(global.collectionManquantsUpdated).toBe(false);
    expect(APIManager.includeSerie.mock.calls[0][0].ID_SERIE).toBe(9);
    expect(marker(tree).props.checked).toBe(false);
    expect(undone).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    CollectionManager.isExcludedBySerie.mockImplementation(() => false);
    CollectionManager.setSerieExcludeFlag.mockImplementation(
      setSerieExcludeFlag,
    );
    alert.mockRestore();
  });

  describe('from the panel of a card', () => {
    const card = () => (
      <AlbumGridItem
        navigation={{push: jest.fn()}}
        item={album}
        width={150}
        showExclude
        refreshCallback={refresh}
      />
    );
    const openPanel = tree =>
      act(() => tree.root.findByType(GridMoreButton).props.onPress());
    const panel = tree => tree.root.findByType('BottomSheet');
    const pressPanelMarker = tree =>
      act(async () => {
        await panel(tree)
          .findAllByType(MarkerButton)
          .find(b => b.props.text === 'Ignorer')
          .props.onPress();
      });
    // The list may remove the card once the panel is closed
    const closePanel = (tree, next = card()) => {
      act(() => {
        panel(tree).props.modalProps.onModalHide();
        tree.update(<Screen>{next}</Screen>);
      });
      act(() => jest.advanceTimersByTime(200));
    };

    it.each([
      ['still in the list', card],
      ['removed from the list', () => null],
    ])('is proposed once the panel is closed (card %s)', async (_, next) => {
      const tree = render(<Screen>{card()}</Screen>);
      openPanel(tree);
      await pressPanelMarker(tree);
      expect(excluded.has(7)).toBe(true);
      // The button is under the finger: no message over it
      expect(undoButton(tree)).toBeUndefined();

      closePanel(tree, next());
      expect(texts(tree)).toContain('Album ignoré');
      expect(refresh).toHaveBeenCalledTimes(1);
      pressUndo(undoButton(tree));
      expect(excluded.has(7)).toBe(false);
      expect(undone).toHaveBeenCalledTimes(1);
      expect(refresh).toHaveBeenCalledTimes(2);
    });

    it('is not proposed if the album was brought back in the panel', async () => {
      const tree = render(<Screen>{card()}</Screen>);
      openPanel(tree);
      await pressPanelMarker(tree);
      await pressPanelMarker(tree);
      expect(excluded.has(7)).toBe(false);
      closePanel(tree);
      expect(undoButton(tree)).toBeUndefined();
    });

    it('shows the messages of the app over the panel', () => {
      const tree = render(<Screen>{card()}</Screen>);
      openPanel(tree);
      act(() => Toast.show({type: 'error', text1: 'Connexion nécessaire'}));
      expect(
        panel(tree)
          .findAllByType('Text')
          .some(text => text.props.children === 'Connexion nécessaire'),
      ).toBe(true);
    });
  });

  it('includes the serie again, and leaves a few seconds to do it', async () => {
    const show = jest.spyOn(Toast, 'show');
    const serie = {ID_SERIE: 3, NOM_SERIE: 'Sambre', IS_EXCLU: 0};
    const tree = render(
      <Screen>
        <SerieMarkers
          item={serie}
          gridMode
          showExclude
          refreshCallback={refresh}
        />
      </Screen>,
    );
    await pressMarker(tree);
    expect(serie.IS_EXCLU).toBe(1);
    expect(show.mock.calls[0][0]).toMatchObject({
      text1: 'Série ignorée',
      text2: 'Sambre',
      visibilityTime: UndoDelay,
    });
    pressUndo(undoButton(tree));
    expect(serie.IS_EXCLU).toBe(0);
    expect(undone).toHaveBeenCalledTimes(1);
    show.mockRestore();
  });
});
