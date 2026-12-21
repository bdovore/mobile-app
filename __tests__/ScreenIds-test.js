/* Tests for the screen ids used to avoid stacking the same album/serie/author
 * screen twice (e.g. on a double tap) in the navigation stacks.
 */

import fs from 'fs';
import path from 'path';
import {
  CommonActions,
  StackActions,
  StackRouter,
} from '@react-navigation/routers';

import {
  getAlbumScreenId,
  getAuteurScreenId,
  getSerieScreenId,
} from '../routes/ScreenIds';

const album = (ID_TOME, ID_EDITION) => ({
  item: {ID_TOME, ID_EDITION, TITRE_TOME: 'Album ' + ID_TOME},
});
const serie = ID_SERIE => ({item: {ID_SERIE, NOM_SERIE: 'Serie ' + ID_SERIE}});
const author = ID_AUTEUR => ({
  author: {ID_AUTEUR, PSEUDO: 'Author ' + ID_AUTEUR},
});

describe('screen ids', () => {
  it('identifies an album by its tome and edition', () => {
    expect(getAlbumScreenId({params: album(5264, 306562)})).toBe('5264-306562');
    // Ids coming from the API (strings) or the database (ints) must match
    expect(getAlbumScreenId({params: album('5264', '306562')})).toBe(
      getAlbumScreenId({params: album(5264, 306562)}),
    );
    expect(getAlbumScreenId({params: album(5264, 1)})).not.toBe(
      getAlbumScreenId({params: album(5264, 2)}),
    );
    expect(getAlbumScreenId({params: album(5264)})).toBe('5264-');
  });

  it('identifies a serie and an author by their id', () => {
    expect(getSerieScreenId({params: serie(5)})).toBe('5');
    expect(getSerieScreenId({params: serie('5')})).toBe('5');
    expect(getAuteurScreenId({params: author(42)})).toBe('42');
    expect(getAuteurScreenId({params: author('42')})).toBe('42');
  });

  it('returns no id when the params are incomplete', () => {
    expect(getAlbumScreenId({params: undefined})).toBeUndefined();
    expect(getAlbumScreenId({params: {item: {}}})).toBeUndefined();
    expect(getSerieScreenId({params: {}})).toBeUndefined();
    expect(getAuteurScreenId({params: {author: {}}})).toBeUndefined();
  });
});

describe('stack navigation with screen ids', () => {
  const routeNames = ['Collection', 'Album', 'Serie', 'Auteur'];
  const options = {
    routeNames,
    routeParamList: {},
    routeGetIdList: {
      Album: getAlbumScreenId,
      Serie: getSerieScreenId,
      Auteur: getAuteurScreenId,
    },
  };
  const router = StackRouter({});

  const run = (...actions) =>
    actions.reduce(
      (state, action) =>
        router.getStateForAction(state, action, options) ?? state,
      router.getInitialState(options),
    );
  const stack = state =>
    state.routes.map(
      r =>
        r.name +
        (options.routeGetIdList[r.name]
          ? ':' + options.routeGetIdList[r.name]({params: r.params})
          : ''),
    );
  const push = (name, params) => StackActions.push(name, params);
  const back = () => CommonActions.goBack();

  it('does not stack the same album twice on a double tap', () => {
    const state = run(push('Album', album(1, 10)), push('Album', album(1, 10)));
    expect(stack(state)).toEqual(['Collection', 'Album:1-10']);
    expect(
      stack(
        run(push('Album', album(1, 10)), push('Album', album(1, 10)), back()),
      ),
    ).toEqual(['Collection']);
  });

  it('does not stack the same serie or author twice on a double tap', () => {
    expect(
      stack(run(push('Serie', serie(5)), push('Serie', serie(5)))),
    ).toEqual(['Collection', 'Serie:5']);
    expect(
      stack(run(push('Auteur', author(7)), push('Auteur', author(7)))),
    ).toEqual(['Collection', 'Auteur:7']);
  });

  it('still stacks different albums (e.g. similar albums)', () => {
    const state = run(push('Album', album(1, 10)), push('Album', album(2, 20)));
    expect(stack(state)).toEqual(['Collection', 'Album:1-10', 'Album:2-20']);
    expect(
      stack(
        run(push('Album', album(1, 10)), push('Album', album(2, 20)), back()),
      ),
    ).toEqual(['Collection', 'Album:1-10']);
  });

  it('still stacks another edition of the same album', () => {
    expect(
      stack(run(push('Album', album(1, 10)), push('Album', album(1, 11)))),
    ).toEqual(['Collection', 'Album:1-10', 'Album:1-11']);
  });

  it('moves an already opened album on top without losing the screens in between', () => {
    // Album -> its serie -> the same album from the serie screen
    const state = run(
      push('Album', album(1, 10)),
      push('Serie', serie(5)),
      push('Album', album(1, 10)),
    );
    expect(stack(state)).toEqual(['Collection', 'Serie:5', 'Album:1-10']);
    expect(state.index).toBe(2);
    expect(
      stack(
        run(
          push('Album', album(1, 10)),
          push('Serie', serie(5)),
          push('Album', album(1, 10)),
          back(),
        ),
      ),
    ).toEqual(['Collection', 'Serie:5']);
  });

  it('handles author -> album -> same author', () => {
    const state = run(
      push('Auteur', author(7)),
      push('Album', album(1, 10)),
      push('Auteur', author(7)),
    );
    expect(stack(state)).toEqual(['Collection', 'Album:1-10', 'Auteur:7']);
  });
});

describe('navigation stacks declaration', () => {
  // Make sure every album/serie/author screen of every stack uses a screen id
  const source = fs.readFileSync(
    path.join(__dirname, '../routes/MainTab.js'),
    'utf8',
  );
  const screens = [
    // Declaration up to its options (it may span several lines)
    ...source.matchAll(
      /<(\w+)\.Screen\s+name=["'](Album|Serie|Auteur)["'][\s\S]*?(?:options=|\/>)/g,
    ),
  ];

  it('declares the album/serie/author screens once, used by each stack', () => {
    expect(screens.length).toBe(3);
    const stacks = [...source.matchAll(/\{detailScreens\((\w+)\)\}/g)].map(
      m => m[1],
    );
    expect(stacks.sort()).toEqual([
      'CollectionStack',
      'CommentsStack',
      'DashboardStack',
      'LoansStack',
      'NewsStack',
      'SearchStack',
      'ToCompleteStack',
      'WishlistStack',
    ]);
  });

  it.each([
    ['Album', 'getAlbumScreenId'],
    ['Serie', 'getSerieScreenId'],
    ['Auteur', 'getAuteurScreenId'],
  ])('uses a screen id for the %s screen', (name, getId) => {
    const declarations = screens.filter(m => m[2] === name);
    expect(declarations.length).toBe(1);
    declarations.forEach(m => expect(m[0]).toContain('getId={' + getId + '}'));
  });
});
