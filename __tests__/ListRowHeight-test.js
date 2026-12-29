import {
  AlbumImageHeight,
  AlbumItemHeight,
  CommonStyles,
} from '../styles/CommonStyles';

it('counts the separator, as drawn, in the height of the rows', () => {
  expect(AlbumItemHeight - AlbumImageHeight).toBeCloseTo(
    CommonStyles.separatorStyle.borderBottomWidth,
  );
});
