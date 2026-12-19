/* Mocks of the native modules used by the app, which are not available when
 * running the tests with Node.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock'),
);

jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest'),
);

jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: 'DateTimePicker',
  DateTimePickerAndroid: {open: jest.fn(), dismiss: jest.fn()},
}));

jest.mock('react-native-in-app-review', () => ({
  isAvailable: jest.fn(() => true),
  RequestInAppReview: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('react-native-haptic-feedback', () => ({trigger: jest.fn()}));

jest.mock('react-native-inappbrowser-reborn', () => ({
  InAppBrowser: {
    isAvailable: jest.fn(() => Promise.resolve(false)),
    open: jest.fn(() => Promise.resolve()),
  },
}));

jest.mock('react-native-vision-camera', () => ({
  Camera: () => null,
  useCameraDevice: () => null,
  useCameraPermission: () => ({
    hasPermission: false,
    requestPermission: jest.fn(),
  }),
  useCodeScanner: () => ({}),
}));

// The local database is not opened in the tests (tests needing a database
// must provide their own implementation as global.db)
jest.mock('@op-engineering/op-sqlite', () => ({
  open: jest.fn(() => ({execute: () => new Promise(() => {})})),
}));
