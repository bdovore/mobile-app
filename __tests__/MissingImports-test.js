/* Static check: every source file using a React Native API object (Alert,
 * Linking, Platform...) must import it. A missing import is a crash at runtime,
 * except for Platform.OS/Platform.select that Metro inlines at build time (but
 * which then breaks under jest or another bundler).
 */

import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const sourceDirs = [
  'api',
  'components',
  'panels',
  'routes',
  'screens',
  'styles',
];
const apis = [
  'Alert',
  'Linking',
  'Platform',
  'Dimensions',
  'Keyboard',
  'AppState',
  'Share',
];

const sourceFiles = [
  'App.tsx',
  ...sourceDirs.flatMap(dir =>
    fs
      .readdirSync(path.join(root, dir))
      .filter(file => /\.(js|tsx?)$/.test(file))
      .map(file => path.join(dir, file)),
  ),
];

// Remove comments so that commented code is not considered
const stripComments = code =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const reactNativeImports = code => {
  const names = new Set();
  for (const match of code.matchAll(
    /import\s*\{([^}]*)\}\s*from\s*['"]react-native['"]/g,
  )) {
    match[1]
      .split(',')
      .map(name =>
        name
          .trim()
          .split(/\s+as\s+/)
          .pop(),
      )
      .forEach(name => names.add(name));
  }
  return names;
};

describe('React Native API imports', () => {
  it.each(sourceFiles)('%s imports the React Native APIs it uses', file => {
    const code = stripComments(fs.readFileSync(path.join(root, file), 'utf8'));
    const imported = reactNativeImports(code);
    const missing = apis.filter(
      api =>
        // API used as an object, not as a property of another object (a spread is allowed)
        new RegExp('(?<![\\w$])(?<![^.]\\.)' + api + '\\.\\w').test(code) &&
        !imported.has(api) &&
        // Declared locally (e.g. a variable or another import)
        !new RegExp(
          '(const|let|var|import)\\s+(\\{[^}]*\\b)?' + api + '\\b',
        ).test(code),
    );
    expect(missing).toEqual([]);
  });
});
