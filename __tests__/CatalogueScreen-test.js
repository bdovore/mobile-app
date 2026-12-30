import React from 'react';
import {act, create} from 'react-test-renderer';
import {StyleSheet, TextInput} from 'react-native';
import SearchScreen from '../screens/SearchScreen';
import * as API from '../api/APIManager';
import CollectionManager from '../api/CollectionManager';

jest.mock('@react-navigation/native', () => ({useIsFocused: () => true}));
jest.mock('../components/Icon', () => ({Icon: () => null}));
jest.mock('../components/CoverImage', () => ({CoverImage: () => null}));
jest.mock('../api/Helpers', () => ({
  toDict: value => value,
  lowerCaseNoAccentuatedChars: value => value.toLowerCase(),
  renderSeparator: () => null,
  pluralize: (nb, word) => word + (nb > 1 ? 's' : ''),
}));
jest.mock('../api/SettingsManager', () => {
  const getConnectivity = () => ({
    forceOffline: !!global.forceOffline,
    isConnected: !global.forceOffline && !!global.isConnected,
    lastSyncDate: null,
  });
  return {
    getConnectionStatus: callback => callback?.(),
    getConnectivity,
    subscribeToConnectivity: listener => {
      listener(getConnectivity());
      return () => {};
    },
  };
});
jest.mock('../api/CollectionManager', () => ({
  CollectionGenres: {
    0: ['Tout'],
    1: ['BD'],
    2: ['Mangas'],
    3: ['Comics'],
  },
  getAlbumEditionsInCollection: jest.fn(() => []),
  getSerieInCollection: jest.fn(() => null),
  getNbOfUserAlbumsInSerie: jest.fn(() => 0),
}));
jest.mock('../styles/CommonStyles', () => ({
  bdovored: '#900',
  CommonStyles: {iconStyle: {}, screenStyle: {}},
  AlbumImageWidth: 90,
  AlbumImageHeight: 122,
}));
jest.mock('../api/APIManager', () => ({
  bdovoreBaseURL: 'https://test.invalid',
  getAlbumCoverURL: () => 'cover',
  catalogueRequest: jest.fn(),
}));

it('explore une série à la demande, ouvre un tome et retrouve la série après une recherche', async () => {
  jest.useFakeTimers();
  global.isConnected = true;
  const navigation = {push: jest.fn()};
  const serie = {id: 1, label: 'Blacksad'};
  const tome = {id: 3, label: 'Arctic-Nation'};
  const group = rows => ({rows, more: false});
  API.catalogueRequest.mockImplementation(async (resource, params) => {
    if (resource === 'Album') {
      return [{ID_TOME: 3}];
    }
    if (params.serie) {
      return {groups: {alb: group([tome])}};
    }
    return {groups: {ser: group([serie])}, genres: []};
  });
  let tree;
  try {
    await act(async () => {
      tree = create(<SearchScreen navigation={navigation} />);
    });
    const advance = async ms => act(async () => jest.advanceTimersByTime(ms));
    const press = async predicate =>
      act(async () =>
        tree.root
          .findAll(
            node =>
              node.props.accessibilityRole === 'button' &&
              typeof node.props.onPress === 'function',
          )
          .find(predicate)
          .props.onPress(),
      );
    await advance(0);
    await advance(100);
    expect(API.catalogueRequest).toHaveBeenCalledTimes(1);
    await press(node => node.props.accessibilityState?.expanded === false);
    await advance(0);
    await advance(100);
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Catalogue',
      {scope: 'alb', serie: 1, offset: 0},
      expect.anything(),
    );
    // The tome tile of the serie preview
    await press(
      node =>
        node.findAll(child =>
          [].concat(child.props.children).includes('Arctic-Nation'),
        ).length > 0,
    );
    expect(navigation.push).toHaveBeenCalledWith('Album', {item: {ID_TOME: 3}});
    const change = async text =>
      act(async () => tree.root.findByType(TextInput).props.onChangeText(text));
    await change('Blacksad');
    await advance(300);
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Catalogue',
      {q: 'Blacksad', scope: 'all', offset: 0},
      expect.anything(),
    );
    await change('');
    expect(
      tree.root
        .findAll(
          node =>
            node.props.accessibilityRole === 'button' &&
            typeof node.props.onPress === 'function',
        )
        .some(node => node.props.accessibilityState?.expanded),
    ).toBe(true);
  } finally {
    await act(async () => tree?.unmount());
    jest.useRealTimers();
  }
});

it.each([
  ['all', 'Tout'],
  ['aut', 'Auteurs'],
  ['alb', 'Albums'],
  ['ser', 'Séries'],
])(
  'conserve le type %s après avoir effacé puis retapé une recherche',
  async (scope, label) => {
    jest.useFakeTimers();
    global.isConnected = true;
    API.catalogueRequest.mockReset();
    API.catalogueRequest.mockResolvedValue({groups: {}, genres: []});
    let tree;
    try {
      await act(async () => {
        tree = create(<SearchScreen navigation={{push: jest.fn()}} />);
      });
      const change = async text =>
        act(async () =>
          tree.root.findByType(TextInput).props.onChangeText(text),
        );
      await change('Trondheim');
      await act(async () => jest.advanceTimersByTime(300));
      await act(async () =>
        tree.root
          .findAll(
            node =>
              node.props.accessibilityRole === 'button' &&
              typeof node.props.onPress === 'function',
          )
          .find(node => node.findAllByProps({children: label}).length > 0)
          .props.onPress(),
      );
      await change('');
      await change('Trondheim');
      await act(async () => jest.advanceTimersByTime(300));
      expect(API.catalogueRequest).toHaveBeenLastCalledWith(
        'Catalogue',
        {q: 'Trondheim', scope, offset: 0},
        expect.anything(),
      );
    } finally {
      await act(async () => tree?.unmount());
      jest.useRealTimers();
    }
  },
);

it('affiche les types seulement pendant la recherche avec Tout sélectionné par défaut', async () => {
  jest.useFakeTimers();
  global.isConnected = true;
  API.catalogueRequest.mockReset();
  API.catalogueRequest.mockResolvedValue({groups: {}, genres: []});
  let tree;
  try {
    await act(async () => {
      tree = create(<SearchScreen navigation={{push: jest.fn()}} />);
    });
    const typeButton = label =>
      tree.root
        .findAll(
          node =>
            node.props.accessibilityRole === 'button' &&
            typeof node.props.onPress === 'function',
        )
        .find(node => node.findAllByProps({children: label}).length > 0);
    const expectVisible = node => {
      for (let parent = node; parent; parent = parent.parent) {
        expect(StyleSheet.flatten(parent.props.style)?.display).not.toBe(
          'none',
        );
      }
    };
    for (const name of ['Tout', 'Séries', 'Albums', 'Auteurs']) {
      expect(typeButton(name)).toBeUndefined();
    }
    await act(async () =>
      tree.root.findByType(TextInput).props.onChangeText('   '),
    );
    for (const name of ['Tout', 'Séries', 'Albums', 'Auteurs']) {
      expect(typeButton(name)).toBeUndefined();
    }
    await act(async () => jest.advanceTimersByTime(0));
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Catalogue',
      {scope: 'ser', offset: 0},
      expect.anything(),
    );
    await act(async () =>
      tree.root.findByType(TextInput).props.onChangeText('Trondheim'),
    );
    expect(typeButton('Tout').props.accessibilityState.selected).toBe(true);
    await act(async () => jest.advanceTimersByTime(300));
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Catalogue',
      {q: 'Trondheim', scope: 'all', offset: 0},
      expect.anything(),
    );

    for (const [scope, label] of [
      ['aut', 'Auteurs'],
      ['alb', 'Albums'],
      ['ser', 'Séries'],
      ['all', 'Tout'],
    ]) {
      for (const name of ['Tout', 'Séries', 'Albums', 'Auteurs']) {
        expectVisible(typeButton(name));
      }
      await act(async () => typeButton(label).props.onPress());
      expect(tree.root.findByType(TextInput).props.value).toBe('Trondheim');
      expect(typeButton(label).props.accessibilityState.selected).toBe(true);
      await act(async () => jest.advanceTimersByTime(300));
      expect(API.catalogueRequest).toHaveBeenLastCalledWith(
        'Catalogue',
        {q: 'Trondheim', scope, offset: 0},
        expect.anything(),
      );
    }
    await act(async () =>
      tree.root.findByType(TextInput).props.onChangeText(''),
    );
    for (const name of ['Tout', 'Séries', 'Albums', 'Auteurs']) {
      expect(typeButton(name)).toBeUndefined();
    }
  } finally {
    await act(async () => tree?.unmount());
    jest.useRealTimers();
  }
});

it('présente les résultats comme la collection, avec leur état dans la collection', async () => {
  jest.useFakeTimers();
  global.isConnected = true;
  API.catalogueRequest.mockReset();
  API.catalogueRequest.mockResolvedValue({
    groups: {
      ser: {rows: [{id: 1, label: 'Blacksad', subtitle: 'Polar'}], more: false},
      alb: {
        rows: [
          {
            id: 3,
            label: 'Arctic-Nation',
            subtitle: 'Blacksad',
            number: 2,
            ID_SERIE: 1,
          },
          {
            id: 4,
            label: 'Âme rouge',
            subtitle: 'Blacksad',
            number: 3,
            ID_SERIE: 1,
          },
        ],
        more: false,
      },
    },
  });
  CollectionManager.getSerieInCollection.mockReturnValue({NB_ALBUM: 7});
  CollectionManager.getNbOfUserAlbumsInSerie.mockReturnValue(2);
  CollectionManager.getAlbumEditionsInCollection.mockImplementation(id =>
    id === 3 ? [{}] : [],
  );
  let tree;
  try {
    await act(async () => {
      tree = create(<SearchScreen navigation={{push: jest.fn()}} />);
    });
    await act(async () =>
      tree.root.findByType(TextInput).props.onChangeText('Blacksad'),
    );
    await act(async () => jest.advanceTimersByTime(300));
    const texts = tree.root
      .findAll(
        node =>
          typeof node.type === 'string' &&
          typeof node.props.children === 'string',
      )
      .map(node => node.props.children);
    expect(texts).toEqual(
      expect.arrayContaining(['Polar', 'Dans ma collection', 'Blacksad']),
    );
    // One owned album only, and the progress of the serie
    // The screen keeps a hidden list mounted: one badge per owned album row
    const count = text => texts.filter(t => t === text).length;
    expect(count('Dans ma collection')).toBe(count('Arctic-Nation'));
    // Directly after the owned album, not after the other one
    texts.forEach((text, index) => {
      if (text === 'Âme rouge') {
        expect(texts[index + 2]).not.toBe('Dans ma collection');
      }
    });
    expect(
      tree.root.findAllByProps({children: '2 / 7'}).length,
    ).toBeGreaterThan(0);
  } finally {
    await act(async () => tree?.unmount());
    jest.useRealTimers();
    CollectionManager.getSerieInCollection.mockReturnValue(null);
    CollectionManager.getNbOfUserAlbumsInSerie.mockReturnValue(0);
    CollectionManager.getAlbumEditionsInCollection.mockReturnValue([]);
  }
});

it('filtre les résultats de la recherche par type de collection', async () => {
  jest.useFakeTimers();
  global.isConnected = true;
  API.catalogueRequest.mockReset();
  API.catalogueRequest.mockResolvedValue({groups: {}, genres: []});
  let tree;
  try {
    await act(async () => {
      tree = create(<SearchScreen navigation={{push: jest.fn()}} />);
    });
    const genreChip = label =>
      tree.root.find(
        node =>
          node.props.accessibilityRole === 'radio' &&
          node.props.accessibilityLabel === 'Collection : ' + label &&
          typeof node.props.onPress === 'function',
      );
    await act(async () =>
      tree.root.findByType(TextInput).props.onChangeText('Dragon'),
    );
    expect(genreChip('Tout').props.accessibilityState.selected).toBe(true);
    await act(async () => jest.advanceTimersByTime(300));
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Catalogue',
      {q: 'Dragon', scope: 'all', offset: 0},
      expect.anything(),
    );
    await act(async () => genreChip('Mangas').props.onPress());
    await act(async () => jest.advanceTimersByTime(300));
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Catalogue',
      {q: 'Dragon', scope: 'all', rayon: 'Mangas', offset: 0},
      expect.anything(),
    );
    expect(genreChip('Mangas').props.accessibilityState.selected).toBe(true);
    await act(async () => genreChip('Tout').props.onPress());
    await act(async () => jest.advanceTimersByTime(300));
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Catalogue',
      {q: 'Dragon', scope: 'all', offset: 0},
      expect.anything(),
    );
  } finally {
    await act(async () => tree?.unmount());
    jest.useRealTimers();
  }
});

it('rappelle le filtre et propose de chercher dans tous les rayons', async () => {
  jest.useFakeTimers();
  global.isConnected = true;
  API.catalogueRequest.mockReset();
  API.catalogueRequest.mockImplementation(async (resource, params) =>
    params.q === 'asterix' && params.rayon
      ? {
          groups: {
            ser: {rows: [], more: false},
            alb: {rows: [], more: false},
            aut: {rows: [], more: false},
          },
          hasUnfilteredMatches: true,
        }
      : {groups: {ser: {rows: [{id: 1, label: 'Astérix'}], more: false}}},
  );
  let tree;
  try {
    await act(async () => {
      tree = create(<SearchScreen navigation={{push: jest.fn()}} />);
    });
    const chip = label =>
      tree.root.find(
        node =>
          node.props.accessibilityRole === 'radio' &&
          node.props.accessibilityLabel === 'Collection : ' + label &&
          typeof node.props.onPress === 'function',
      );
    const button = label =>
      tree.root.find(
        node =>
          node.props.accessibilityRole === 'button' &&
          typeof node.props.onPress === 'function' &&
          node.findAll(child => [].concat(child.props.children).includes(label))
            .length > 0,
      );
    const hasText = text =>
      tree.root.findAll(
        node =>
          typeof node.type === 'string' &&
          [].concat(node.props.children).join('') === text,
      ).length > 0;

    await act(async () =>
      tree.root.findByType(TextInput).props.onChangeText('asterix'),
    );
    await act(async () => chip('Mangas').props.onPress());
    await act(async () => jest.advanceTimersByTime(300));
    // Filtered search without results, while there are some elsewhere
    expect(hasText('Aucun résultat dans Mangas.')).toBe(true);
    await act(async () =>
      button('Rechercher dans tous les rayons').props.onPress(),
    );
    await act(async () => jest.advanceTimersByTime(300));
    expect(API.catalogueRequest).toHaveBeenLastCalledWith(
      'Catalogue',
      {q: 'asterix', scope: 'all', offset: 0},
      expect.anything(),
    );
    expect(chip('Tout').props.accessibilityState.selected).toBe(true);

    // Filtered search with results: reminder of the filter
    await act(async () =>
      tree.root.findByType(TextInput).props.onChangeText('ast'),
    );
    await act(async () => chip('BD').props.onPress());
    await act(async () => jest.advanceTimersByTime(300));
    expect(hasText('Élargir à tous les rayons')).toBe(true);
    await act(async () => button('Élargir à tous les rayons').props.onPress());
    expect(chip('Tout').props.accessibilityState.selected).toBe(true);
  } finally {
    await act(async () => tree?.unmount());
    jest.useRealTimers();
  }
});

it('garde les résultats affichés pendant la frappe, sans recréer la liste', async () => {
  jest.useFakeTimers();
  global.isConnected = true;
  const group = rows => ({rows, more: false});
  let answer;
  API.catalogueRequest.mockImplementation(
    (resource, params) =>
      new Promise(resolve => {
        answer = () =>
          resolve({
            groups: {ser: group([{id: params.q.length, label: params.q}])},
            genres: [],
          });
      }),
  );
  let tree;
  try {
    await act(async () => {
      tree = create(<SearchScreen navigation={{push: jest.fn()}} />);
    });
    const advance = async ms => act(async () => jest.advanceTimersByTime(ms));
    const change = async text =>
      act(async () => tree.root.findByType(TextInput).props.onChangeText(text));
    const results = () =>
      tree.root.findAll(
        node =>
          typeof node.props.children === 'string' &&
          node.props.children.startsWith('Black'),
      ).length > 0;
    const searchList = () =>
      tree.root.findAll(node => node.type?.name === 'SectionList').slice(-1)[0];

    await change('Black');
    await advance(300);
    await act(async () => answer());
    expect(results()).toBe(true);
    const list = searchList().instance;

    // A letter more: the previous results stay until the new ones arrive
    await change('Blacks');
    await advance(100);
    expect(results()).toBe(true);
    await advance(200);
    await act(async () => answer());
    expect(results()).toBe(true);
    // Same list (not mounted again: no flicker, no reset of its state)
    expect(searchList().instance).toBe(list);
  } finally {
    await act(async () => tree?.unmount());
    jest.useRealTimers();
  }
});

it('ouvre le scanner hors connexion, pour ajouter les albums plus tard', async () => {
  global.isConnected = false;
  const navigation = {push: jest.fn()};
  let tree;
  try {
    await act(async () => {
      tree = create(<SearchScreen navigation={navigation} />);
    });
    expect(
      tree.root.findAllByProps({
        children: 'Recherche indisponible hors connexion',
      }).length,
    ).toBeGreaterThan(0);
    const scan = tree.root
      .findAll(
        node =>
          node.props.accessibilityRole === 'button' &&
          typeof node.props.onPress === 'function',
      )
      .find(
        node =>
          node.findAllByProps({children: 'Scanner des codes-barres'}).length,
      );
    act(() => scan.props.onPress());
    expect(navigation.push).toHaveBeenCalledWith('BarcodeScanner');
  } finally {
    await act(async () => tree?.unmount());
    global.isConnected = true;
  }
});
