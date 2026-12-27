/* The icons used by the app exist in the icon fonts: a missing one would only
 * be shown as a question mark.
 */
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const {BDovoreGlyphs, CUSTOM_ICONS} = require('../components/Icon');

const ROOT = path.join(__dirname, '..');
const glyphs = {
  BDovoreIcons: BDovoreGlyphs,
  Ionicons: require('@react-native-vector-icons/ionicons/glyphmaps/Ionicons.json'),
  MaterialDesignIcons: require('@react-native-vector-icons/material-design-icons/glyphmaps/MaterialDesignIcons.json'),
  Custom: CUSTOM_ICONS,
};
const exists = (name, collection = 'MaterialDesignIcons') => {
  const parts = name.split('/');
  const [col, glyph] = parts.length > 1 ? parts : [collection, name];
  return !!glyphs[col]?.[glyph];
};

// Texts an expression may give: the ones of a condition are left out
const textsOf = node => {
  switch (node?.type) {
    case 'StringLiteral':
      return [node.value];
    case 'JSXExpressionContainer':
      return textsOf(node.expression);
    case 'ConditionalExpression':
      return [...textsOf(node.consequent), ...textsOf(node.alternate)];
    case 'LogicalExpression':
      return [...textsOf(node.left), ...textsOf(node.right)];
    default:
      return [];
  }
};

const ICON_FIELD = /^(icon|\w+Icon|icon(Enabled|Disabled))$/;
const ICON_COMPONENTS = {
  Icon: 'MaterialDesignIcons',
  Icons: 'MaterialDesignIcons',
  Ionicons: 'Ionicons',
};

// Components of the account forms, whose icons are Ionicons
const ACCOUNT_COMPONENTS = Object.keys(require('../components/AccountForm'));

// [{name, collection, file}] of the icons written in a source file
const iconsOf = file => {
  const icons = [];
  const add = (node, collection) =>
    textsOf(node).forEach(name => icons.push({name, collection, file}));
  const ast = babel.parseSync(fs.readFileSync(path.join(ROOT, file), 'utf8'), {
    filename: path.join(ROOT, file),
    cwd: ROOT,
  });
  babel.traverse(ast, {
    JSXAttribute({node, parent}) {
      const collection = ICON_COMPONENTS[parent.name.name];
      if (node.name.name === 'name' && collection) {
        add(node.value, collection);
      } else if (ICON_FIELD.test(node.name.name)) {
        add(
          node.value,
          ACCOUNT_COMPONENTS.includes(parent.name.name)
            ? 'Ionicons'
            : undefined,
        );
      }
    },
    ObjectProperty({node}) {
      if (ICON_FIELD.test(node.key.name)) {
        add(node.value);
      }
    },
    VariableDeclarator({node}) {
      if (/icons?(name)?$/i.test(node.id.name)) {
        const {init} = node;
        // Icons by key, but not a style
        (init?.type === 'ObjectExpression'
          ? init.properties.map(({value}) => value)
          : [init]
        ).forEach(value => add(value));
      }
    },
  });
  return icons;
};

const icons = ['api', 'components', 'panels', 'routes', 'screens']
  .flatMap(dir =>
    fs
      .readdirSync(path.join(ROOT, dir))
      .filter(name => name.endsWith('.js'))
      .map(name => path.join(dir, name)),
  )
  .flatMap(iconsOf);

it('finds the icons in the sources', () => {
  expect(new Set(icons.map(({name}) => name)).size).toBeGreaterThan(100);
});

it('only uses existing icons', () => {
  const missing = icons.filter(
    ({name, collection}) => !exists(name, collection),
  );
  expect(missing).toEqual([]);
});

it('composes the custom icons with existing ones', () => {
  Object.values(CUSTOM_ICONS)
    .flat()
    .forEach(([collection, glyph]) =>
      expect([glyph, exists(glyph, collection)]).toEqual([glyph, true]),
    );
});

it('ships the font of the icons specific to the app', () => {
  const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
  expect(
    fs.existsSync(path.join(ROOT, 'assets/native/fonts/BDovoreIcons.ttf')),
  ).toBe(true);
  expect(read('android/app/build.gradle')).toContain('assets/native');
  expect(read('ios/bdovore.xcodeproj/project.pbxproj')).toContain(
    'BDovoreIcons.ttf in Resources',
  );
  ['BDovoreIcons', 'Ionicons', 'MaterialDesignIcons'].forEach(font =>
    expect(read('ios/bdovore/Info.plist')).toContain(font + '.ttf'),
  );
});
