/* Tests of the common styles: computed for the current theme. */
import {StyleSheet} from 'react-native';

// Loaded first, as by the app: these modules import each other
import '../api/Helpers';
import {CommonStyles, rebuildSheet} from '../styles/CommonStyles';

const colors = () => ({
  background: StyleSheet.flatten(CommonStyles.screenStyle).backgroundColor,
  text: StyleSheet.flatten(CommonStyles.defaultText).color,
  link: StyleSheet.flatten(CommonStyles.linkText).color,
});
const light = {background: 'white', text: 'black', link: '#990000'};
const dark = {background: '#1c1c1c', text: 'white', link: '#e90101'};

afterEach(() => {
  global.isDarkMode = false;
  rebuildSheet();
});

it('follows the theme, once rebuilt', () => {
  expect(colors()).toEqual(light);
  global.isDarkMode = true;
  expect(colors()).toEqual(light);
  rebuildSheet();
  expect(colors()).toEqual(dark);
  global.isDarkMode = false;
  rebuildSheet();
  expect(colors()).toEqual(light);
});

it('keeps the same style objects as long as the theme is the same', () => {
  const style = CommonStyles.defaultText;
  rebuildSheet();
  expect(CommonStyles.defaultText).toBe(style);
});
