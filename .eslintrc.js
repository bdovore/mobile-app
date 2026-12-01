module.exports = {
  root: true,
  extends: '@react-native-community',
  overrides: [
    {
      // Jest setup and test helpers use the jest globals
      files: ['jest.setup.js', 'test-utils/**/*.js'],
      env: {jest: true},
    },
  ],
};
