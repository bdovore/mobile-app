/* Tests of the sponsored links of the album screen (AchatSponsorIcon). */

import React from 'react';
import {FlatList} from 'react-native';
import renderer, {act} from 'react-test-renderer';

jest.mock('../styles/CommonStyles', () => ({CommonStyles: {sponsorIcon: {}}}));

import {AchatSponsorIcon} from '../components/AchatSponsorIcon';

const album = {
  ID_TOME: 1,
  TITRE_TOME: 'Un album',
  EAN_EDITION: '9782800000000',
  ISBN_EDITION: '2800000000',
};

const render = props => {
  let tree;
  act(() => {
    tree = renderer.create(<AchatSponsorIcon {...props} />);
  });
  return tree;
};
const update = (tree, props) =>
  act(() => {
    tree.update(<AchatSponsorIcon {...props} />);
  });
const sponsorLabels = tree => {
  const lists = tree.root.findAllByType(FlatList);
  return lists.length
    ? lists[0].props.data.map(sponsor => sponsor.label)
    : null;
};

beforeEach(() => {
  global.isConnected = true;
  global.hideSponsoredLinks = false;
  global.sponsorsList = null;
});

describe('AchatSponsorIcon', () => {
  it('shows the default sponsors', () => {
    const tree = render({album});
    expect(sponsorLabels(tree).sort()).toEqual(['Amazon', 'BDfugue']);
  });

  it('does not crash when the connection changes between two renders', () => {
    // A hook called after a conditional return makes React throw
    // "Rendered more hooks than during the previous render"
    global.isConnected = false;
    const tree = render({album});
    expect(sponsorLabels(tree)).toBeNull();

    global.isConnected = true;
    expect(() => update(tree, {album})).not.toThrow();
    expect(sponsorLabels(tree)).not.toBeNull();

    global.isConnected = false;
    expect(() => update(tree, {album})).not.toThrow();
    expect(sponsorLabels(tree)).toBeNull();
  });

  it('keeps the sponsors order when the album screen is rendered again', () => {
    global.sponsorsList = JSON.stringify(
      ['A', 'B', 'C', 'D', 'E', 'F'].map(label => ({
        label,
        title: label,
        logo: label,
        patterns: {title: 'https://' + label + '/{title}'},
      })),
    );
    const tree = render({album});
    const order = sponsorLabels(tree);
    for (let i = 0; i < 5; i++) {
      update(tree, {album, style: {marginTop: i}});
      expect(sponsorLabels(tree)).toEqual(order);
    }
  });

  it('ignores invalid sponsors received from the server', () => {
    global.sponsorsList = JSON.stringify([
      {label: 'NoPatterns', title: 'x', logo: 'x'},
      null,
      {
        label: 'Valid',
        title: 'v',
        logo: 'v',
        patterns: {ean: 'https://valid/{ean}'},
      },
    ]);
    const tree = render({album});
    expect(sponsorLabels(tree)).toEqual(['Valid']);
  });

  it('does not crash on an album without title nor codes', () => {
    const tree = render({album: {ID_TOME: 2}});
    expect(sponsorLabels(tree)).toBeNull();
  });
});
