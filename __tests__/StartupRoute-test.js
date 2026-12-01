/* The main screen (local collection) must not be shown at startup when the
 * user is disconnected: the login screen is shown first instead.
 */

jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(async () => {}),
  hasSession: jest.fn(),
}));

const AuthManager = require('../api/AuthManager');
const {getInitialRouteName} = require('../routes/MainTab');

beforeEach(() => {
  global.forceOffline = false;
});

it('starts on the main screen with a session', () => {
  AuthManager.hasSession.mockReturnValue(true);
  expect(getInitialRouteName()).toBe('CoreTab');
});

it('starts on the login screen without session', () => {
  AuthManager.hasSession.mockReturnValue(false);
  expect(getInitialRouteName()).toBe('Login');
});

it('starts on the main screen in offline mode', () => {
  AuthManager.hasSession.mockReturnValue(false);
  global.forceOffline = true;
  expect(getInitialRouteName()).toBe('CoreTab');
});
