/* Copyright 2021-2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
 *
 * Redistribution and use in source and binary forms, with or without modification,
 * are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software without
 *    specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
 * ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import {Dimensions, Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Helpers from '../api/Helpers';
import NetInfo from '@react-native-community/netinfo';
import * as AuthManager from './AuthManager';
import {resumeRequests} from './Network';

// Defined global parameters that are saved/restored
let globs = [
  ['autoSync', true],
  ['collectionFetched', false],
  ['collectionFieldsVersion', null],
  ['confirmDeletion', true],
  ['explicitContent', false],
  ['forceOffline', false],
  ['albumGridMode', false],
  ['albumGridSize', 'medium'],
  ['hideSponsoredLinks', false],
  ['imageOnWifi', false],
  ['lastSyncDate', null],
  ['listFilters', null],
  ['listSorts', null],
  ['localTimestamp', null],
  ['login', null],
  ['openCollection', false],
  ['showBDovoreIds', false],
  ['showExcludedAlbums', true],
  ['sponsorsList', null],
];

// To change when fields are added to the albums of the local collection: it is
// then synchronized once again, to get them. Not '0' nor '1', which are loaded
// as booleans.
export const COLLECTION_FIELDS_VERSION = '2';

// Target width (in dp) of a grid cell for each cover size setting.
export const GridSizes = {
  small: 95,
  medium: 130,
  large: 180,
};

class CSettingsManager {
  gridModeListeners = new Set();

  gridSizeListeners = new Set();

  connectivityListeners = new Set();

  // Connection state shown to the user: offline mode chosen by the user, or
  // no internet connection.
  getConnectivity() {
    return {
      forceOffline: !!global.forceOffline,
      isConnected: !global.forceOffline && !!global.isConnected,
      lastSyncDate: global.lastSyncDate ?? null,
    };
  }

  subscribeToConnectivity(listener) {
    this.connectivityListeners.add(listener);
    listener(this.getConnectivity());
    return () => this.connectivityListeners.delete(listener);
  }

  notifyConnectivity() {
    const connectivity = this.getConnectivity();
    // The requests paused after a network error are sent at once
    if (connectivity.isConnected) {
      resumeRequests();
    }
    this.connectivityListeners.forEach(listener => listener(connectivity));
  }

  // Enable or disable the offline mode chosen by the user
  async setForceOffline(value) {
    global.forceOffline = !!value;
    if (global.forceOffline) {
      global.isConnected = false;
      this.notifyConnectivity();
    } else {
      // Get back the real connection state
      this.getConnectionStatus();
    }
    await AsyncStorage.setItem('forceOffline', global.forceOffline ? '1' : '0');
  }

  getAlbumGridMode() {
    return global.albumGridMode === true || global.albumGridMode === '1';
  }

  subscribeToGridMode(listener) {
    this.gridModeListeners.add(listener);
    listener(this.getAlbumGridMode());
    return () => this.gridModeListeners.delete(listener);
  }

  notifyGridMode() {
    this.gridModeListeners.forEach(listener =>
      listener(this.getAlbumGridMode()),
    );
  }

  toggleAlbumGridMode() {
    Helpers.setAndSaveGlobal('albumGridMode', !this.getAlbumGridMode());
    this.notifyGridMode();
  }

  // Settings of the lists (see useSavedListState), saved as JSON in the
  // global 'store' (e.g. 'listSorts', 'listFilters'), by list key
  readListSettings(store) {
    try {
      const settings =
        typeof global[store] === 'string'
          ? JSON.parse(global[store])
          : global[store];
      return settings && typeof settings === 'object' ? settings : {};
    } catch (error) {
      return {};
    }
  }

  // Saved value of a list (undefined if none)
  getListSetting(store, key) {
    return this.readListSettings(store)[key];
  }

  setListSetting(store, key, value) {
    const settings = this.readListSettings(store);
    settings[key] = value;
    Helpers.setAndSaveGlobal(store, JSON.stringify(settings));
  }

  // Grid cover size: the number of columns is derived from the available width,
  // so that phones, tablets and landscape orientation all get a sensible layout.
  getAlbumGridSize() {
    return Object.prototype.hasOwnProperty.call(
      GridSizes,
      global.albumGridSize ?? '',
    )
      ? global.albumGridSize
      : 'medium';
  }

  subscribeToGridSize(listener) {
    this.gridSizeListeners.add(listener);
    listener(this.getAlbumGridSize());
    return () => this.gridSizeListeners.delete(listener);
  }

  notifyGridSize() {
    this.gridSizeListeners.forEach(listener =>
      listener(this.getAlbumGridSize()),
    );
  }

  setAlbumGridSize(size) {
    if (
      !Object.prototype.hasOwnProperty.call(GridSizes, size) ||
      size === this.getAlbumGridSize()
    ) {
      return;
    }
    Helpers.setAndSaveGlobal('albumGridSize', size);
    this.notifyGridSize();
  }

  constructor() {
    // Resolved once the saved settings and the session are loaded
    this.loaded = new Promise(resolve => {
      this.resolveLoaded = resolve;
    });
    this.initialize();
    console.debug('Settings Manager initialized');
  }

  initialize() {
    NetInfo.fetch()
      .then(state => this.connectionCallback(state))
      .catch(error => {
        console.debug(error);
      });

    // Subscribe to network change events
    NetInfo.addEventListener(this.connectionCallback);

    global.token = undefined;
    global.serverTimestamp = null;
    global.forceOffline = false;
    global.settingsLoaded = false;
    global.globalsSetWhileLoading = new Set();
    // Development only: set to true to show technical messages (downloads,
    // durations, reconnection attempts). Not saved nor shown in the settings.
    global.verbose = false;

    // Set defined parameters in global array
    globs.forEach(v => (global[v[0]] = v[1]));

    // Remember the initial values to detect changes made while loading
    const initialValues = {};
    globs.forEach(v => (initialValues[v[0]] = global[v[0]]));

    // Fetched saved values for each global variable
    AsyncStorage.multiGet(globs.map(v => v[0]))
      .then(async response => {
        const setKey = (name, value) => {
          // A value set while settings were loading (e.g. collectionFetched reset
          // after a database reset) is more recent than the stored one: keep it,
          // even when it is equal to the default value.
          if (
            global[name] !== initialValues[name] ||
            global.globalsSetWhileLoading.has(name)
          ) {
            return;
          }
          if (value !== null && value !== undefined) {
            if (value === '0' || value === '1') {
              global[name] = value === '1'; // treat value as boolean
            } else {
              global[name] = value;
            }
          }
        };
        response.forEach(v => {
          setKey(v[0], v[1]);
        });
        this.notifyGridSize();
        this.notifyGridMode();
        if (global.forceOffline) {
          // The connection state may have been set before the offline mode was
          // loaded
          global.isConnected = false;
        }
        this.notifyConnectivity();
        await this.checkCollectionFields();
        await AuthManager.initialize();
        global.settingsLoaded = true;
        this.resolveLoaded();
      })
      .catch(() => {
        global.settingsLoaded = true;
        this.resolveLoaded();
      });
  }

  // The collection downloaded by a previous version of the app lacks the new
  // fields: it is no longer considered in sync, but can still be displayed
  async checkCollectionFields() {
    if (global.collectionFieldsVersion === COLLECTION_FIELDS_VERSION) {
      return;
    }
    global.localTimestamp = null;
    global.collectionFieldsVersion = COLLECTION_FIELDS_VERSION;
    try {
      // The timestamp first: if the app stops in between, it is done again
      await AsyncStorage.removeItem('localTimestamp');
      await AsyncStorage.setItem(
        'collectionFieldsVersion',
        COLLECTION_FIELDS_VERSION,
      );
    } catch (error) {
      console.debug(error);
    }
  }

  // Wait for the saved settings and the session to be loaded
  whenLoaded() {
    return this.loaded;
  }

  // Arrow function: also used as NetInfo listener
  connectionCallback = state => {
    if (!global.forceOffline) {
      global.connectionType = state.type;
      global.isConnected =
        state.isConnected != null
          ? state.isConnected
          : state.isInternetReachable;
    }
    this.notifyConnectivity();
  };

  getConnectionStatus(callback = () => {}) {
    NetInfo.fetch()
      .then(state => {
        this.connectionCallback(state);
        if (callback) {
          callback();
        }
      })
      .catch(error => {
        console.debug(error);
      });
  }

  // Whether images may be downloaded (otherwise only the cached ones are shown)
  canDownloadImages() {
    return (
      global.isConnected && !(global.imageOnWifi && !this.isWifiConnected())
    );
  }

  isWifiConnected() {
    return (
      !global.forceOffline &&
      global.connectionType === 'wifi' &&
      global.isConnected
    );
  }

  // Returns true if device is detected as a tablet (empirical guess for Android!)
  isTablet() {
    if (Platform.OS === 'ios') {
      return Platform.isPad;
    }

    // Roughly evaluate the diagonal dimension (in inches)
    const {height, width} = Dimensions.get('screen');
    // Note that returned screen dimensions in pixels are divided by dpi
    const widthLen = width / 160;
    const heightLen = height / 160;
    const diagLen = Math.sqrt(widthLen * widthLen + heightLen * heightLen);
    // We consider a tablet larger than 7inch
    return diagLen >= 7;
    /*const pixelDensity = PixelRatio.get();
    const adjustedWidth = width * pixelDensity;
    const adjustedHeight = height * pixelDensity;
    if (pixelDensity < 2 && (adjustedWidth >= 1000 || adjustedHeight >= 1000)) {
      return true;
    }
    return pixelDensity === 2 && (adjustedWidth >= 1920 || adjustedHeight >= 1920);*/
  }
}

const SettingsManager = new CSettingsManager();

export default SettingsManager;
