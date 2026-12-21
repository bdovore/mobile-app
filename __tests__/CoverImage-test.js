/* Covers are shown from the cache when they cannot be downloaded (offline, or
 * "images on WiFi only" without WiFi); the placeholder is only shown for the
 * covers which are not in the cache.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {COVER_RETRY_DELAYS, CoverImage} from '../components/CoverImage';
import SettingsManager from '../api/SettingsManager';

jest.mock('react-native-elements', () => {
  const Image = 'Image';
  return {Image};
});
jest.mock('../api/SettingsManager', () => {
  const manager = {isWifiConnected: jest.fn(() => true)};
  // Same rule as the real SettingsManager
  manager.canDownloadImages = () =>
    global.isConnected && !(global.imageOnWifi && !manager.isWifiConnected());
  return {__esModule: true, default: manager};
});
jest.mock('../api/APIManager', () => ({
  getCoverURL: (item, category) =>
    category === 2
      ? 'https://example.test/auteur/' + item.IMG_AUT
      : 'https://example.test/couv/' + item.IMG_COUV,
}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {defaultText: {}, evenSmallerText: {}, albumImageStyle: {}},
  AlbumImageHeight: 100,
  AlbumImageWidth: 70,
  FullAlbumImageHeight: 200,
  FullAlbumImageWidth: 140,
}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));

global.IS_REACT_ACT_ENVIRONMENT = true;

let tree;
const render = async () => {
  await act(async () => {
    tree = renderer.create(
      <CoverImage item={{IMG_COUV: 'a.jpg'}} category={1} />,
    );
  });
};
const image = () => tree.root.findAllByType('Image')[0];
const placeholder = () =>
  tree.root
    .findAllByType(Text)
    .some(node =>
      [].concat(node.props.children).join('').includes('non disponible'),
    );

beforeEach(() => {
  global.isConnected = true;
  global.imageOnWifi = false;
  SettingsManager.isWifiConnected.mockReturnValue(true);
});

afterEach(async () => {
  await act(async () => tree.unmount());
});

it('downloads the cover when connected', async () => {
  await render();
  expect(image().props.source).toEqual({
    uri: 'https://example.test/couv/a.jpg',
    cache: 'default',
  });
  // A download error does not show the offline placeholder
  await act(async () => image().props.onError());
  expect(image()).toBeDefined();
  expect(placeholder()).toBe(false);
});

it('shows the cached cover when offline', async () => {
  global.isConnected = false;
  await render();
  expect(image().props.source).toEqual({
    uri: 'https://example.test/couv/a.jpg',
    cache: 'only-if-cached',
  });
  expect(placeholder()).toBe(false);
});

it('shows the placeholder when offline and the cover is not cached', async () => {
  global.isConnected = false;
  await render();
  await act(async () => image().props.onError());
  expect(tree.root.findAllByType('Image')).toHaveLength(0);
  expect(placeholder()).toBe(true);
});

it('only uses the cache without WiFi when images are limited to WiFi', async () => {
  global.imageOnWifi = true;
  SettingsManager.isWifiConnected.mockReturnValue(false);
  await render();
  expect(image().props.source.cache).toBe('only-if-cached');
});

it('shows the placeholder with the colors of the dark theme', async () => {
  global.isDarkMode = true;
  try {
    global.isConnected = false;
    await render();
    await act(async () => image().props.onError());
    const text = tree.root
      .findAllByType(Text)
      .find(node =>
        [].concat(node.props.children).join('').includes('non disponible'),
      );
    const textColor = Object.assign({}, ...[].concat(text.props.style)).color;
    const background = Object.assign(
      {},
      ...[].concat(text.parent.props.style),
    ).backgroundColor;
    // Light text on a dark background (not on light grey)
    expect(textColor).toBe('#9a9a9a');
    expect(background).toBe('rgba(255,255,255,0.07)');
  } finally {
    global.isDarkMode = false;
  }
});

describe('download error', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('downloads the cover again after a delay', async () => {
    await render();
    const first = image();
    await act(async () => first.props.onError());
    await act(async () => jest.advanceTimersByTime(COVER_RETRY_DELAYS[0] - 1));
    expect(image()).toBe(first);
    await act(async () => jest.advanceTimersByTime(1));
    // Mounted again: downloaded again
    expect(image()).not.toBe(first);
    expect(image().props.source.uri).toBe('https://example.test/couv/a.jpg');
  });

  it('stops after a few attempts', async () => {
    await render();
    for (const delay of COVER_RETRY_DELAYS) {
      await act(async () => image().props.onError());
      await act(async () => jest.advanceTimersByTime(delay));
    }
    const last = image();
    await act(async () => last.props.onError());
    await act(async () => jest.advanceTimersByTime(10 * 60 * 1000));
    expect(image()).toBe(last);
  });

  it('does not download again a cover not allowed to be downloaded', async () => {
    global.isConnected = false;
    await render();
    await act(async () => image().props.onError());
    await act(async () => jest.advanceTimersByTime(COVER_RETRY_DELAYS[0]));
    expect(placeholder()).toBe(true);
  });

  it('does not download again once unmounted', async () => {
    await render();
    const setTimeoutSpy = jest.spyOn(global, 'setTimeout');
    const clearTimeoutSpy = jest.spyOn(global, 'clearTimeout');
    await act(async () => image().props.onError());
    // The timer of the next download (React has its own timers too)
    const call = setTimeoutSpy.mock.calls.findIndex(
      args => args[1] === COVER_RETRY_DELAYS[0],
    );
    const retryTimer = setTimeoutSpy.mock.results[call].value;
    await act(async () => tree.unmount());
    expect(clearTimeoutSpy).toHaveBeenCalledWith(retryTimer);
    setTimeoutSpy.mockRestore();
    clearTimeoutSpy.mockRestore();
    // afterEach unmounts it again
    tree = {unmount: () => {}};
  });
});
