/* Tests of the sort state of the lists (useListSort): the sort chosen for a
 * list is saved, and restored at the next launch.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(() => Promise.resolve()),
}));

const modes = ['titre', 'serie', 'ajout'];

// A new launch: the settings are loaded again from the storage
const launch = () => {
  let modules;
  jest.isolateModules(() => {
    // Same React as the test renderer
    jest.doMock('react', () => React);
    // Loaded first, as in the app (Helpers and SettingsManager import each other)
    require('../api/Helpers');
    modules = {
      SettingsManager: require('../api/SettingsManager').default,
      useListSort: require('../hooks/useListSort').useListSort,
    };
  });
  return modules;
};

let tree;
const sorts = {};
// Displays lists using the hook; sorts[key] is the sort state of each list
const render = (useListSort, lists) => {
  const List = ({storageKey, onChange}) => {
    sorts[storageKey] = useListSort(storageKey, modes, 'ajout', onChange);
    return null;
  };
  act(() => {
    tree = renderer.create(
      <>
        {lists.map(({key, onChange}) => (
          <List key={key} storageKey={key} onChange={onChange} />
        ))}
      </>,
    );
  });
};
// Waits for the saved settings, then for the hook to apply them
const settingsLoaded = async SettingsManager => {
  await act(async () => {
    await SettingsManager.whenLoaded();
    await Promise.resolve();
  });
};
const stored = async () => JSON.parse(await AsyncStorage.getItem('listSorts'));

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  await AsyncStorage.clear();
});

afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
});

it('uses the default sort when none is saved', async () => {
  const {SettingsManager, useListSort} = launch();
  render(useListSort, [{key: 'wishlist'}]);
  await settingsLoaded(SettingsManager);
  expect(sorts.wishlist.sortMode).toBe('ajout');
  expect(sorts.wishlist.reversed).toBe(false);
  expect(sorts.wishlist.isDefault).toBe(true);
});

it('saves the sort of each list at each change', async () => {
  const {SettingsManager, useListSort} = launch();
  render(useListSort, [{key: 'wishlist'}, {key: 'news.0'}]);
  await settingsLoaded(SettingsManager);
  act(() => sorts.wishlist.setSortMode('titre'));
  act(() => sorts.wishlist.setReversed(true));
  act(() => sorts['news.0'].setSortMode('serie'));
  expect(sorts.wishlist.isDefault).toBe(false);
  expect(await stored()).toEqual({
    wishlist: {mode: 'titre', reversed: true},
    'news.0': {mode: 'serie', reversed: false},
  });
});

it('restores the saved sort of each list at the next launch', async () => {
  await AsyncStorage.setItem(
    'listSorts',
    JSON.stringify({
      wishlist: {mode: 'titre', reversed: true},
      'news.0': {mode: 'serie', reversed: false},
    }),
  );
  const {SettingsManager, useListSort} = launch();
  // The lists are displayed before the settings are loaded
  render(useListSort, [{key: 'wishlist'}, {key: 'news.0'}, {key: 'news.1'}]);
  await settingsLoaded(SettingsManager);
  expect(sorts.wishlist.sortMode).toBe('titre');
  expect(sorts.wishlist.reversed).toBe(true);
  expect(sorts['news.0'].sortMode).toBe('serie');
  expect(sorts['news.0'].reversed).toBe(false);
  // Nothing saved for this list
  expect(sorts['news.1'].isDefault).toBe(true);

  // Lists displayed once the settings are loaded get their sort at once
  act(() => tree.unmount());
  render(useListSort, [{key: 'wishlist'}]);
  expect(sorts.wishlist.sortMode).toBe('titre');
});

it('ignores a saved mode that is no longer in the menu', async () => {
  await AsyncStorage.setItem(
    'listSorts',
    JSON.stringify({wishlist: {mode: 'inconnu', reversed: true}}),
  );
  const {SettingsManager, useListSort} = launch();
  render(useListSort, [{key: 'wishlist'}]);
  await settingsLoaded(SettingsManager);
  expect(sorts.wishlist.sortMode).toBe('ajout');
  expect(sorts.wishlist.reversed).toBe(false);
});

it('ignores saved sorts that cannot be read', async () => {
  await AsyncStorage.setItem('listSorts', '{illisible');
  const {SettingsManager, useListSort} = launch();
  render(useListSort, [{key: 'wishlist'}]);
  await settingsLoaded(SettingsManager);
  expect(sorts.wishlist.isDefault).toBe(true);
  // A new sort replaces them
  act(() => sorts.wishlist.setSortMode('serie'));
  expect(await stored()).toEqual({wishlist: {mode: 'serie', reversed: false}});
});

it('keeps the sort chosen while the settings were loading', async () => {
  await AsyncStorage.setItem(
    'listSorts',
    JSON.stringify({wishlist: {mode: 'titre', reversed: true}}),
  );
  const {SettingsManager, useListSort} = launch();
  render(useListSort, [{key: 'wishlist'}]);
  act(() => sorts.wishlist.setSortMode('serie'));
  await settingsLoaded(SettingsManager);
  expect(sorts.wishlist.sortMode).toBe('serie');
  expect(sorts.wishlist.reversed).toBe(false);
});

it('tells each change of the sort, not the first display', async () => {
  const {SettingsManager, useListSort} = launch();
  const onChange = jest.fn();
  render(useListSort, [{key: 'wishlist', onChange}]);
  await settingsLoaded(SettingsManager);
  expect(onChange).not.toHaveBeenCalled();

  // Same sort: nothing to do
  act(() => sorts.wishlist.setSortMode('ajout'));
  act(() => sorts.wishlist.setReversed(false));
  expect(onChange).not.toHaveBeenCalled();

  act(() => sorts.wishlist.setSortMode('titre'));
  expect(onChange).toHaveBeenCalledTimes(1);
  act(() => sorts.wishlist.setReversed(true));
  expect(onChange).toHaveBeenCalledTimes(2);
});
