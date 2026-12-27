const common = {
  preset: '@react-native/jest-preset',
  setupFiles: [
    './node_modules/react-native-gesture-handler/jestSetup.js',
    './jest.setup.js',
  ],
  // Some dependencies are published untranspiled (ES modules, JSX, Flow):
  // they must be transformed by Babel like the app sources.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-.*|@react-navigation|@react-native-vector-icons)/)',
  ],
};

// The tests run twice, as on iOS and as on Android: Platform.OS and the files
// of the modules (.ios.js, .android.js) are those of the platform. A single
// one: npx jest --selectProjects android
module.exports = {
  projects: ['ios', 'android'].map(platform => ({
    ...common,
    displayName: platform,
    haste: {
      defaultPlatform: platform,
      platforms: ['android', 'ios', 'native'],
    },
  })),
};
