import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(() => Promise.resolve()),
}));

const loadSettings = () => {
  let modules;
  jest.isolateModules(() => {
    modules = {
      Helpers: require('../api/Helpers'),
      SettingsManager: require('../api/SettingsManager').default,
    };
  });
  return modules;
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('settings loading', () => {
  it('keeps a value set while loading, even equal to the default', async () => {
    // Stored by a previous launch: the collection had been downloaded
    await AsyncStorage.setItem('collectionFetched', '1');
    const {Helpers, SettingsManager} = loadSettings();
    // The local database is reset while the settings are loading
    Helpers.setAndSaveGlobal('collectionFetched', false);
    await SettingsManager.whenLoaded();
    expect(global.collectionFetched).toBe(false);
  });

  it('loads the stored values that were not set while loading', async () => {
    await AsyncStorage.setItem('collectionFetched', '1');
    const {SettingsManager} = loadSettings();
    await SettingsManager.whenLoaded();
    expect(global.collectionFetched).toBe(true);
  });
});
