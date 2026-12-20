/* Tests of what screen readers are told about the controls that show only an
 * icon or an image: the close button of the menus, the collection markers
 * (check boxes, with their state) and the sponsored links.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {MarkerButton} from '../components/MarkerButton';
import {GridMarkerButton} from '../components/GridMarkers';
import {MenuSheet} from '../components/MenuSheet';
import {AchatSponsorIcon} from '../components/AchatSponsorIcon';

jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/BottomSheet', () => ({
  BottomSheet: ({children}) => children,
}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: new Proxy({}, {get: () => ({})}),
  bdovored: 'red',
  bdovorlightred: 'red',
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

let tree;
const render = element => {
  act(() => {
    tree = renderer.create(element);
  });
};
afterEach(() => act(() => tree.unmount()));

// The host views told to screen readers, by label
const accessible = label =>
  tree.root.findAll(
    node =>
      typeof node.type === 'string' && node.props.accessibilityLabel === label,
  )[0]?.props;

it('labels the close button of the menus', () => {
  render(
    <MenuSheet visible title="Trier" onClose={jest.fn()}>
      {null}
    </MenuSheet>,
  );
  expect(accessible('Fermer')).toMatchObject({accessibilityRole: 'button'});
});

it('tells whether a collection marker is checked', () => {
  render(<MarkerButton icon="check" text="Lu" checked onPress={jest.fn()} />);
  expect(accessible('Lu')).toMatchObject({
    accessibilityRole: 'checkbox',
    accessibilityState: {checked: true},
  });
  act(() =>
    tree.update(<MarkerButton icon="check" text="Lu" onPress={jest.fn()} />),
  );
  expect(accessible('Lu').accessibilityState).toEqual({checked: false});
  // While being changed
  act(() =>
    tree.update(
      <MarkerButton
        icon="check"
        text="Lu"
        checked
        processing
        onPress={jest.fn()}
      />,
    ),
  );
  expect(accessible('Lu').accessibilityState).toEqual({
    checked: true,
    busy: true,
  });
});

it('tells whether a marker of the grid is checked', () => {
  render(
    <GridMarkerButton icon="check" label="J'ai" checked onPress={jest.fn()} />,
  );
  expect(accessible("J'ai")).toMatchObject({
    accessibilityRole: 'checkbox',
    accessibilityState: {checked: true},
  });
  // A simple button stays a button
  act(() =>
    tree.update(
      <GridMarkerButton
        icon="more"
        label="Plus d'actions"
        onPress={jest.fn()}
      />,
    ),
  );
  expect(accessible("Plus d'actions").accessibilityRole).toBe('button');
});

it('labels the logos of the sponsored links', () => {
  global.isConnected = true;
  global.hideSponsoredLinks = false;
  global.sponsorsList = null;
  render(
    <AchatSponsorIcon
      album={{ID_TOME: 1, TITRE_TOME: 'Un album', EAN_EDITION: '9782800000000'}}
    />,
  );
  expect(accessible('Achetez sur BDfugue !')).toMatchObject({
    accessibilityRole: 'link',
  });
});
