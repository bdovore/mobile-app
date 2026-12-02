/* Tests of the download in advance of the covers following the visible items
 * of a grid (useCoverPrefetch).
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Image} from 'react-native';
import {CoverPrefetchCount, useCoverPrefetch} from '../hooks/useCoverPrefetch';
import SettingsManager from '../api/SettingsManager';

jest.mock('../api/SettingsManager', () => ({
  __esModule: true,
  default: {canDownloadImages: jest.fn(() => true)},
}));
jest.mock('../api/Helpers', () => ({isValid: item => !!item}));
jest.mock('../api/APIManager', () => ({
  getCoverURL: (item, category) => category + '/' + item.IMG_COUV,
}));

let props;
function List({data, category, enabled}) {
  props = useCoverPrefetch(data, category, enabled);
  return null;
}

// Items named <prefix>0, <prefix>1... (URLs are only prefetched once per session)
const makeItems = (prefix, count) =>
  Array.from({length: count}, (_, i) => ({IMG_COUV: prefix + i}));

const render = element => {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
};

const showItems = (...indexes) =>
  props.onViewableItemsChanged({
    viewableItems: indexes.map(index => ({index})),
  });

let prefetch;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  prefetch = jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
  SettingsManager.canDownloadImages.mockReturnValue(true);
});
afterEach(() => prefetch.mockRestore());

const prefetchedURLs = () => prefetch.mock.calls.map(call => call[0]);

it('prefetches the covers following the last visible item, once', () => {
  render(<List data={makeItems('a', 100)} category={1} enabled={true} />);

  showItems(0, 1, 2, 3);
  expect(prefetch).toHaveBeenCalledTimes(CoverPrefetchCount);
  expect(prefetchedURLs()[0]).toBe('1/a4');
  expect(prefetchedURLs()[CoverPrefetchCount - 1]).toBe(
    '1/a' + (3 + CoverPrefetchCount),
  );

  // Scrolling a bit further only prefetches the new covers
  prefetch.mockClear();
  showItems(4, 5, 6, 7);
  expect(prefetchedURLs()).toEqual(
    Array.from({length: 4}, (_, i) => '1/a' + (4 + CoverPrefetchCount + i)),
  );
});

it('stops at the end of the list and uses the current data and category', () => {
  const tree = render(
    <List data={makeItems('b', 3)} category={1} enabled={true} />,
  );
  const callback = props.onViewableItemsChanged;
  act(() =>
    tree.update(<List data={makeItems('c', 5)} category={0} enabled={true} />),
  );
  // The callback is stable (FlatList does not support changing it)
  expect(props.onViewableItemsChanged).toBe(callback);

  showItems(0, 1);
  expect(prefetchedURLs()).toEqual(['0/c2', '0/c3', '0/c4']);
});

it('does nothing when disabled or when images cannot be downloaded', () => {
  const tree = render(
    <List data={makeItems('d', 10)} category={1} enabled={false} />,
  );
  // No props at all: the list is not even told about its visible items
  expect(props).toEqual({});

  act(() =>
    tree.update(<List data={makeItems('d', 10)} category={1} enabled={true} />),
  );
  SettingsManager.canDownloadImages.mockReturnValue(false);
  showItems(0);
  expect(prefetch).not.toHaveBeenCalled();
});

it('prefetches a cover again after a failed download', async () => {
  prefetch.mockRejectedValueOnce(new Error('network'));
  render(<List data={makeItems('e', 2)} category={1} enabled={true} />);

  await act(async () => showItems(0));
  await act(async () => showItems(0));
  expect(prefetchedURLs()).toEqual(['1/e1', '1/e1']);
});

it('finds the position of the visible rows of a sectioned grid', () => {
  // Two sections of rows of 2 albums: [f0, f1], [f2] | [f3, f4], [f5]
  const albums = makeItems('f', 6);
  render(<List data={albums} category={1} enabled={true} />);

  props.onViewableItemsChanged({
    viewableItems: [
      {section: {}, index: 0, item: [albums[3], albums[4]]},
      {section: {}, index: 1, item: [albums[5]]},
    ],
  });
  expect(prefetch).not.toHaveBeenCalled(); // f5 is the last album

  props.onViewableItemsChanged({
    viewableItems: [{section: {}, index: 0, item: [albums[0], albums[1]]}],
  });
  expect(prefetchedURLs()).toEqual(['1/f2', '1/f3', '1/f4', '1/f5']);
});
