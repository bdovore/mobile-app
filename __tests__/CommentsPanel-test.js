/* Feuille des avis des lecteurs : la liste doit défiler quand les avis sont
 * longs (ex. Gaston T23), alors qu'elle est dans la feuille, elle-même dans un
 * ScrollView : sur Android, il faut pour cela nestedScrollEnabled.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {ScrollView} from 'react-native';
import CommentsPanel from '../panels/CommentsPanel';

jest.mock('../components/AnimatedModal', () => ({
  AnimatedModal: 'Modal',
  DragArea: 'DragArea',
}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/ReviewCard', () => ({ReviewCard: 'ReviewCard'}));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

const review = n => ({
  NOTE: 8,
  COMMENT: 'Un avis très long. '.repeat(100),
  username: 'lecteur' + n,
});

it('laisse défiler la liste des avis dans la feuille', () => {
  let tree;
  act(() => {
    tree = renderer.create(
      <CommentsPanel
        comments={[review(1), review(2), review(3)]}
        isVisible
        visibleSetter={() => {}}
      />,
    );
  });
  const scrollViews = tree.root.findAllByType(ScrollView);
  // La feuille, puis la liste des avis qu'elle contient
  expect(scrollViews).toHaveLength(2);
  const list = scrollViews[1];
  expect(list.props.nestedScrollEnabled).toBe(true);
  expect(list.findAllByType('ReviewCard')).toHaveLength(3);
  // La feuille se ferme en glissant son titre, jamais la liste
  expect(tree.root.findByType('Modal').props.scrollable).toBe(true);
  const header = tree.root.findByType('DragArea');
  expect(header.findAllByType(ScrollView)).toHaveLength(0);
  expect(
    header.findAll(node => node.props.children === 'Avis des lecteurs').length,
  ).toBeGreaterThan(0);
});

it("montre l'icône des avis quand il n'y en a aucun", () => {
  let tree;
  act(() => {
    tree = renderer.create(
      <CommentsPanel comments={[]} isVisible visibleSetter={() => {}} />,
    );
  });
  expect(
    tree.root.findAllByProps({name: 'BDovoreIcons/comments'}),
  ).toHaveLength(1);
});
