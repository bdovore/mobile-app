/* Tests of the user dashboard and collection statistics screens when the
 * server requests fail (they were crashing on the error result).
 */

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: new Proxy({}, { get: () => ({}) }),
}));
jest.mock('../components/CoverImage', () => ({ CoverImage: () => null }));
jest.mock('../components/Icon', () => ({ Icon: () => null }));
jest.mock('../components/LoadingIndicator', () => {
  const { Text } = require('react-native');
  return { LoadingIndicator: () => <Text>LOADING</Text> };
});
jest.mock('../components/CollapsableSection', () => ({
  CollapsableSection: ({ children }) => children,
}));
jest.mock('react-native-elements/dist/helpers', () => ({ ScreenWidth: 400 }));
jest.mock('react-native-gifted-charts', () => ({ BarChart: () => null }));
jest.mock('../api/CollectionManager', () => ({ getAlbumInCollection: jest.fn() }));
jest.mock('../api/Helpers', () => ({
  showToast: jest.fn(),
  pluralWord: (n, word) => n + ' ' + word,
}));
jest.mock('../api/APIManager', () => ({
  fetchMyCollection: jest.fn(),
  fetchCollectionStat: jest.fn(),
  fetchAlbum: jest.fn(),
}));

const APIManager = require('../api/APIManager');
const DashboardScreen = require('../screens/DashboardScreen').default;
const CollectionStatScreen = require('../screens/CollectionStatScreen').default;
const { BarChart } = require('react-native-gifted-charts');

const navigation = { addListener: jest.fn(() => jest.fn()), push: jest.fn() };
const route = { params: {} };

const render = (Screen) => {
  let tree;
  act(() => { tree = renderer.create(<Screen route={route} navigation={navigation} />); });
  return tree;
};
const texts = (tree) => tree.root.findAllByType(Text).map(node => [].concat(node.props.children).join(''));

// The server requests fail like APIManager does: empty object as items
const networkError = { error: 'TypeError: Network request failed', items: {} };

beforeEach(() => {
  jest.clearAllMocks();
  global.isConnected = true;
  global.verbose = false;
});

describe('DashboardScreen', () => {
  it('shows an error instead of crashing when the request fails', () => {
    APIManager.fetchMyCollection.mockImplementation((context, callback) => callback(networkError));
    let tree;
    expect(() => { tree = render(DashboardScreen); }).not.toThrow();
    expect(texts(tree)).toContain(networkError.error);
    expect(texts(tree)).not.toContain('LOADING');
  });

  it('shows an error when the data received is invalid', () => {
    APIManager.fetchMyCollection.mockImplementation((context, callback) => callback({ error: '', items: { stat: {} } }));
    const tree = render(DashboardScreen);
    expect(texts(tree)).toContain('Informations reçues invalides.');
  });

  it('shows the collection information', () => {
    APIManager.fetchMyCollection.mockImplementation((context, callback) => callback({
      error: '',
      items: {
        a_carre: { 0: { ID_TOME: 1 }, 1: { ID_TOME: 2 } },
        stat: { nbeditions: 12, nbintegrales: 1, nbcoffrets: 2, nbseries: 3, nbfuturs_achats: 4 },
        user_prop_alb: 5, user_prop_corr: 6,
      },
    }));
    const tree = render(DashboardScreen);
    expect(texts(tree)).toContain("Nombre d'albums : 12 dont 1 intégrale.");
  });
});

describe('CollectionStatScreen', () => {
  const answer = (results) => {
    APIManager.fetchCollectionStat.mockImplementation((by, context, callback) => callback(results[by]));
  };

  it('does not crash when the requests fail', () => {
    answer({ genre: networkError, auteur: networkError, editeur: networkError, note: networkError });
    let tree;
    expect(() => { tree = render(CollectionStatScreen); }).not.toThrow();
    expect(texts(tree)).toContain(networkError.error);
  });

  it('does not crash on an empty collection', () => {
    answer({
      genre: { error: '', items: [] }, auteur: { error: '', items: [] },
      editeur: { error: '', items: [] }, note: { error: '', items: [] },
    });
    const tree = render(CollectionStatScreen);
    tree.root.findAllByType(BarChart).forEach(chart => {
      expect(Number.isFinite(chart.props.maxValue)).toBe(true);
    });
  });

  it('does not crash on missing labels', () => {
    answer({
      genre: { error: '', items: [{ libelle: null, nbtome: 3 }] },
      auteur: { error: '', items: [{ pseudo: null, score: 2 }] },
      editeur: { error: '', items: [{ nom: 'Dupuis', nbtome: 5 }] },
      note: { error: '', items: [{ note: 4, nbnotes: 1 }] },
    });
    let tree;
    expect(() => { tree = render(CollectionStatScreen); }).not.toThrow();
    const charts = tree.root.findAllByType(BarChart);
    expect(charts.length).toBe(4);
    expect(charts[0].props.data[0].label).toBe('');
    expect(charts[2].props.data[0].label).toBe('D');
    expect(charts[2].props.maxValue).toBe(5);
  });
});
