/* Tests of the user dashboard and collection statistics screens when the
 * server requests fail (they were crashing on the error result).
 */

import React from 'react';
import {Text} from 'react-native';
import renderer, {act} from 'react-test-renderer';

jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: new Proxy({}, {get: () => ({})}),
}));
jest.mock('../components/CoverImage', () => ({CoverImage: () => null}));
jest.mock('../components/Icon', () => ({Icon: () => null}));
jest.mock('../components/LoadingIndicator', () => {
  const {Text: MockText} = require('react-native');
  return {LoadingIndicator: () => <MockText>LOADING</MockText>};
});
jest.mock('../components/CollapsableSection', () => ({
  CollapsableSection: ({children}) => children,
}));
jest.mock('../api/CollectionManager', () => ({
  getAlbumInCollection: jest.fn(),
  getAlbums: jest.fn(() => []),
  getLentAlbums: jest.fn(() => []),
}));
jest.mock('../api/Helpers', () => ({
  showToast: jest.fn(),
  pluralWord: (n, word) => n + ' ' + word,
  // Same rule as the app: no plural for 0 and 1
  pluralize: (n, word) =>
    word
      .split(' ')
      .map(w => w + (n > 1 ? 's' : ''))
      .join(' '),
  reverseAuteurName: name => name,
}));
jest.mock('../api/APIManager', () => ({
  fetchMyCollection: jest.fn(),
  fetchCollectionStat: jest.fn(),
  fetchAlbum: jest.fn(),
  fetchAlbumComments: jest.fn(() => Promise.resolve()),
  getAlbumCoverURL: () => 'cover',
}));

const APIManager = require('../api/APIManager');
const CollectionManager = require('../api/CollectionManager');
const DashboardScreen = require('../screens/DashboardScreen').default;
const CollectionStatScreen = require('../screens/CollectionStatScreen').default;
const CommentsScreen = require('../screens/CommentsScreen').default;
const SettingsManager = require('../api/SettingsManager').default;

const navigation = {addListener: jest.fn(() => jest.fn()), push: jest.fn()};
const route = {params: {}};

const render = Screen => {
  let tree;
  act(() => {
    tree = renderer.create(<Screen route={route} navigation={navigation} />);
  });
  return tree;
};
const texts = tree =>
  tree.root
    .findAllByType(Text)
    .map(node => [].concat(node.props.children).join(''));

// The server requests fail like APIManager does: empty object as items
const networkError = {error: 'TypeError: Network request failed', items: {}};

beforeEach(() => {
  jest.clearAllMocks();
  global.isConnected = true;
  global.verbose = false;
});

describe('DashboardScreen', () => {
  it('shows an error instead of crashing when the request fails', () => {
    APIManager.fetchMyCollection.mockImplementation((context, callback) =>
      callback(networkError),
    );
    let tree;
    expect(() => {
      tree = render(DashboardScreen);
    }).not.toThrow();
    expect(texts(tree)).toContain(networkError.error);
    expect(texts(tree)).not.toContain('LOADING');
  });

  it('shows an error when the data received is invalid', () => {
    APIManager.fetchMyCollection.mockImplementation((context, callback) =>
      callback({error: '', items: {stat: {}}}),
    );
    const tree = render(DashboardScreen);
    expect(texts(tree)).toContain('Informations reçues invalides.');
  });

  it('shows the collection information', () => {
    APIManager.fetchMyCollection.mockImplementation((context, callback) =>
      callback({
        error: '',
        items: {
          a_carre: {0: {ID_TOME: 1}, 1: {ID_TOME: 2}},
          stat: {
            nbeditions: 12,
            nbintegrales: 1,
            nbcoffrets: 2,
            nbseries: 3,
            nbfuturs_achats: 4,
          },
          user_prop_alb: 5,
          user_prop_corr: 6,
        },
      }),
    );
    const tree = render(DashboardScreen);
    expect(texts(tree)).toEqual(
      expect.arrayContaining([
        '12',
        '1 intégrale',
        '3',
        'Séries suivies',
        '5',
        '6',
      ]),
    );
  });
});

describe('DashboardScreen loans', () => {
  it('shows the number of albums lent and opens the loans', () => {
    APIManager.fetchMyCollection.mockImplementation((context, callback) =>
      callback({
        error: '',
        items: {
          a_carre: {},
          stat: {
            nbeditions: 12,
            nbintegrales: 0,
            nbcoffrets: 0,
            nbseries: 3,
            nbfuturs_achats: 4,
          },
          user_prop_alb: 0,
          user_prop_corr: 0,
        },
      }),
    );
    CollectionManager.getLentAlbums.mockReturnValue([{}, {}, {}]);
    const tree = render(DashboardScreen);
    expect(texts(tree)).toEqual(expect.arrayContaining(['3', 'Albums prêtés']));
    const tile = tree.root.find(
      node =>
        node.props.accessibilityRole === 'button' &&
        typeof node.props.onPress === 'function' &&
        node
          .findAllByType(Text)
          .some(t => t.props.children === 'Albums prêtés'),
    );
    act(() => tile.props.onPress());
    expect(navigation.push).toHaveBeenCalledWith('Loans');
  });
});

describe('CollectionStatScreen', () => {
  const answer = results => {
    APIManager.fetchCollectionStat.mockImplementation((by, context, callback) =>
      callback(results[by]),
    );
  };

  it('does not crash when the requests fail', () => {
    answer({
      genre: networkError,
      auteur: networkError,
      editeur: networkError,
      note: networkError,
    });
    let tree;
    expect(() => {
      tree = render(CollectionStatScreen);
    }).not.toThrow();
    expect(texts(tree)).toContain(networkError.error);
  });

  it('loads the statistics again from the error message', () => {
    answer({
      genre: networkError,
      auteur: {error: '', items: []},
      editeur: {error: '', items: []},
      note: {error: '', items: []},
    });
    const tree = render(CollectionStatScreen);
    expect(APIManager.fetchCollectionStat).toHaveBeenCalledTimes(4);
    answer({
      genre: {error: '', items: []},
      auteur: {error: '', items: []},
      editeur: {error: '', items: []},
      note: {error: '', items: []},
    });
    const retry = tree.root.findAll(
      node =>
        node.props.accessibilityRole === 'button' &&
        node.props.onPress &&
        node.findAll(text => text.props.children === 'Réessayer').length,
    )[0];
    act(() => retry.props.onPress());
    expect(APIManager.fetchCollectionStat).toHaveBeenCalledTimes(8);
    expect(texts(tree)).not.toContain(networkError.error);
  });

  it('shows the purchases of the albums of the collection', () => {
    answer({
      genre: {error: '', items: []},
      auteur: {error: '', items: []},
      editeur: {error: '', items: []},
      note: {error: '', items: []},
    });
    const today = new Date();
    const date =
      today.getFullYear() +
      '-' +
      String(today.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(today.getDate()).padStart(2, '0');
    CollectionManager.getAlbums.mockReturnValue([
      {DATE_ACHAT: date, cote: '12.5'},
      {DATE_ACHAT: date, PRIX_BDNET: '10', FLG_CADEAU: 'O'},
    ]);
    const tree = render(CollectionStatScreen);
    expect(texts(tree)).toEqual(
      expect.arrayContaining(['2', '1 achat · 1 cadeau — 22,50\u00a0€']),
    );
    CollectionManager.getAlbums.mockReturnValue([]);
  });

  it('does not crash on an empty collection', () => {
    answer({
      genre: {error: '', items: []},
      auteur: {error: '', items: []},
      editeur: {error: '', items: []},
      note: {error: '', items: []},
    });
    const tree = render(CollectionStatScreen);
    expect(texts(tree).filter(text => text === 'Aucune donnée').length).toBe(3);
    expect(texts(tree)).toContain('Aucune note pour le moment');
  });

  it('does not crash on missing labels and shows the full names', () => {
    answer({
      genre: {error: '', items: [{libelle: null, nbtome: '3'}]},
      auteur: {error: '', items: [{pseudo: null, score: '2.5'}]},
      editeur: {error: '', items: [{nom: 'Dupuis', nbtome: '5'}]},
      note: {error: '', items: [{note: 4, nbnotes: 1}]},
    });
    let tree;
    expect(() => {
      tree = render(CollectionStatScreen);
    }).not.toThrow();
    expect(texts(tree)).toContain('Dupuis');
    expect(texts(tree)).toContain('2.5');
  });

  it('merges the duplicated ratings sent by the server', () => {
    answer({
      genre: {error: '', items: []},
      auteur: {error: '', items: []},
      editeur: {error: '', items: []},
      note: {
        error: '',
        items: [
          {note: '5', nbnotes: '1'},
          {note: 2, nbnotes: 0},
          {note: 5, nbnotes: 0},
          {note: 10, nbnotes: 0},
        ],
      },
    });
    const tree = render(CollectionStatScreen);
    const columns = tree.root.findAll(
      node =>
        typeof node.props.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Note ') &&
        typeof node.type === 'string',
    );
    const labels = columns.map(node => node.props.accessibilityLabel);
    expect(labels.length).toBe(10);
    expect(labels).toContain('Note 5 : 1');
    expect(labels).toContain('Note 2 : 0');
  });
});

describe('offline', () => {
  afterEach(() => {
    global.forceOffline = false;
  });

  it.each([
    [
      'DashboardScreen',
      DashboardScreen,
      'Tableau de bord indisponible hors connexion',
      'fetchMyCollection',
    ],
    [
      'CollectionStatScreen',
      CollectionStatScreen,
      'Statistiques indisponibles hors connexion',
      'fetchCollectionStat',
    ],
    [
      'CommentsScreen',
      CommentsScreen,
      'Critiques indisponibles hors connexion',
      'fetchAlbumComments',
    ],
  ])(
    '%s shows the offline message, then fetches once connected',
    (_name, Screen, title, request) => {
      global.isConnected = false;
      const tree = render(Screen);
      expect(texts(tree)).toContain(title);
      expect(texts(tree)).toContain('Réessayer');
      expect(APIManager[request]).not.toHaveBeenCalled();

      act(() => {
        SettingsManager.connectionCallback({type: 'wifi', isConnected: true});
      });
      expect(texts(tree)).not.toContain(title);
      expect(APIManager[request]).toHaveBeenCalled();
    },
  );

  it('shows the purchases, computed from the albums of the device', () => {
    global.isConnected = false;
    const today = new Date();
    const date = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-');
    CollectionManager.getAlbums.mockReturnValue([
      {DATE_ACHAT: date, cote: '12.5'},
    ]);
    const tree = render(CollectionStatScreen);
    expect(texts(tree)).toEqual(
      expect.arrayContaining([
        '1 achat · 0 cadeau — 12,50\u00a0€',
        'Autres statistiques indisponibles hors connexion',
      ]),
    );
    expect(texts(tree)).not.toContain('LOADING');
    CollectionManager.getAlbums.mockReturnValue([]);
  });
});
