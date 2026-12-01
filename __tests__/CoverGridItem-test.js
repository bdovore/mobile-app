import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {StyleSheet, Text, View} from 'react-native';
import {
  CoverGridItem,
  CoverGridDetail,
  GridRow,
} from '../components/CoverGridItem';
import {
  chunkSections,
  getGridColumns,
  sectionItems,
} from '../hooks/useAlbumPresentation';

jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {screenStyle: {backgroundColor: '#fff'}},
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../api/Helpers', () => ({
  setAndSaveGlobal: (name, value) => {
    global[name] = value;
  },
}));
jest.mock('@react-native-community/netinfo', () => ({
  fetch: () => Promise.resolve({}),
  addEventListener: jest.fn(),
}));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

it('keeps grid layout stable and puts actions over the cover', () => {
  let tree;
  act(() => {
    tree = renderer.create(
      <>
        {['Court', 'Un titre très long qui doit être tronqué'].map(title => (
          <CoverGridItem
            key={title}
            item={{}}
            width={100}
            category={1}
            title={title}
            actions={<View testID="markers" />}>
            <CoverGridDetail>Série</CoverGridDetail>
          </CoverGridItem>
        ))}
      </>,
    );
  });
  try {
    const cards = tree.root.findAllByType(CoverGridItem);
    const titles = cards.map(card =>
      StyleSheet.flatten(card.findAllByType(Text)[0].props.style),
    );
    expect(titles[0].height).toBeGreaterThan(0);
    expect(titles[1].height).toBe(titles[0].height);
    for (const card of cards) {
      const title = card.findAllByType(Text)[0];
      expect(title.props.numberOfLines).toBe(1);
      expect(title.props.ellipsizeMode).toBe('tail');
      const slot = card.findByProps({testID: 'markers'}).parent;
      const style = StyleSheet.flatten(slot.props.style);
      expect(style.position).toBe('absolute');
      expect(style.bottom).toBeGreaterThanOrEqual(0);
      expect(style.right).toBeGreaterThanOrEqual(0);
    }
  } finally {
    act(() => tree.unmount());
  }
});

it('renders grid rows with fixed width cells', () => {
  let tree;
  act(() => {
    tree = renderer.create(
      <GridRow
        items={['a', 'b']}
        width={120}
        renderCell={item => <Text>{item}</Text>}
      />,
    );
  });
  const cells = tree.root.findAllByType(Text).map(t => t.parent);
  expect(cells.map(c => StyleSheet.flatten(c.props.style).width)).toEqual([
    120, 120,
  ]);
  act(() => tree.unmount());
});

it('derives the number of columns from the available width', () => {
  // Phone
  expect(getGridColumns(400, 'small')).toBe(4);
  expect(getGridColumns(400, 'medium')).toBe(3);
  expect(getGridColumns(400, 'large')).toBe(2);
  // Tablet
  expect(getGridColumns(800, 'large')).toBeGreaterThan(
    getGridColumns(400, 'large'),
  );
  // Never less than 2 columns, unknown size falls back to medium
  expect(getGridColumns(150, 'large')).toBe(2);
  expect(getGridColumns(400, 'unknown')).toBe(getGridColumns(400, 'medium'));
});

it('splits sections into rows and keeps the original items', () => {
  const sections = chunkSections(
    [
      {title: 'A', data: [1, 2, 3, 4, 5]},
      {title: 'B', data: []},
    ],
    2,
  );
  expect(sections[0].data).toEqual([[1, 2], [3, 4], [5]]);
  expect(sectionItems(sections[0])).toEqual([1, 2, 3, 4, 5]);
  expect(sections[1].data).toEqual([]);
  expect(sectionItems({data: [1]})).toEqual([1]);
});
