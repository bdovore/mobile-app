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

  it('synchronizes once the collection downloaded without the new fields', async () => {
    await AsyncStorage.multiSet([
      ['collectionFetched', '1'],
      ['localTimestamp', '2026-12-01 10:00:00'],
    ]);
    await loadSettings().SettingsManager.whenLoaded();
    expect(global.localTimestamp).toBeNull();
    expect(await AsyncStorage.getItem('localTimestamp')).toBeNull();
    // Still there, to be displayed
    expect(global.collectionFetched).toBe(true);

    // Synchronized, then the app is started again
    await AsyncStorage.setItem('localTimestamp', '2027-01-01 10:00:00');
    await loadSettings().SettingsManager.whenLoaded();
    expect(global.localTimestamp).toBe('2027-01-01 10:00:00');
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
    // Defined here: it does not exist when the tests run as on Android
    const isPad = jest.fn();
    const descriptor = Object.getOwnPropertyDescriptor(Platform, 'isPad');
    Object.defineProperty(Platform, 'isPad', {configurable: true, get: isPad});
    try {
      isPad.mockReturnValue(true);
      expect(SettingsManager.isTablet()).toBe(true);
      isPad.mockReturnValue(false);
      expect(SettingsManager.isTablet()).toBe(false);
    } finally {
      delete Platform.isPad;
      if (descriptor) {
        Object.defineProperty(Platform, 'isPad', descriptor);
      }
    }
  });

  it('uses the screen size on Android', () => {
    const {SettingsManager} = loadSettings();
    const {Dimensions, Platform} = require('react-native');
    jest.replaceProperty(Platform, 'OS', 'android');
    const screen = jest.spyOn(Dimensions, 'get');
    screen.mockReturnValue({width: 384, height: 832});
    expect(SettingsManager.isTablet()).toBe(false);
    screen.mockReturnValue({width: 800, height: 1280});
    expect(SettingsManager.isTablet()).toBe(true);
  });
});
