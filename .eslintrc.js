module.exports = {
  root: true,
  extends: '@react-native-community',
  rules: {
    // `x == null` is the idiom for "null or undefined"
    eqeqeq: ['warn', 'always', {null: 'ignore'}],
  },
  overrides: [
    {
      // Jest setup and test helpers use the jest globals
      files: ['jest.setup.js', 'test-utils/**/*.js'],
      env: {jest: true},
    },
  ],
};
