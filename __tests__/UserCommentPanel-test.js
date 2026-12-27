/* Tests of the rating of an album (UserCommentPanel and RatingStars). */

import React from 'react';
import {Text} from 'react-native';
import renderer, {act} from 'react-test-renderer';

jest.mock('react-native-haptic-feedback', () => ({trigger: jest.fn()}));
jest.mock(
  '@react-native-vector-icons/material-design-icons/static',
  () => 'Icons',
);
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/Star', () => 'Star');
jest.mock('../components/MenuSheet', () => ({
  MenuSheet: ({children}) => children,
  MenuCard: ({children}) => children,
}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {defaultText: {}, center: {}, ratingStarColor: {}},
  windowHeight: 800,
}));
jest.mock('../styles/MenuTheme', () => ({getMenuTheme: () => ({})}));
jest.mock('../api/APIManager', () => ({
  sendAlbumComment: jest.fn(() => Promise.resolve()),
}));
jest.mock('../api/CollectionManager', () => ({
  getUserRating: jest.fn(() => null),
  setUserRating: jest.fn(),
}));

const APIManager = require('../api/APIManager');
const CollectionManager = require('../api/CollectionManager');
const {RatingStars, noteAtPosition} = require('../components/RatingStars');
const UserCommentPanel = require('../panels/UserCommentPanel').default;

const album = {ID_TOME: 1, ID_SERIE: 2, NUM_TOME: 1, TITRE_TOME: 'Album'};

const render = element => {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  global.login = 'lecteur';
});

describe('RatingStars', () => {
  // The row of stars that follows the finger (150 pixels wide)
  const starsRow = tree => {
    const row = tree.root.find(node => node.props.onResponderMove);
    act(() => row.props.onLayout({nativeEvent: {layout: {width: 150}}}));
    return row;
  };
  // The row is at 100 on the screen: locationX is only relative to the row
  // while the finger is on it
  const touch = (row, handler, x, locationX = x) =>
    act(() => row.props[handler]({nativeEvent: {locationX, pageX: 100 + x}}));
  const stars = tree =>
    tree.root.findAllByType('Icons').map(icon => icon.props.name);

  it('gives a note by half star, from a half star to 5 stars', () => {
    expect(noteAtPosition(0, 150)).toBe(0.5);
    expect(noteAtPosition(10, 150)).toBe(0.5);
    expect(noteAtPosition(16, 150)).toBe(1);
    expect(noteAtPosition(100, 150)).toBe(3.5);
    expect(noteAtPosition(150, 150)).toBe(5);
    expect(noteAtPosition(400, 150)).toBe(5);
    expect(noteAtPosition(-20, 150)).toBe(0.5);
  });

  it('shows the stars to give a note even without note', () => {
    const tree = render(<RatingStars note={0} editable callback={jest.fn()} />);
    expect(stars(tree)).toEqual(Array(5).fill('star-outline'));
  });

  it('updates the note while the finger slides, not only at the release', () => {
    const callback = jest.fn();
    const tree = render(
      <RatingStars note={2.5} editable callback={callback} />,
    );
    const row = starsRow(tree);
    // Not taken over by the sheet (which closes on a right swipe)
    expect(row.props.onResponderTerminationRequest()).toBe(false);

    touch(row, 'onResponderGrant', 40);
    touch(row, 'onResponderMove', 70);
    touch(row, 'onResponderMove', 71); // Same half star: no new note
    touch(row, 'onResponderMove', 100);
    expect(callback.mock.calls.map(call => call[0])).toEqual([1.5, 2.5, 3.5]);

    // Out of the row, locationX is relative to another view
    touch(row, 'onResponderMove', -30, 60);
    expect(callback).toHaveBeenLastCalledWith(0.5);
    touch(row, 'onResponderMove', 400, 10);
    expect(callback).toHaveBeenLastCalledWith(5);

    act(() =>
      tree.update(<RatingStars note={3.5} editable callback={callback} />),
    );
    expect(stars(tree)).toEqual([
      'star',
      'star',
      'star',
      'star-half-full',
      'star-outline',
    ]);
  });

  it('shows nothing in view only mode without note', () => {
    const tree = render(<RatingStars note={0} />);
    expect(tree.toJSON()).toBeNull();
  });

  it('draws the average of a serie without truncating it', () => {
    const tree = render(<RatingStars note="7.8" />);
    expect(tree.root.findByType('Star').props.score).toBe(7.8);
  });
});

describe('UserCommentPanel', () => {
  const renderPanel = () =>
    render(
      <UserCommentPanel
        album={album}
        comments={[]}
        isVisible={true}
        visibleSetter={jest.fn()}
      />,
    );
  const setRate = (tree, rate) =>
    act(() => tree.root.findByType(RatingStars).props.callback(rate));
  const save = tree =>
    act(() =>
      tree.root
        .findAll(node => node.props.onPress && node.props.disabled != null)[0]
        .props.onPress(),
    );
  const texts = tree =>
    tree.root.findAllByType(Text).map(node => node.props.children);

  it('sends an integer note from 1 to 10', () => {
    const tree = renderPanel();
    setRate(tree, 3.7);
    save(tree);
    expect(APIManager.sendAlbumComment.mock.calls[0][2]).toBe(7);
  });

  it('shows a message when the server answers with an error status', () => {
    APIManager.sendAlbumComment.mockImplementation((id, callback) => {
      callback({error: true});
      return Promise.resolve();
    });
    const tree = renderPanel();
    save(tree);
    expect(texts(tree)).toContain(
      "Le serveur n'a pas pu traiter la demande. Réessayez plus tard.",
    );
    expect(CollectionManager.setUserRating).not.toHaveBeenCalled();
  });
});
