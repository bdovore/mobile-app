import React from 'react';
import {act, create} from 'react-test-renderer';
import {StyleSheet, TextInput} from 'react-native';
import SearchScreen from '../screens/SearchScreen';
import * as API from '../api/APIManager';

jest.mock('@react-navigation/native', () => ({useIsFocused: () => true}));
jest.mock('../components/Icon', () => ({Icon: () => null}));
jest.mock('../api/Helpers', () => ({toDict: value => value}));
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
jest.mock('../api/CollectionManager', () => ({}));
jest.mock('../styles/CommonStyles', () => ({
  bdovored: '#900',
  CommonStyles: {iconStyle: {}, screenStyle: {}},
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
    await press(node => node.findAllByProps({numberOfLines: 2}).length > 0);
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
