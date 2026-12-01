import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Dimensions, StyleSheet, Text, TouchableOpacity} from 'react-native';
import {AlbumGridItem} from '../components/AlbumGridItem';
import {SerieItem} from '../components/SerieItem';
import {CoverGridItem} from '../components/CoverGridItem';
import {
  albumGridDetailCount,
  getGridItemHeight,
  serieGridDetailCount,
} from '../components/GridLayout';
import {
  getGridListTuning,
  makeGridItemLayout,
} from '../hooks/useAlbumPresentation';

jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));
jest.mock('../components/BottomSheet', () => ({BottomSheet: 'BottomSheet'}));
jest.mock('../components/AlbumMarkers', () => ({AlbumMarkers: 'AlbumMarkers'}));
jest.mock('../components/SerieMarkers', () => ({SerieMarkers: 'SerieMarkers'}));
jest.mock('../components/RatingStars', () => ({RatingStars: 'RatingStars'}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {},
  AlbumImageWidth: 90,
}));
jest.mock('../api/APIManager', () => ({}));
jest.mock('../api/SettingsManager', () => ({
  __esModule: true,
  default: {},
  GridSizes: {small: 95, medium: 130, large: 180},
}));
jest.mock('../api/Helpers', () => ({
  toDict: item => item,
  getNowDateString: () => '2026-01-01',
  convertDate: d => d,
  pluralWord: (n, w) => `${n} ${w}`,
  pluralize: (n, w) => w,
}));
jest.mock('../api/CollectionManager', () => ({
  getNbOfUserAlbumsInSerie: () => 2,
}));

const album = {
  ID_TOME: 1,
  ID_EDITION: 1,
  ID_SERIE: 1,
  TITRE_TOME: 'Tome',
  NOM_SERIE: 'Série',
  NUM_TOME: 1,
  DTE_PARUTION: '2025-01-01',
};
const {fontScale} = Dimensions.get('window');

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

// Height actually given to the card by CoverGridItem
const renderedCardHeight = element => {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  const card = tree.root.findByType(CoverGridItem).findByType(TouchableOpacity);
  const height = StyleSheet.flatten(card.props.style).height;
  act(() => tree.unmount());
  return height;
};

// getItemLayout of the lists relies on these detail counts: if a card gets a
// new detail line, its detail count must be updated too.
it.each([false, true])(
  'gives album cards the height used by the lists (showEditionDate=%s)',
  showEditionDate => {
    const width = 137;
    expect(
      renderedCardHeight(
        <AlbumGridItem
          navigation={{}}
          item={album}
          width={width}
          showEditionDate={showEditionDate}
        />,
      ),
    ).toBe(
      getGridItemHeight(
        width,
        albumGridDetailCount(showEditionDate),
        fontScale,
      ),
    );
  },
);

// Series of the collection (status), to complete (missing albums, no status),
// search results (status, no missing albums), and without any optional data
const series = {
  collection: {
    ID_SERIE: 1,
    NOM_SERIE: 'Série',
    NB_ALBUM: 4,
    LIB_FLG_FINI_SERIE: 'Fini',
  },
  toComplete: {ID_SERIE: 1, NOM_SERIE: 'Série', nb_album: 2},
  search: {
    ID_SERIE: 1,
    NOM_SERIE: 'Série',
    NB_ALBUM: 4,
    LIB_FLG_FINI_SERIE: 'En cours',
  },
  both: {
    ID_SERIE: 1,
    NOM_SERIE: 'Série',
    NB_ALBUM: 4,
    LIB_FLG_FINI_SERIE: 'En cours',
    nb_album: 2,
  },
  bare: {ID_SERIE: 1, NOM_SERIE: 'Série'},
};

const renderSerieCard = (item, collectionMode = false) => {
  let tree;
  act(() => {
    tree = renderer.create(
      <SerieItem
        navigation={{}}
        item={item}
        gridWidth={137}
        collectionMode={collectionMode}
        showExclude={!collectionMode}
      />,
    );
  });
  return tree;
};

// Text of the detail lines of a serie card (the first Text is the title)
const serieDetails = item => {
  const tree = renderSerieCard(item);
  const texts = tree.root
    .findByType(CoverGridItem)
    .findAllByType(Text)
    .slice(1)
    .map(text => [].concat(text.props.children).join(''));
  act(() => tree.unmount());
  return texts;
};

it.each(Object.keys(series))(
  'gives %s serie cards the height used by the lists',
  key => {
    const width = 137;
    expect(
      renderedCardHeight(
        <SerieItem
          navigation={{}}
          item={series[key]}
          gridWidth={width}
          collectionMode={key === 'collection'}
          showExclude={key !== 'collection'}
        />,
      ),
    ).toBe(getGridItemHeight(width, serieGridDetailCount(), fontScale));
  },
);

it('never leaves an empty line below the serie title', () => {
  expect(serieDetails(series.collection)).toEqual(['Fini', '2 / 4']);
  expect(serieDetails(series.search)).toEqual(['En cours', '2 / 4']);
  // The status is not provided for the series to complete
  expect(serieDetails(series.toComplete)).toEqual([
    '2 album',
    '2 album manquant',
  ]);
  // The missing albums are preferred to the status when both are available
  expect(serieDetails(series.both)).toEqual(['2 / 4', '2 album manquant']);
  // Missing information leaves an empty line at the bottom of the card only
  const bare = serieDetails(series.bare);
  expect(bare[0].trim()).not.toBe('');
  expect(bare[bare.length - 1].trim()).toBe('');
});

it('keeps the same card height whatever the content', () => {
  const width = 120;
  const sparse = {...album, NUM_TOME: 0, DTE_PARUTION: null, TITRE_TOME: ''};
  const long = {...album, TITRE_TOME: 'Un titre beaucoup trop long '.repeat(5)};
  const heights = [album, sparse, long].map(item =>
    renderedCardHeight(
      <AlbumGridItem
        navigation={{}}
        item={item}
        width={width}
        showEditionDate
      />,
    ),
  );
  expect(new Set(heights).size).toBe(1);
});

it('computes grid rows layout below the list header', () => {
  const layout = makeGridItemLayout(130, 2, 1, 40);
  const height = getGridItemHeight(130, 2, 1);
  expect(layout(null, 0)).toEqual({length: height, offset: 40, index: 0});
  expect(layout(null, 10)).toEqual({
    length: height,
    offset: 40 + 10 * height,
    index: 10,
  });
  // Larger fonts make taller cards
  expect(getGridItemHeight(130, 2, 1.5)).toBeGreaterThan(height);
});

it('renders enough grid rows to fill the screen, but not more', () => {
  const rowHeight = 250;
  const tuning = getGridListTuning(rowHeight, 800);
  expect(tuning.initialNumToRender * rowHeight).toBeGreaterThanOrEqual(800);
  expect(tuning.initialNumToRender).toBeLessThan(6);
  expect(tuning.maxToRenderPerBatch).toBeGreaterThanOrEqual(2);
  expect(tuning.windowSize).toBeLessThan(10);
  // Very tall rows still render at least one row per batch
  expect(
    getGridListTuning(2000, 800).initialNumToRender,
  ).toBeGreaterThanOrEqual(1);
});
