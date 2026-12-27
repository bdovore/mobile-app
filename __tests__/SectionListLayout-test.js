/* Layout of the items of a SectionList, given without measuring them. */
import {makeSectionListItemLayout} from '../components/SectionListLayout';

const getItemLayout = makeSectionListItemLayout({
  itemHeight: 100,
  separatorHeight: 1,
  sectionHeaderHeight: 30,
});
const makeSections = counts =>
  counts.map(count => ({data: Array(count).fill({})}));
// [offset, length] of all the items: each section has a header and a footer
const layouts = counts => {
  const sections = makeSections(counts);
  const nbItems = counts.reduce((total, count) => total + count + 2, 0);
  return Array.from({length: nbItems}, (_, index) => {
    const layout = getItemLayout(sections, index);
    expect(layout.index).toBe(index);
    return [layout.offset, layout.length];
  });
};

it('places the headers, the rows and the footers of the sections', () => {
  expect(layouts([2, 1])).toEqual([
    [0, 30],
    [30, 100],
    [131, 100], // after the separator
    [231, 0], // no separator after the last row
    [231, 30],
    [261, 100],
    [361, 0],
  ]);
});

it('handles the empty sections', () => {
  expect(layouts([0, 1])).toEqual([
    [0, 30],
    [30, 0],
    [30, 30],
    [60, 100],
    [160, 0],
  ]);
});

it('handles a list without section, and an index after the end', () => {
  expect(getItemLayout([], 0)).toEqual({length: 0, offset: 0, index: 0});
  expect(getItemLayout(null, 0)).toEqual({length: 0, offset: 0, index: 0});
  expect(getItemLayout(makeSections([1]), 3)).toEqual({
    length: 0,
    offset: 130,
    index: 3,
  });
});
