/* Tests of the return to a list from the album sheet: the list shows the last
 * album reached from the sheet.
 */
import React, {useCallback, useRef} from 'react';
import renderer, {act} from 'react-test-renderer';

import {openAlbum, openSerie, setLastItem} from '../components/BrowsedLists';
import {chunkSections} from '../hooks/useAlbumPresentation';
import {
  getSectionLocation,
  ReturnDelay,
  useReturnToItem,
} from '../hooks/useReturnToItem';

const albums = Array.from({length: 20}, (_, i) => ({
  ID_TOME: i + 1,
  ID_EDITION: (i + 1) * 10,
}));
const sections = [{data: albums.slice(0, 5)}, {data: albums.slice(5)}];
const position = {viewPosition: 0.5, animated: false};

let tree;
let list;
let focus;
let getSiblings;
let onFailed;
const navigation = {
  push: jest.fn(),
  addListener: (event, listener) => {
    focus = listener;
    return () => {};
  },
};

function List({shown, options}) {
  const ref = useRef(list);
  getSiblings = useCallback(() => shown, [shown]);
  onFailed = useReturnToItem(navigation, ref, getSiblings, options);
  return null;
}
const render = (options, shown = albums) =>
  act(() => {
    tree = renderer.create(<List shown={shown} options={options} />);
  });
// Opens the first album, then reaches the given one from its sheet
const browseTo = album => {
  openAlbum(navigation, albums[0], false, getSiblings);
  setLastItem(navigation.push.mock.calls.at(-1)[1].listId, album);
};
const comeBack = () => {
  focus();
  jest.advanceTimersByTime(ReturnDelay);
};

beforeEach(() => {
  jest.useFakeTimers();
  navigation.push.mockClear();
  list = {
    scrollToIndex: jest.fn(),
    scrollToLocation: jest.fn(),
    scrollTo: jest.fn(),
    getScrollResponder: () => list,
  };
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

it('shows the last album reached, only once', () => {
  render();
  browseTo(albums[12]);
  comeBack();
  expect(list.scrollToIndex.mock.calls).toEqual([[{index: 12, ...position}]]);
  comeBack();
  expect(list.scrollToIndex).toHaveBeenCalledTimes(1);
});

it('shows the row of the album in a grid', () => {
  render({numColumns: 3});
  browseTo(albums[12]);
  comeBack();
  expect(list.scrollToIndex).toHaveBeenCalledWith({index: 4, ...position});
});

it('does not move without a change of album', () => {
  render();
  openAlbum(navigation, albums[0], false, getSiblings);
  comeBack();
  browseTo(null);
  comeBack();
  expect(list.scrollToIndex).not.toHaveBeenCalled();
});

it('does not move when the album is no more in the list', () => {
  render();
  browseTo({ID_TOME: 99, ID_EDITION: 990});
  comeBack();
  expect(list.scrollToIndex).not.toHaveBeenCalled();
});

it('finds the album under another edition', () => {
  render();
  browseTo({ID_TOME: 8, ID_EDITION: 999});
  comeBack();
  expect(list.scrollToIndex).toHaveBeenCalledWith({index: 7, ...position});
});

it('does not scroll a screen left in the meantime', () => {
  render();
  browseTo(albums[12]);
  focus();
  act(() => tree.unmount());
  jest.advanceTimersByTime(ReturnDelay);
  expect(list.scrollToIndex).not.toHaveBeenCalled();
});

it('shows the album in its section', () => {
  render({sections});
  browseTo(albums[7]);
  comeBack();
  expect(list.scrollToLocation).toHaveBeenCalledWith({
    sectionIndex: 1,
    itemIndex: 2,
    ...position,
  });
});

it('locates the albums in sections of rows', () => {
  const rows = chunkSections(sections, 3);
  expect(getSectionLocation(rows, 4)).toEqual({sectionIndex: 0, itemIndex: 1});
  expect(getSectionLocation(rows, 5)).toEqual({sectionIndex: 1, itemIndex: 0});
  expect(getSectionLocation(rows, 19)).toEqual({sectionIndex: 1, itemIndex: 4});
  expect(getSectionLocation(rows, 20)).toBeNull();
});

it('goes nearer and tries again when the row is not laid out yet', () => {
  render({sections});
  // Never laid out: gives up after some attempts
  list.scrollToLocation.mockImplementation(() =>
    onFailed({index: 10, averageItemLength: 50}),
  );
  browseTo(albums[7]);
  comeBack();
  expect(list.scrollTo).toHaveBeenCalledWith({y: 500, animated: false});
  jest.advanceTimersByTime(10000);
  expect(list.scrollToLocation).toHaveBeenCalledTimes(11);
});

it('shows the last serie reached', () => {
  // They have none of the ids of an album
  const series = [3, 4, 5].map(id => ({ID_SERIE: id, NB_TOME: 1, NB_ALBUM: 1}));
  render({}, series);
  openSerie(navigation, series[0], getSiblings);
  setLastItem(navigation.push.mock.calls.at(-1)[1].listId, series[2]);
  comeBack();
  expect(list.scrollToIndex.mock.calls).toEqual([[{index: 2, ...position}]]);
});
