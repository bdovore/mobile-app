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

describe('tablet detection', () => {
  afterEach(() => jest.restoreAllMocks());

  it('uses the iPad flag on iOS, whatever the screen size', () => {
    const {SettingsManager} = loadSettings();
    const {Dimensions, Platform} = require('react-native');
    jest.replaceProperty(Platform, 'OS', 'ios');
    // Small screen (a phone by its size)
    jest
      .spyOn(Dimensions, 'get')
      .mockReturnValue({width: 375, height: 667, scale: 2, fontScale: 1});
    const isPad = jest.spyOn(Platform, 'isPad', 'get');
    isPad.mockReturnValue(true);
    expect(SettingsManager.isTablet()).toBe(true);
    isPad.mockReturnValue(false);
    expect(SettingsManager.isTablet()).toBe(false);
  });
});
