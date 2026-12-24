/* Offline indicator: connection state of SettingsManager and banner shown on
 * the main screens.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Auth from '../api/AuthManager';
import SettingsManager from '../api/SettingsManager';
import {OfflineBanner} from '../components/OfflineBanner';
import {OfflineMessage} from '../components/OfflineMessage';
import {formatSyncDate} from '../hooks/useConnectivity';

jest.mock('../api/AuthManager', () => ({
  initialize: jest.fn(async () => {}),
  hasSession: jest.fn(() => false),
}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {},
  bdovored: '#990000',
  bdovorlightred: '#e90101',
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

let tree;
let navigation;
const texts = () =>
  tree.root
    .findAllByType(Text)
    .map(node => [].concat(node.props.children).join(''));
const action = () =>
  tree.root.findAll(
    node => node.props.accessibilityRole === 'button' && node.props.onPress,
  )[0];
const render = async () => {
  await act(async () => {
    tree = renderer.create(<OfflineBanner navigation={navigation} />);
  });
};
// Update the connection state as NetInfo would do
const setNetwork = async isConnected => {
  await act(async () => {
    SettingsManager.connectionCallback({type: 'wifi', isConnected});
  });
};

beforeEach(async () => {
  navigation = {navigate: jest.fn()};
  global.forceOffline = false;
  global.isConnected = true;
  global.lastSyncDate = null;
  Auth.hasSession.mockReturnValue(false);
  jest.spyOn(console, 'debug').mockImplementation(() => {});
});

afterEach(async () => {
  if (tree) {
    await act(async () => tree.unmount());
    tree = null;
  }
  jest.restoreAllMocks();
});

describe('SettingsManager connectivity', () => {
  it('notifies the network changes', () => {
    const listener = jest.fn();
    const unsubscribe = SettingsManager.subscribeToConnectivity(listener);
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({forceOffline: false, isConnected: true}),
    );
    SettingsManager.connectionCallback({type: 'none', isConnected: false});
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({forceOffline: false, isConnected: false}),
    );
    unsubscribe();
    SettingsManager.connectionCallback({type: 'wifi', isConnected: true});
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('sends at once the requests paused after a network error', () => {
    const Network = require('../api/Network');
    Network.reportNetworkError();
    SettingsManager.connectionCallback({type: 'none', isConnected: false});
    expect(Network.getNetworkState().paused).toBe(true);
    SettingsManager.connectionCallback({type: 'wifi', isConnected: true});
    expect(Network.getNetworkState().paused).toBe(false);
  });

  it('enables the offline mode and saves it', async () => {
    const listener = jest.fn();
    const unsubscribe = SettingsManager.subscribeToConnectivity(listener);
    await SettingsManager.setForceOffline(true);
    expect(global.forceOffline).toBe(true);
    expect(global.isConnected).toBe(false);
    expect(await AsyncStorage.getItem('forceOffline')).toBe('1');
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({forceOffline: true, isConnected: false}),
    );
    // The network changes do not leave the offline mode
    SettingsManager.connectionCallback({type: 'wifi', isConnected: true});
    expect(global.isConnected).toBe(false);
    unsubscribe();
  });

  it('gets back the real connection state when leaving the offline mode', async () => {
    await SettingsManager.setForceOffline(true);
    await SettingsManager.setForceOffline(false);
    // NetInfo mock: connected
    await new Promise(resolve => setImmediate(resolve));
    expect(global.forceOffline).toBe(false);
    expect(global.isConnected).toBe(true);
    expect(await AsyncStorage.getItem('forceOffline')).toBe('0');
  });
});

describe('OfflineBanner', () => {
  it('is hidden when connected', async () => {
    await render();
    expect(tree.toJSON()).toBeNull();
  });

  it('shows a lost connection without action, and hides once connected', async () => {
    await render();
    await setNetwork(false);
    expect(texts()).toContain('Pas de connexion internet');
    expect(action()).toBeUndefined();
    await setNetwork(true);
    expect(tree.toJSON()).toBeNull();
  });

  it('proposes to log in in offline mode without session', async () => {
    global.forceOffline = true;
    global.isConnected = false;
    await render();
    expect(texts()).toContain('Mode hors ligne');
    expect(texts()).toContain('Collection enregistrée sur l’appareil');
    await act(async () => action().props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('Login');
  });

  it('proposes to get back online in offline mode with a session', async () => {
    Auth.hasSession.mockReturnValue(true);
    global.forceOffline = true;
    global.isConnected = false;
    await render();
    expect(texts()).toContain('Revenir en ligne');
    await act(async () => action().props.onPress());
    await act(async () => new Promise(resolve => setImmediate(resolve)));
    expect(global.forceOffline).toBe(false);
    expect(tree.toJSON()).toBeNull();
  });

  it('shows the last synchronization date', async () => {
    global.forceOffline = true;
    global.isConnected = false;
    global.lastSyncDate = new Date(2026, 10, 30, 14, 5).toISOString();
    await render();
    expect(texts().some(t => t.startsWith('Synchronisée le\u00a030/11'))).toBe(
      true,
    );
  });
});

describe('OfflineMessage', () => {
  const renderMessage = async onRetry => {
    await act(async () => {
      tree = renderer.create(
        <OfflineMessage
          title="Actualité indisponible hors connexion"
          navigation={navigation}
          onRetry={onRetry}
        />,
      );
    });
  };

  it('proposes to retry when the connection is lost', async () => {
    global.isConnected = false;
    const retry = jest.fn();
    await renderMessage(retry);
    expect(texts()).toContain('Actualité indisponible hors connexion');
    expect(texts()).toContain('Réessayer');
    await act(async () => action().props.onPress());
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('proposes to log in in offline mode without session', async () => {
    global.forceOffline = true;
    global.isConnected = false;
    await renderMessage(jest.fn());
    expect(texts()).toContain('Le mode hors ligne est activé.');
    await act(async () => action().props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('Login');
  });

  it('proposes to get back online in offline mode with a session', async () => {
    Auth.hasSession.mockReturnValue(true);
    global.forceOffline = true;
    global.isConnected = false;
    await renderMessage(jest.fn());
    expect(texts()).toContain('Revenir en ligne');
    await act(async () => action().props.onPress());
    expect(global.forceOffline).toBe(false);
  });
});

describe('formatSyncDate', () => {
  const now = new Date(2026, 11, 1, 10, 0);
  it('formats a date of the current year', () => {
    expect(
      formatSyncDate(new Date(2026, 10, 30, 14, 5).toISOString(), now),
    ).toBe('le\u00a030/11\u00a0à\u00a014:05');
  });
  it('adds the year of an older date', () => {
    expect(formatSyncDate(new Date(2025, 0, 2, 8, 0).toISOString(), now)).toBe(
      'le\u00a002/01/2025\u00a0à\u00a008:00',
    );
  });
  it('ignores a missing or invalid date', () => {
    expect(formatSyncDate(null, now)).toBeNull();
    expect(formatSyncDate('n/a', now)).toBeNull();
  });
});
