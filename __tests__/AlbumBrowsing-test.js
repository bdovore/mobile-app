/* Tests of the change of album from the album sheet, opened from a list: with
 * a swipe (to the left for the next one) or with the buttons under the cover.
 */
import React, {useState} from 'react';
import {Animated, Dimensions, Text, TextInput} from 'react-native';
import {State} from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import renderer, {act} from 'react-test-renderer';

import * as APIManager from '../api/APIManager';
import CollectionManager from '../api/CollectionManager';
import {
  getBrowsedItems,
  openAlbum,
  takeLastItem,
} from '../components/BrowsedLists';
import {BROWSE_FETCH_DELAY} from '../components/SwipePager';
import AlbumScreen from '../screens/AlbumScreen';
import {rebuildSheet} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';

jest.mock('../components/AlbumMarkers', () => ({AlbumMarkers: 'AlbumMarkers'}));
jest.mock('../components/AchatSponsorIcon', () => ({
  AchatSponsorIcon: 'AchatSponsorIcon',
}));
jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/MenuSheet', () => ({OptionSheet: 'OptionSheet'}));
jest.mock('../panels/CommentsPanel', () => 'CommentsPanel');
jest.mock('../panels/UserCommentPanel', () => 'UserCommentPanel');
jest.mock('../api/APIManager', () => ({
  fetchSimilAlbums: jest.fn(),
  fetchAlbumComments: jest.fn(),
  fetchExcludeStatusOfSerieAlbums: jest.fn(),
  getAlbumCoverURL: () => 'cover',
}));
jest.mock('../api/CollectionManager', () => ({
  isAlbumInCollection: jest.fn(() => false),
  getAlbumInCollection: jest.fn(() => null),
  getFirstAlbumEditionOfSerieInCollection: jest.fn(album => album),
  getNbOfUserAlbumsInSerie: () => 1,
  fetchAlbumEditions: jest.fn(),
  getAlbumEditionsInCollection: () => [],
  setAlbumComment: jest.fn(),
  getUserRating: () => 0,
}));

const albums = [1, 2, 3].map(id => ({
  ID_TOME: id,
  ID_EDITION: id * 10,
  ID_SERIE: 100,
  TITRE_TOME: 'Album ' + id,
  NOM_SERIE: 'Série',
}));

let tree;
let navigation;
let getSiblings;
// Keeps the params of the screen, as the navigation does
function Screen({params: initialParams}) {
  const [params, setParams] = useState(initialParams);
  navigation.setParams = changes => setParams(prev => ({...prev, ...changes}));
  return <AlbumScreen route={{params}} navigation={navigation} />;
}

const open = (item, siblings, fromSerie = true) =>
  act(async () => {
    getSiblings = () => siblings;
    openAlbum(navigation, item, fromSerie, getSiblings);
    tree = renderer.create(
      <Screen params={navigation.push.mock.calls[0][1]} />,
    );
  });
// Step by step: the screen is only rendered at the end of each act
const wait = async (time = 1000) => {
  for (let left = time; left > 0; left -= 20) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(Math.min(left, 20));
    });
  }
};
// In the sheet shown, not in the ones prepared beside
const sheet = () =>
  tree.root.findAllByProps({testID: 'pager-page'})[0] ?? tree.root;
const textsOf = node =>
  node.findAllByType(Text).map(text => [].concat(text.props.children).join(''));
const texts = () => textsOf(sheet());
const shown = () => texts().filter(text => /^Album \d$/.test(text));
const prepared = () =>
  tree.root
    .findAll(
      node =>
        node.props.testID === 'pager-neighbour' &&
        typeof node.type === 'string',
    )
    .map(node => textsOf(node).find(text => /^Album \d$/.test(text)));
const cover = () =>
  sheet().find(
    node =>
      node.props.accessibilityLabel === 'Agrandir la couverture' &&
      node.props.onPress,
  );
// Proposed to the screen readers, which cannot swipe
const browseActions = () =>
  cover().props.accessibilityActions?.map(action => action.label);
const browse = actionName =>
  cover().props.onAccessibilityAction({nativeEvent: {actionName}});
const swipe = async (translationX, velocityX = 0) => {
  await act(async () => {
    fireGestureHandler(getByGestureTestId('pager-pan'), [
      {state: State.BEGAN, translationX: 0},
      {state: State.ACTIVE, translationX: 0},
      {translationX},
      {state: State.END, translationX, velocityX},
    ]);
  });
  await wait();
};
// Distance between a sheet (the one shown by default) and the screen
const offset = (testID = 'pager-page') =>
  tree.root
    .findAllByProps({testID})[0]
    .props.style[1].transform[0].translateX.__getValue();

// The native animations do not move anything here
const {timing} = Animated;
jest
  .spyOn(Animated, 'timing')
  .mockImplementation((value, config) =>
    timing(value, {...config, useNativeDriver: false}),
  );

// As at the launch of the app
beforeAll(() => rebuildSheet());

beforeEach(() => {
  // The gestures are updated in a microtask after each render
  jest.useFakeTimers({doNotFake: ['queueMicrotask']});
  jest.clearAllMocks();
  global.isConnected = true;
  global.localTimestamp = global.serverTimestamp = '2026-12-20 10:00:00';
  navigation = {push: jest.fn(), addListener: () => () => {}};
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
  jest.useRealTimers();
});

it('shows the next album with a swipe to the left, the previous one to the right', async () => {
  await open(albums[0], albums);
  // The position is not written: the cover comes first
  expect(texts()).not.toContain('1 / 3');
  await swipe(-400);
  expect(shown()).toEqual(['Album 2']);
  expect(browseActions()).toEqual(['Album précédent', 'Album suivant']);
  expect(offset()).toBe(0);
  await swipe(400);
  expect(shown()).toEqual(['Album 1']);
  // The same screen is used: the back button goes back to the serie
  expect(navigation.push).toHaveBeenCalledTimes(1);
});

it('accepts a short and fast swipe, but not a short and slow one', async () => {
  await open(albums[0], albums);
  await swipe(-40, -100);
  expect(shown()).toEqual(['Album 1']);
  expect(offset()).toBe(0);
  await swipe(-40, -1500);
  expect(shown()).toEqual(['Album 2']);
});

it('keeps the album when the finger goes back before leaving the screen', async () => {
  await open(albums[0], albums);
  await swipe(-400, 1500);
  expect(shown()).toEqual(['Album 1']);
  expect(offset()).toBe(0);
});

it('stays on the first and the last albums', async () => {
  await open(albums[0], albums);
  await swipe(400);
  expect(shown()).toEqual(['Album 1']);
  expect(offset()).toBe(0);
  await swipe(-400);
  await swipe(-400);
  await swipe(-400);
  expect(shown()).toEqual(['Album 3']);
  expect(offset()).toBe(0);
  expect(browseActions()).toEqual(['Album précédent']);
});

it('prepares the sheets around the one shown, without asking for their data', async () => {
  await open(albums[1], albums);
  expect(prepared()).toEqual([]);
  await wait();
  expect(prepared()).toEqual(['Album 1', 'Album 3']);
  expect(APIManager.fetchSimilAlbums.mock.calls.map(c => c[0])).toEqual([2]);
  // The next sheet is already there: it is not created again when shown
  const {fetchAlbumEditions, isAlbumInCollection} = CollectionManager;
  isAlbumInCollection.mockClear();
  await swipe(-400);
  expect(shown()).toEqual(['Album 3']);
  expect(prepared()).toEqual(['Album 2']);
  expect(
    isAlbumInCollection.mock.calls.filter(c => c[0].ID_TOME === 3),
  ).toHaveLength(0);
  // Back to an album already loaded: nothing more is asked
  await swipe(400);
  expect(fetchAlbumEditions).toHaveBeenCalledTimes(2);
});

it('moves the next sheet beside the current one during the swipe', async () => {
  await open(albums[0], albums);
  await wait();
  const {width} = Dimensions.get('window');
  expect(offset('pager-neighbour')).toBe(width);
  const moves = [];
  const setValue = jest
    .spyOn(Animated.Value.prototype, 'setValue')
    .mockImplementation(function (value) {
      setValue.mockRestore();
      this.setValue(value);
      moves.push([offset(), offset('pager-neighbour')]);
    });
  await swipe(-100, 0);
  expect(moves).toEqual([[-100, width - 100]]);
});

it('changes the album from a screen reader, even quickly', async () => {
  await open(albums[0], albums);
  expect(browseActions()).toEqual(['Album suivant']);
  await act(async () => {
    browse('next');
    browse('next');
    // There is no more album
    browse('next');
  });
  await wait();
  expect(shown()).toEqual(['Album 3']);
  expect(offset()).toBe(0);
});

it('stays on the album shown when the screen is rotated', async () => {
  await open(albums[0], albums);
  await swipe(-400);
  await act(async () =>
    tree.root
      .findAllByProps({testID: 'pager'})[0]
      .props.onLayout({nativeEvent: {layout: {width: 1000}}}),
  );
  expect(shown()).toEqual(['Album 2']);
  expect(offset()).toBe(0);
});

it('shows the edition owned of the album reached', async () => {
  CollectionManager.getFirstAlbumEditionOfSerieInCollection.mockImplementation(
    album => ({...album, ID_EDITION: 99}),
  );
  await open(albums[0], albums);
  await swipe(-400);
  expect(CollectionManager.fetchAlbumEditions.mock.calls.at(-1)[0]).toEqual({
    ...albums[1],
    ID_EDITION: 99,
  });
  CollectionManager.getFirstAlbumEditionOfSerieInCollection.mockImplementation(
    album => album,
  );
});

it('opens the edition owned from a serie listing another one', async () => {
  // Same album, another edition: found in the list anyway
  await open({...albums[1], ID_EDITION: 99}, albums);
  expect(browseActions()).toEqual(['Album précédent', 'Album suivant']);
});

it('goes through each edition of the other lists', async () => {
  const editions = [albums[0], {...albums[0], ID_EDITION: 11}, albums[1]];
  await open(editions[0], editions, false);
  expect(browseActions()).toEqual(['Album suivant']);
  await swipe(-400);
  expect(browseActions()).toEqual(['Album précédent', 'Album suivant']);
  expect(CollectionManager.fetchAlbumEditions.mock.calls.at(-1)[0]).toEqual(
    editions[1],
  );
  expect(
    CollectionManager.getFirstAlbumEditionOfSerieInCollection,
  ).not.toHaveBeenCalled();
});

it('only gives plain values to the navigation, whatever the list', () => {
  const list = Array.from({length: 5000}, (_, i) => ({
    ...albums[0],
    ID_TOME: i + 1,
  }));
  openAlbum(navigation, list[4000], false, () => list);
  const [, params] = navigation.push.mock.calls[0];
  expect(params).toEqual({
    item: list[4000],
    dontShowSerieScreen: false,
    listId: expect.any(Number),
    listIndex: 4000,
  });
  expect(getBrowsedItems(params.listId)).toHaveLength(5000);
});

it('forgets the oldest lists', () => {
  for (let i = 0; i < 21; i++) {
    openAlbum(navigation, albums[0], false, () => albums);
  }
  const ids = navigation.push.mock.calls.map(call => call[1].listId);
  expect(getBrowsedItems(ids[0])).toEqual([]);
  expect(getBrowsedItems(ids[1])).toHaveLength(3);
});

it('asks nothing to the server for the albums only passed by', async () => {
  await open(albums[0], albums);
  // The first one is opened as usual
  expect(APIManager.fetchSimilAlbums.mock.calls.map(c => c[0])).toEqual([1]);
  for (let i = 0; i < 2; i++) {
    await act(async () => browse('next'));
    // Time of the animations only
    await wait(BROWSE_FETCH_DELAY - 1);
  }
  await wait();
  expect(shown()).toEqual(['Album 3']);
  expect(APIManager.fetchSimilAlbums.mock.calls.map(c => c[0])).toEqual([1, 3]);
  expect(APIManager.fetchExcludeStatusOfSerieAlbums).toHaveBeenCalledTimes(2);
});

it('saves the memo being typed before changing the album', async () => {
  CollectionManager.isAlbumInCollection.mockReturnValue(true);
  CollectionManager.getAlbumInCollection.mockImplementation(album => ({
    ...album,
    comment: 'Mémo ' + album.ID_TOME,
  }));
  await open(albums[0], albums);
  await act(async () =>
    tree.root.findByProps({testID: 'copy-details-toggle'}).props.onPress(),
  );
  const memo = tree.root
    .findAllByType(TextInput)
    .find(field => field.props.value === 'Mémo 1');
  await act(async () => memo.props.onChangeText('Nouveau'));
  await swipe(-400);
  expect(CollectionManager.setAlbumComment).toHaveBeenCalledTimes(1);
  const [savedAlbum, text] = CollectionManager.setAlbumComment.mock.calls[0];
  expect(savedAlbum.ID_TOME).toBe(1);
  expect(text).toBe('Nouveau');
  CollectionManager.isAlbumInCollection.mockReturnValue(false);
  CollectionManager.getAlbumInCollection.mockReturnValue(null);
});

it('goes once through an album listed twice', async () => {
  await open(albums[0], [albums[0], albums[1], albums[0], albums[2]]);
  await swipe(-400);
  expect(shown()).toEqual(['Album 2']);
  await swipe(-400);
  expect(shown()).toEqual(['Album 3']);
  expect(browseActions()).toEqual(['Album précédent']);
});

it.each([
  ['opened from elsewhere', undefined],
  ['alone in its serie', [albums[0]]],
  ['missing in the list', [albums[1], albums[2]]],
])('has nothing to browse for an album %s', async (_, siblings) => {
  await open(albums[0], siblings);
  expect(shown()).toEqual(['Album 1']);
  expect(browseActions()).toBeUndefined();
});

it('tells the list the last album reached, once', async () => {
  await open(albums[0], albums);
  expect(takeLastItem(getSiblings)).toBeNull();
  await swipe(-400);
  await swipe(-400);
  expect(takeLastItem(getSiblings)).toEqual({item: albums[2], type: 'album'});
  expect(takeLastItem(getSiblings)).toBeNull();
});

it('lets the list where it is when the user comes back to the album opened', async () => {
  await open(albums[0], albums);
  await swipe(-400);
  await swipe(400);
  expect(takeLastItem(getSiblings)).toBeNull();
});

it.each([true, false])(
  'writes the titles of the similar albums in the colour of the theme (dark: %s)',
  async dark => {
    global.isDarkMode = dark;
    APIManager.fetchSimilAlbums.mockImplementation((id, callback) =>
      callback({
        items: [{ID_TOME: 9, ID_EDITION: 90, TITRE_TOME: 'Voisin'}],
        error: '',
      }),
    );
    await open(albums[0], albums);
    await wait();
    const title = sheet()
      .findAllByType(Text)
      .find(text => text.props.children === 'Voisin');
    expect(title.props.style.color).toBe(getMenuTheme().text);
    APIManager.fetchSimilAlbums.mockReset();
    delete global.isDarkMode;
  },
);
