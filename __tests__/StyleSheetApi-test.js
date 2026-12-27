/* A member of StyleSheet removed by a React Native upgrade is silently
 * undefined: spreading it in a style is no error, the style just loses its
 * position (columns of the statistics floating above their axis with
 * React Native 0.86, which removed absoluteFillObject).
 */

import fs from 'fs';
import path from 'path';
import {StyleSheet} from 'react-native';

const root = path.join(__dirname, '..');

const sourceFiles = dir =>
  fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(file);
    }
    return /\.(js|jsx|ts|tsx)$/.test(entry.name) ? [file] : [];
  });

const files = [
  path.join(root, 'App.tsx'),
  ...['api', 'components', 'hooks', 'screens', 'styles'].flatMap(dir =>
    sourceFiles(path.join(root, dir)),
  ),
];

it('only uses members of StyleSheet that exist', () => {
  const used = files.flatMap(file =>
    [...fs.readFileSync(file, 'utf8').matchAll(/\bStyleSheet\.(\w+)/g)].map(
      match => ({file: path.relative(root, file), member: match[1]}),
    ),
  );
  expect(used.length).toBeGreaterThan(0);
  expect(used.filter(({member}) => StyleSheet[member] === undefined)).toEqual(
    [],
  );
});

it('fills the parent with absoluteFill spread in a style', () => {
  expect({...StyleSheet.absoluteFill}).toEqual({
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  });
});
