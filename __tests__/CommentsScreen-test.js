/* Écran « Dernières critiques » : une panne du serveur est affichée, avec un
 * bouton pour réessayer, au lieu d'un écran vide.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {FlatList} from 'react-native';
import CommentsScreen from '../screens/CommentsScreen';
import {ErrorMessage} from '../components/ErrorMessage';
import {fetchAlbumComments} from '../api/APIManager';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({
  fetch: () => Promise.resolve({isConnected: true}),
  addEventListener: jest.fn(),
}));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));
jest.mock('../components/ReviewCard', () => ({ReviewCard: 'ReviewCard'}));
jest.mock('../components/LoadingIndicator', () => ({
  LoadingIndicator: 'LoadingIndicator',
}));
jest.mock('../api/CollectionManager', () => ({}));
jest.mock('../api/APIManager', () => ({
  fetchAlbumComments: jest.fn(() => Promise.resolve()),
  getAlbumCoverURL: () => 'cover',
}));

const answer = result =>
  act(() => {
    fetchAlbumComments.mock.calls.slice(-1)[0][1](result);
  });

it('affiche une panne du serveur et permet de réessayer', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.isConnected = true;
  const navigation = {addListener: () => () => {}, isFocused: () => true};
  let tree;
  act(() => {
    tree = renderer.create(<CommentsScreen navigation={navigation} />);
  });
  answer({items: [], error: 'Panne'});
  expect(tree.root.findByType(ErrorMessage).props.text).toBe('Panne');
  expect(tree.root.findAllByType(FlatList)).toHaveLength(0);

  act(() => tree.root.findByType(ErrorMessage).props.onRetry());
  expect(tree.root.findAllByType('LoadingIndicator')).toHaveLength(1);
  answer({
    items: [{ID_TOME: 1, TITRE_TOME: 'Tome', NOTE: 8, DTE_POST: '2026-12-01'}],
    error: '',
  });
  expect(tree.root.findAllByType(ErrorMessage)).toHaveLength(0);
  expect(tree.root.findByType(FlatList).props.data).toHaveLength(1);
  act(() => tree.unmount());
});
