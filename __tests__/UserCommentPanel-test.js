/* Tests of the rating of an album (UserCommentPanel and RatingStars). */

import React from 'react';
import {Text} from 'react-native';
import renderer, {act} from 'react-test-renderer';

jest.mock('react-native-elements', () => ({Rating: 'Rating'}));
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
const {RatingStars} = require('../components/RatingStars');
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
  it('shows the stars to give a note even without note', () => {
    const tree = render(<RatingStars note={0} editable callback={jest.fn()} />);
    const rating = tree.root.findByType('Rating');
    // Half stars, at least one half star (a note of 0 removes the rating)
    expect(rating.props.jumpValue).toBe(0.5);
    expect(rating.props.minValue).toBe(0.5);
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
    act(() => tree.root.findByType('Rating').props.onFinishRating(rate));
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
