/* Tests of the last searches and of the last results opened in the search
 * screen (api/RecentSearches and components/RecentSearches).
 */

import React from 'react';
import {act, create} from 'react-test-renderer';
import {TextInput} from 'react-native';

jest.mock('@react-navigation/native', () => ({useIsFocused: () => true}));
jest.mock('../components/Icon', () => ({Icon: () => null}));
jest.mock('../components/CoverImage', () => ({CoverImage: () => null}));
jest.mock('../api/SettingsManager', () => ({
  getConnectionStatus: () => {},
  isTablet: () => false,
  getConnectivity: () => ({isConnected: true, forceOffline: false}),
  subscribeToConnectivity: () => () => {},
}));
jest.mock('../api/CollectionManager', () => ({
  CollectionGenres: {0: ['Tout'], 1: ['BD'], 2: ['Mangas'], 3: ['Comics']},
  getAlbumEditionsInCollection: () => [],
  getSerieInCollection: () => null,
  getNbOfUserAlbumsInSerie: () => 0,
}));
jest.mock('../api/APIManager', () => ({
  getAlbumCoverURL: ({IMG_COUV}) => 'https://test.invalid/' + IMG_COUV,
  catalogueRequest: jest.fn(),
}));

let AsyncStorage;
let Recents;

// The app is started again: what was not saved is lost
const restart = () => {
  jest.isolateModules(() => {
    AsyncStorage = require('@react-native-async-storage/async-storage');
    Recents = require('../api/RecentSearches');
  });
};

// The storage outlives the restarts
let stored;
const useStorage = () => {
  AsyncStorage.getItem.mockImplementation(async key => stored[key] ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => {
    stored[key] = value;
  });
};

beforeEach(() => {
  stored = {};
  global.collectionOwnerId = 1;
  restart();
  useStorage();
});

describe('api/RecentSearches', () => {
  it('garde les recherches, la plus récente en premier, après un redémarrage', async () => {
    await Recents.addRecentSearch('Blacksad');
    await Recents.addRecentSearch(' Trondheim ');
    restart();
    useStorage();
    expect(Recents.getRecents().searches).toEqual([]);
    await Recents.loadRecents();
    expect(Recents.getRecents().searches).toEqual(['Trondheim', 'Blacksad']);
  });

  it('remonte une recherche refaite, sans tenir compte des accents ni de la casse', async () => {
    await Recents.addRecentSearch('Astérix');
    await Recents.addRecentSearch('Blacksad');
    await Recents.addRecentSearch('asterix');
    expect(Recents.getRecents().searches).toEqual(['asterix', 'Blacksad']);
  });

  it('ignore une recherche vide', async () => {
    await Recents.addRecentSearch('  ');
    await Recents.addRecentSearch(undefined);
    expect(Recents.getRecents().searches).toEqual([]);
  });

  it('limite le nombre de recherches et de fiches', async () => {
    for (let i = 0; i < 20; i++) {
      await Recents.addRecentSearch('recherche ' + i);
      await Recents.addRecentItem('alb', {id: i, label: 'Album ' + i});
    }
    const {searches, items} = Recents.getRecents();
    expect(searches).toHaveLength(Recents.MaxRecentSearches);
    expect(searches[0]).toBe('recherche 19');
    expect(items).toHaveLength(Recents.MaxRecentItems);
    expect(items[0].id).toBe(19);
  });

  it('distingue une série et un album de même numéro', async () => {
    await Recents.addRecentItem('ser', {id: 1, label: 'Série'});
    await Recents.addRecentItem('alb', {id: 1, label: 'Album'});
    await Recents.addRecentItem('ser', {id: 1, label: 'Série'});
    expect(Recents.getRecents().items.map(item => item.kind)).toEqual([
      'ser',
      'alb',
    ]);
  });

  it("garde l'album d'une édition trouvée par son ISBN", async () => {
    await Recents.addRecentItem('alb', {
      id: 99,
      label: 'Arctic-Nation',
      cover: 'c.jpg',
      edition: {ID_EDITION: 99, ID_TOME: 3, NUM_TOME: 2},
    });
    expect(Recents.getRecents().items).toEqual([
      {kind: 'alb', id: 3, label: 'Arctic-Nation', cover: 'c.jpg', number: 2},
    ]);
  });

  it('sépare les comptes', async () => {
    await Recents.addRecentSearch('Blacksad');
    global.collectionOwnerId = 2;
    expect(Recents.getRecents().searches).toEqual([]);
    await Recents.addRecentSearch('Naruto');
    global.collectionOwnerId = 1;
    expect(Recents.getRecents().searches).toEqual(['Blacksad']);
  });

  it('ne perd pas les anciennes recherches si une nouvelle est faite avant leur chargement', async () => {
    await Recents.addRecentSearch('Blacksad');
    restart();
    useStorage();
    await Recents.addRecentSearch('Naruto');
    expect(Recents.getRecents().searches).toEqual(['Naruto', 'Blacksad']);
    expect(JSON.parse(stored.recentSearches)[1].searches).toEqual([
      'Naruto',
      'Blacksad',
    ]);
  });

  it('efface les recherches sans effacer les fiches, et inversement', async () => {
    await Recents.addRecentSearch('Blacksad');
    await Recents.addRecentItem('ser', {id: 1, label: 'Blacksad'});
    restart();
    useStorage();
    await Recents.clearRecentSearches();
    expect(Recents.getRecents().searches).toEqual([]);
    expect(Recents.getRecents().items).toHaveLength(1);
    await Recents.clearRecentItems();
    restart();
    useStorage();
    await Recents.loadRecents();
    expect(Recents.getRecents()).toEqual({searches: [], items: []});
  });

  it.each(['pas du JSON', 'null', '{"1": {"searches": 3, "items": [null]}}'])(
    'supporte des données illisibles : %s',
    async value => {
      stored.recentSearches = value;
      await Recents.loadRecents();
      expect(Recents.getRecents().searches).toEqual([]);
      expect(Recents.getRecents().items).toEqual([]);
    },
  );
});

describe('écran Recherche', () => {
  const API = require('../api/APIManager');
  const Shared = require('../api/RecentSearches');
  const SearchScreen = require('../screens/SearchScreen').default;
  const {SectionHeader} = require('../components/SectionHeader');
  const {SegmentedControl} = require('../components/SegmentedControl');
  const album = {id: 3, label: 'Arctic-Nation', number: 2, cover: 'c.jpg'};
  let tree;
  let navigation;

  beforeEach(async () => {
    jest.useFakeTimers();
    navigation = {push: jest.fn()};
    API.catalogueRequest.mockReset();
    API.catalogueRequest.mockImplementation(async (resource, params) =>
      resource === 'Catalogue'
        ? {groups: params.q ? {alb: {rows: [album], more: false}} : {}}
        : [{ID_TOME: params.id_tome}],
    );
    await Shared.clearRecentSearches();
    await Shared.clearRecentItems();
    await act(async () => {
      tree = create(<SearchScreen navigation={navigation} />);
    });
    await settle();
  });

  afterEach(async () => {
    await act(async () => tree.unmount());
    jest.useRealTimers();
  });

  const settle = () => act(async () => jest.advanceTimersByTime(400));
  const input = () => tree.root.findByType(TextInput);
  const type = async text => {
    await act(async () => input().props.onChangeText(text));
    await settle();
  };
  const buttons = label =>
    tree.root.findAll(
      node =>
        node.props.accessibilityLabel === label &&
        typeof node.props.onPress === 'function',
    );
  const press = async node => {
    await act(async () => node.props.onPress());
    await settle();
  };
  const result = () =>
    tree.root
      .findAll(
        node =>
          node.props.accessibilityRole === 'button' &&
          !node.props.accessibilityLabel &&
          typeof node.props.onPress === 'function' &&
          node.findAll(child => child.props.children === 'Arctic-Nation')
            .length > 0,
      )
      .pop();

  it("n'affiche rien tant qu'aucune recherche n'a été faite", () => {
    expect(buttons('Effacer les recherches récentes')).toHaveLength(0);
    expect(buttons('Effacer les fiches ouvertes récemment')).toHaveLength(0);
  });

  it('ne retient pas les lettres tapées, seulement la recherche validée', async () => {
    await type('Bla');
    await type('Blacksad');
    expect(Shared.getRecents().searches).toEqual([]);
    await act(async () => input().props.onSubmitEditing());
    expect(Shared.getRecents().searches).toEqual(['Blacksad']);
  });

  it('retient la recherche et la fiche du résultat ouvert, puis les propose', async () => {
    await type('Blacksad');
    await press(result());
    expect(navigation.push).toHaveBeenCalledWith('Album', {item: {ID_TOME: 3}});
    await type('');

    await press(buttons('Album : Arctic-Nation, tome 2')[0]);
    expect(navigation.push).toHaveBeenCalledTimes(2);
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Album',
      {id_tome: 3, mode: 2},
      expect.anything(),
    );

    await press(buttons('Rechercher Blacksad')[0]);
    expect(input().props.value).toBe('Blacksad');
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Catalogue',
      {q: 'Blacksad', scope: 'all', offset: 0},
      expect.anything(),
    );
  });

  it('refait une recherche récente sans les filtres de la précédente', async () => {
    await type('Blacksad');
    await act(async () => input().props.onSubmitEditing());
    await press(buttons('Collection : Mangas')[0]);
    expect(API.catalogueRequest.mock.lastCall[1].rayon).toBe('Mangas');
    await type('');
    await press(buttons('Rechercher Blacksad')[0]);
    expect(API.catalogueRequest.mock.lastCall[1]).toEqual({
      q: 'Blacksad',
      scope: 'all',
      offset: 0,
    });
  });

  it('sépare par un titre les fiches récentes de la liste des auteurs', async () => {
    const author = {id: 7, label: 'Trondheim, Lewis'};
    API.catalogueRequest.mockResolvedValue({
      groups: {aut: {rows: [author], more: false}},
    });
    await type('Trondheim');
    await act(async () =>
      tree.root.findByType(SegmentedControl).props.onPress(3),
    );
    await type('');
    expect(
      tree.root
        .findAllByType(SectionHeader)
        .filter(header => header.props.title === 'Auteurs'),
    ).toHaveLength(1);
  });

  it("ne retient pas une fiche qui n'a pas pu être ouverte", async () => {
    jest
      .spyOn(require('react-native').Alert, 'alert')
      .mockImplementation(() => {});
    await type('Blacksad');
    API.catalogueRequest.mockResolvedValue([]);
    await press(result());
    expect(navigation.push).not.toHaveBeenCalled();
    expect(Shared.getRecents().items).toEqual([]);
  });

  it('efface les recherches puis les fiches', async () => {
    await type('Blacksad');
    await press(result());
    await type('');
    await press(buttons('Effacer les recherches récentes')[0]);
    expect(buttons('Rechercher Blacksad')).toHaveLength(0);
    expect(buttons('Album : Arctic-Nation, tome 2')).not.toHaveLength(0);
    await press(buttons('Effacer les fiches ouvertes récemment')[0]);
    expect(buttons('Album : Arctic-Nation, tome 2')).toHaveLength(0);
  });
});
