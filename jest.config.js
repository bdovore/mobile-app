module.exports = {
  preset: 'react-native',
  setupFiles: [
    './node_modules/react-native-gesture-handler/jestSetup.js',
    './jest.setup.js',
  ],
  // Some dependencies are published untranspiled (ES modules, JSX, Flow):
  // they must be transformed by Babel like the app sources.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-.*|@react-navigation|@realm|@rneui|gifted-charts-core)/)',
  ],
};
