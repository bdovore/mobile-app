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

// In-app review: asks the user to rate the app with the native dialog of the
// store (StoreKit on iOS, Play In-App Review on Android).
//
// The request is only made at a positive moment (after an album has been added
// to the collection), for a user who has used the app for a while, and at most
// once per version and per REQUEST_INTERVAL_DAYS. The stores also apply their
// own quotas, so the dialog may not be displayed even when requested: the
// result never tells whether the user rated the app or not.

import {Linking, Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import InAppReview from 'react-native-in-app-review';

const pkg = require('../app.json');

const STORAGE_KEY = 'reviewState';

export const MIN_LAUNCHES = 5;
export const MIN_DAYS_OF_USE = 7;
export const MIN_POSITIVE_ACTIONS = 10;
export const REQUEST_INTERVAL_DAYS = 120;
// Lets the album added toast and the screen update before the dialog
const REQUEST_DELAY_MS = 1500;

const DAY_MS = 24 * 60 * 60 * 1000;

const IOS_APP_ID = '1519677181';
const ANDROID_PACKAGE = 'com.mobileapp.bdovore';

const defaultState = () => ({
  launches: 0,
  firstLaunch: Date.now(),
  positiveActions: 0,
  lastRequest: null,
  lastRequestVersion: null,
});

let state = null;
let requestPending = false;

async function loadState() {
  if (!state) {
    try {
      const saved = await AsyncStorage.getItem(STORAGE_KEY);
      state = {...defaultState(), ...(saved ? JSON.parse(saved) : {})};
    } catch (error) {
      state = defaultState();
    }
  }
  return state;
}

async function saveState() {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.debug('Unable to save the review state: ' + error);
  }
}

// To be called once per launch of the app
export async function recordLaunch() {
  await loadState();
  state.launches += 1;
  await saveState();
}

// Whether the review can be requested now, given the usage of the app
export function canRequestReview(s, now = Date.now(), version = pkg.version) {
  if (!s) {
    return false;
  }
  if (s.launches < MIN_LAUNCHES || s.positiveActions < MIN_POSITIVE_ACTIONS) {
    return false;
  }
  if (now - s.firstLaunch < MIN_DAYS_OF_USE * DAY_MS) {
    return false;
  }
  if (s.lastRequestVersion === version) {
    return false;
  }
  if (s.lastRequest && now - s.lastRequest < REQUEST_INTERVAL_DAYS * DAY_MS) {
    return false;
  }
  return true;
}

function isAvailable() {
  try {
    return InAppReview.isAvailable();
  } catch (error) {
    return false;
  }
}

// To be called after an action showing that the user enjoys the app: the
// review is requested if all the conditions are met.
export async function recordPositiveAction() {
  await loadState();
  state.positiveActions += 1;
  await saveState();

  if (requestPending || global.forceOffline || !global.isConnected) {
    return;
  }
  if (!canRequestReview(state) || !isAvailable()) {
    return;
  }

  requestPending = true;
  state.lastRequest = Date.now();
  state.lastRequestVersion = pkg.version;
  await saveState();

  setTimeout(async () => {
    try {
      await InAppReview.RequestInAppReview();
      console.debug('In-app review flow finished');
    } catch (error) {
      console.debug('In-app review error: ' + error);
    } finally {
      requestPending = false;
    }
  }, REQUEST_DELAY_MS);
}

// Opens the page of the app in the store, to let the user write a review
export function openStorePage() {
  if (Platform.OS === 'ios') {
    Linking.openURL(
      `https://apps.apple.com/app/id${IOS_APP_ID}?action=write-review`,
    ).catch(() => {});
  } else {
    Linking.openURL(`market://details?id=${ANDROID_PACKAGE}`).catch(() =>
      Linking.openURL(
        `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`,
      ).catch(() => {}),
    );
  }
}

// For the tests
export function resetForTests() {
  state = null;
  requestPending = false;
}
