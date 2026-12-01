import React, {useState} from 'react';
import renderer, {act} from 'react-test-renderer';
import {StyleSheet, Text, View} from 'react-native';
import * as ReactNative from 'react-native';
import {withScreenContainer} from '../components/ScreenContainer';

let mockInsets = {top: 0, bottom: 0, left: 0, right: 0};
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockInsets,
}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {screenStyle: {backgroundColor: '#123456'}},
}));

let colorScheme;
let mounts;

// A screen with an internal state, to detect re-mounts
function CounterScreen({route}) {
  const [count, setCount] = useState(0);
  React.useEffect(() => {
    mounts++;
  }, []);
  return (
    <Text testID="screen" onPress={() => setCount(c => c + 1)}>
      {route.params.name}:{count}
    </Text>
  );
}
const Screen = withScreenContainer(CounterScreen);

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  mockInsets = {top: 0, bottom: 0, left: 0, right: 0};
  colorScheme = 'dark';
  mounts = 0;
  jest
    .spyOn(ReactNative, 'useColorScheme')
    .mockImplementation(() => colorScheme);
});

afterEach(() => jest.restoreAllMocks());

const render = () => {
  let tree;
  act(() => {
    tree = renderer.create(<Screen route={{params: {name: 'A'}}} />);
  });
  return tree;
};
const containerStyle = tree =>
  StyleSheet.flatten(tree.root.findAllByType(View)[0].props.style);
const label = tree =>
  tree.root.findByProps({testID: 'screen'}).props.children.join('');

it('passes its props to the screen', () => {
  const tree = render();
  expect(label(tree)).toBe('A:0');
  expect(Screen.displayName).toBe('ScreenContainer(CounterScreen)');
});

it('keeps the screen content away from the system bars in landscape', () => {
  mockInsets = {top: 24, bottom: 0, left: 0, right: 48};
  const tree = render();
  expect(containerStyle(tree)).toMatchObject({
    flex: 1,
    paddingLeft: 0,
    paddingRight: 48,
    backgroundColor: '#123456',
  });
  // Top and bottom insets are handled by the header and the tab bar
  expect(containerStyle(tree).paddingTop).toBeUndefined();
  expect(containerStyle(tree).paddingBottom).toBeUndefined();
});

it('re-mounts the screen when the system theme changes', () => {
  const tree = render();
  act(() => tree.root.findByProps({testID: 'screen'}).props.onPress());
  expect(label(tree)).toBe('A:1');
  expect(mounts).toBe(1);

  // Unrelated update: the screen keeps its state
  act(() => tree.update(<Screen route={{params: {name: 'A'}}} />));
  expect(label(tree)).toBe('A:1');
  expect(mounts).toBe(1);

  // Theme change: the screen is re-mounted with the new styles
  colorScheme = 'light';
  act(() => tree.update(<Screen route={{params: {name: 'A'}}} />));
  expect(mounts).toBe(2);
  expect(label(tree)).toBe('A:0');
});
