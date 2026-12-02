module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // Must stay the last plugin (used by react-native-reanimated)
  plugins: ['react-native-worklets/plugin'],
};
