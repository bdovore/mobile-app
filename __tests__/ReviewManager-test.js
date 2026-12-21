import AsyncStorage from '@react-native-async-storage/async-storage';
import InAppReview from 'react-native-in-app-review';
import * as ReviewManager from '../api/ReviewManager';

const pkg = require('../app.json');

const DAY_MS = 24 * 60 * 60 * 1000;

const usedState = (overrides = {}) => ({
  launches: ReviewManager.MIN_LAUNCHES,
  firstLaunch: Date.now() - (ReviewManager.MIN_DAYS_OF_USE + 1) * DAY_MS,
  positiveActions: ReviewManager.MIN_POSITIVE_ACTIONS,
  lastRequest: null,
  lastRequestVersion: null,
  ...overrides,
});

describe('canRequestReview', () => {
  it('accepts a user who has used the app for a while', () => {
    expect(ReviewManager.canRequestReview(usedState())).toBe(true);
  });

  it('waits for enough launches, days of use and positive actions', () => {
    expect(ReviewManager.canRequestReview(usedState({launches: 1}))).toBe(
      false,
    );
    expect(
      ReviewManager.canRequestReview(usedState({firstLaunch: Date.now()})),
    ).toBe(false);
    expect(
      ReviewManager.canRequestReview(usedState({positiveActions: 2})),
    ).toBe(false);
  });

  it('asks at most once per version and per interval', () => {
    expect(
      ReviewManager.canRequestReview(
        usedState({lastRequest: 1, lastRequestVersion: pkg.version}),
      ),
    ).toBe(false);
    expect(
      ReviewManager.canRequestReview(
        usedState({lastRequest: Date.now() - DAY_MS, lastRequestVersion: '0'}),
      ),
    ).toBe(false);
    expect(
      ReviewManager.canRequestReview(
        usedState({
          lastRequest:
            Date.now() - (ReviewManager.REQUEST_INTERVAL_DAYS + 1) * DAY_MS,
          lastRequestVersion: '0',
        }),
      ),
    ).toBe(true);
  });
});

describe('recordPositiveAction', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    await AsyncStorage.clear();
    ReviewManager.resetForTests();
    InAppReview.RequestInAppReview.mockClear();
    global.isConnected = true;
    global.forceOffline = false;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('requests the review once the conditions are met, only once', async () => {
    await AsyncStorage.setItem(
      'reviewState',
      JSON.stringify(usedState({positiveActions: 9})),
    );
    await ReviewManager.recordPositiveAction();
    await ReviewManager.recordPositiveAction();
    jest.runAllTimers();
    expect(InAppReview.RequestInAppReview).toHaveBeenCalledTimes(1);

    const saved = JSON.parse(await AsyncStorage.getItem('reviewState'));
    expect(saved.lastRequestVersion).toBe(pkg.version);
    expect(saved.positiveActions).toBe(11);
  });

  it('does not request the review of a new user', async () => {
    await ReviewManager.recordLaunch();
    await ReviewManager.recordPositiveAction();
    jest.runAllTimers();
    expect(InAppReview.RequestInAppReview).not.toHaveBeenCalled();
  });

  it('does not request the review when offline', async () => {
    global.isConnected = false;
    await AsyncStorage.setItem('reviewState', JSON.stringify(usedState()));
    await ReviewManager.recordPositiveAction();
    jest.runAllTimers();
    expect(InAppReview.RequestInAppReview).not.toHaveBeenCalled();
  });

  it('counts the launches', async () => {
    await ReviewManager.recordLaunch();
    await ReviewManager.recordLaunch();
    const saved = JSON.parse(await AsyncStorage.getItem('reviewState'));
    expect(saved.launches).toBe(2);
  });
});
