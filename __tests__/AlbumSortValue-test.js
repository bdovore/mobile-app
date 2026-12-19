/* Tests of the value of the sort criterion displayed on the albums (dates of
 * addition, purchase and publication), in list and grid modes.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {AlbumItem} from '../components/AlbumItem';
import {AlbumGridItem} from '../components/AlbumGridItem';
import {
  AlbumSortModes,
  getAlbumSortInfo,
  showsAlbumSortValue,
} from '../api/AlbumSort';

jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));
jest.mock('../components/BottomSheet', () => ({BottomSheet: 'BottomSheet'}));
jest.mock('../components/AlbumMarkers', () => ({AlbumMarkers: 'AlbumMarkers'}));
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {ratingStarColor: {color: 'gold'}},
  AlbumImageWidth: 80,
  AlbumImageHeight: 120,
  bdovored: 'red',
  bdovorlightred: 'red',
}));
jest.mock('../api/APIManager', () => ({}));
jest.mock('../api/CollectionManager', () => ({}));
jest.mock('../api/Helpers', () => ({
  toDict: item => item,
  getNowDateString: () => '2026-06-01 10:00:00',
  convertDate: date => date.split('-').reverse().join('/'),
  dateToString: date => date.substring(0, 10).split('-').reverse().join('/'),
  formatParutionDate: date => (date ?? '').split('-').reverse().join('/'),
}));

const album = {
  ID_TOME: 1,
  ID_EDITION: 1,
  TITRE_TOME: 'Le Bouclier arverne',
  NOM_SERIE: 'Astérix',
  NUM_TOME: 11,
  DATE_AJOUT: '2024-03-15 10:00:00',
  DATE_ACHAT: '2023-12-24',
  DTE_PARUTION: '1968-01-15',
};

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

const render = element => {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
};
const texts = tree =>
  tree.root
    .findAllByType(Text)
    .map(text => [].concat(text.props.children).join(''));

describe('value of the sort criterion', () => {
  it('is given for the dates only', () => {
    const shown = Object.keys(AlbumSortModes).filter(showsAlbumSortValue);
    expect(shown).toEqual(['ajout', 'achat', 'parution']);
    expect(getAlbumSortInfo('titre', album)).toBeNull();
    expect(getAlbumSortInfo('inconnu', album)).toBeNull();
  });

  it('gives the date used by the sort, with the icon of the mode', () => {
    expect(getAlbumSortInfo('ajout', album)).toEqual({
      icon: AlbumSortModes.ajout.icon,
      label: '15/03/2024',
      isPublicationDate: false,
    });
    expect(getAlbumSortInfo('achat', album).label).toBe('24/12/2023');
    expect(getAlbumSortInfo('parution', album)).toEqual({
      icon: AlbumSortModes.parution.icon,
      label: '15/01/1968',
      isPublicationDate: true,
    });
    // The date of the edition first, as for the sort
    const reissue = {...album, DATE_PARUTION_EDITION: '2024-05-02'};
    expect(getAlbumSortInfo('parution', reissue).label).toBe('02/05/2024');
  });

  it('gives an empty label for an album without value', () => {
    expect(getAlbumSortInfo('achat', {...album, DATE_ACHAT: null}).label).toBe(
      '',
    );
    expect(getAlbumSortInfo('ajout', {...album, DATE_AJOUT: ''}).label).toBe(
      '',
    );
  });
});

describe('list mode', () => {
  it('displays the value of the sort criterion', () => {
    const tree = render(
      <AlbumItem
        navigation={{}}
        item={album}
        index={0}
        collectionMode
        sortInfo={getAlbumSortInfo('achat', album)}
      />,
    );
    expect(texts(tree)).toContain('24/12/2023');
  });

  it('displays nothing more without sort value', () => {
    const tree = render(
      <AlbumItem
        navigation={{}}
        item={{...album, DATE_ACHAT: null}}
        index={0}
        collectionMode
        sortInfo={getAlbumSortInfo('achat', {...album, DATE_ACHAT: null})}
      />,
    );
    expect(texts(tree)).toEqual(['Le Bouclier arverne', 'Astérix', 'Tome 11']);
  });

  it('does not display the publication date twice', () => {
    const upcoming = {...album, DTE_PARUTION: '2026-09-01'};
    const tree = render(
      <AlbumItem
        navigation={{}}
        item={upcoming}
        index={0}
        sortInfo={getAlbumSortInfo('parution', upcoming)}
      />,
    );
    // Only the date of an upcoming album ("Parution le ...")
    expect(texts(tree).filter(text => text.includes('01/09/2026'))).toEqual([
      'Parution le 01/09/2026',
    ]);
  });
});

describe('grid mode', () => {
  it('displays the value of the sort criterion on a detail line', () => {
    const tree = render(
      <AlbumGridItem
        navigation={{}}
        item={album}
        width={150}
        sortInfo={getAlbumSortInfo('ajout', album)}
      />,
    );
    expect(texts(tree).some(text => text.includes('15/03/2024'))).toBe(true);
  });

  it('keeps the detail line without value (same card height)', () => {
    const noDate = {...album, DATE_AJOUT: null};
    const tree = render(
      <AlbumGridItem
        navigation={{}}
        item={noDate}
        width={150}
        sortInfo={getAlbumSortInfo('ajout', noDate)}
      />,
    );
    expect(texts(tree).some(text => text.endsWith('–'))).toBe(true);
  });
});
