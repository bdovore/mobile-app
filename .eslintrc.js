module.exports = {
  root: true,
  extends: '@react-native-community',
  rules: {
    // `x == null` is the idiom for "null or undefined"
    eqeqeq: ['warn', 'always', {null: 'ignore'}],
    // The navigation options (headerRight, tabBarLabel…) are render
    // functions called by react-navigation, not nested components
    'react/no-unstable-nested-components': ['warn', {allowAsProps: true}],
  },
  overrides: [
    {
      // Jest setup and test helpers use the jest globals
      files: ['jest.setup.js', 'test-utils/**/*.js'],
      env: {jest: true},
    },
  ],
};
