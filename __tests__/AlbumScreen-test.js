/* Tests of the album sheet (AlbumScreen): the attributes of the album in the
 * collection typed by the user (borrower, price) show the saved value again
 * when they could not be saved. The text typed (memo...) is saved when the
 * keyboard is closed without leaving the field, and is not replaced by a
 * refresh (marker change) before.
 */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
} from 'react-native';
import {DateTimePickerAndroid} from '@react-native-community/datetimepicker';
import AlbumScreen from '../screens/AlbumScreen';
import {Icon} from '../components/Icon';
import CollectionManager from '../api/CollectionManager';
import {rebuildSheet} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';

jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAwareScrollView: 'KeyboardAwareScrollView',
}));
jest.mock('react-native-inappbrowser-reborn', () => ({InAppBrowser: {}}));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({
  fetch: () => Promise.resolve({}),
  addEventListener: jest.fn(),
}));
jest.mock('../components/AlbumMarkers', () => ({AlbumMarkers: 'AlbumMarkers'}));
jest.mock('../components/AchatSponsorIcon', () => ({
  AchatSponsorIcon: 'AchatSponsorIcon',
}));
jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../components/MenuSheet', () => ({OptionSheet: 'OptionSheet'}));
jest.mock('../panels/CommentsPanel', () => 'CommentsPanel');
jest.mock('../panels/UserCommentPanel', () => 'UserCommentPanel');
jest.mock('../api/APIManager', () => ({
  fetchSimilAlbums: jest.fn(),
  fetchAlbumComments: jest.fn(),
  fetchExcludeStatusOfSerieAlbums: jest.fn(),
  getAlbumCoverURL: () => 'cover',
  fetchSerie: jest.fn(),
}));
jest.mock('../api/CollectionManager', () => ({
  isAlbumInCollection: jest.fn(() => true),
  getAlbumInCollection: jest.fn(),
  getNbOfUserAlbumsInSerie: jest.fn(() => 1),
  fetchAlbumEditions: jest.fn(),
  getAlbumEditionsInCollection: jest.fn(() => []),
  setAlbumBorrower: jest.fn(),
  setAlbumBorrowerEmail: jest.fn(),
  setAlbumPrice: jest.fn(),
  setAlbumComment: jest.fn(),
  setAlbumPurchaseDate: jest.fn(),
  applySerieExclusions: jest.fn(),
  isAlbumExcluded: jest.fn(() => false),
  getSerieInCollection: jest.fn(),
  getUserRating: jest.fn(() => 0),
}));

// Keyboard events, sent by the tests
const keyboardListeners = new Map();
jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
  keyboardListeners.set(event, listener);
  return {remove: () => keyboardListeners.delete(event)};
});
const closeKeyboard = () =>
  act(() => keyboardListeners.get('keyboardDidHide')?.());

const album = {
  ID_TOME: 1,
  ID_EDITION: 10,
  ID_SERIE: 100,
  TITRE_TOME: 'Tome 1',
  NOM_SERIE: 'Série',
};
let saved;
let tree;

// As at the launch of the app
beforeAll(() => rebuildSheet());

beforeEach(() => {
  jest.clearAllMocks();
  global.isConnected = true;
  global.localTimestamp = global.serverTimestamp = '2026-12-20 10:00:00';
  saved = {...album, FLG_PRET: 'O', NOM_PRET: 'Paul', EMAIL_PRET: '', cote: ''};
  CollectionManager.getAlbumInCollection.mockImplementation(() => saved);
  act(() => {
    tree = renderer.create(
      <AlbumScreen
        route={{params: {item: album}}}
        navigation={{push: jest.fn(), addListener: () => () => {}}}
      />,
    );
  });
  // Shows the attributes of the album in the collection
  act(() =>
    tree.root.findByProps({testID: 'copy-details-toggle'}).props.onPress(),
  );
});

afterEach(() => act(() => tree.unmount()));

// 'status': J'ai, Je veux, Ignorer; 'copy': Lu, Prêt...
const markers = part =>
  tree.root
    .findAllByType('AlbumMarkers')
    .find(node => node.props.part === part);

const input = placeholder =>
  tree.root
    .findAllByType(TextInput)
    .find(field => field.props.placeholder === placeholder);
const type = (placeholder, text) => {
  act(() => input(placeholder).props.onChangeText(text));
  act(() => input(placeholder).props.onEndEditing());
};

it('shows the saved borrower again when the new one could not be saved', () => {
  type('Nom', 'Jacques');
  expect(CollectionManager.setAlbumBorrower).toHaveBeenCalledWith(
    album,
    'Jacques',
    expect.any(Function),
  );
  const callback = CollectionManager.setAlbumBorrower.mock.calls[0][2];
  act(() => callback({error: 'Erreur de connexion au serveur.'}));
  expect(input('Nom').props.value).toBe('Paul');
});

it('keeps the new borrower once saved', () => {
  type('Nom', 'Jacques');
  const callback = CollectionManager.setAlbumBorrower.mock.calls[0][2];
  saved.NOM_PRET = 'Jacques';
  act(() => callback({error: ''}));
  expect(input('Nom').props.value).toBe('Jacques');
});

it('shows the saved borrower again when the collection must be synchronized first', () => {
  // The app refuses changes before the sync (an alert tells it)
  global.serverTimestamp = '2026-12-20 11:00:00';
  type('Nom', 'Jacques');
  expect(CollectionManager.setAlbumBorrower).not.toHaveBeenCalled();
  expect(input('Nom').props.value).toBe('Paul');
});

it('shows the saved price again when the collection must be synchronized first', () => {
  global.serverTimestamp = '2026-12-20 11:00:00';
  type('0,00', '12,50');
  expect(CollectionManager.setAlbumPrice).not.toHaveBeenCalled();
  expect(input('0,00').props.value).toBe('');
});

// Button holding the given text
const buttonOf = label =>
  tree.root
    .findAllByType(TouchableOpacity)
    .find(node =>
      node.findAllByType(Text).some(text => text.props.children === label),
    );
const memoButton = () => buttonOf('Ajouter un mémo privé');

it('shows the memo action as the other ones, with its own icon', () => {
  const look = button => {
    const {backgroundColor, borderRadius, paddingHorizontal, paddingVertical} =
      StyleSheet.flatten(button.props.style);
    return {backgroundColor, borderRadius, paddingHorizontal, paddingVertical};
  };
  const iconOf = button => button.findByType(Icon).props.name;
  expect(look(memoButton())).toEqual(look(buttonOf('Corriger')));
  expect(iconOf(memoButton())).toBe('note-plus-outline');
  // Replaced by the field once pressed
  act(() => memoButton().props.onPress());
  expect(memoButton()).toBeUndefined();
  expect(input('Entrez vos remarques ici')).toBeDefined();
});

describe('text typed and not saved yet', () => {
  const showMemo = () => act(() => memoButton().props.onPress());
  const typeOnly = (placeholder, text) =>
    act(() => input(placeholder).props.onChangeText(text));

  it('saves the memo when the keyboard is closed without leaving the field', () => {
    showMemo();
    typeOnly('Entrez vos remarques ici', 'Très bon état');
    expect(CollectionManager.setAlbumComment).not.toHaveBeenCalled();

    closeKeyboard();
    expect(CollectionManager.setAlbumComment).toHaveBeenCalledWith(
      album,
      'Très bon état',
      expect.any(Function),
    );
  });

  it('saves the borrower and the price the same way', () => {
    typeOnly('Nom', 'Jacques');
    typeOnly('0,00', '12,50');
    closeKeyboard();
    expect(CollectionManager.setAlbumBorrower).toHaveBeenCalledWith(
      album,
      'Jacques',
      expect.any(Function),
    );
    expect(CollectionManager.setAlbumPrice).toHaveBeenCalledWith(
      album,
      '12.50',
      expect.any(Function),
    );
  });

  it('keeps the memo typed when a marker is changed meanwhile', () => {
    showMemo();
    typeOnly('Entrez vos remarques ici', 'Très bon état');
    // Lu, Prêt...: the screen shows the saved values again
    act(() => markers('copy').props.refreshCallback());
    expect(input('Entrez vos remarques ici').props.value).toBe('Très bon état');
    // and still saves it
    closeKeyboard();
    expect(CollectionManager.setAlbumComment).toHaveBeenCalledTimes(1);
  });

  it('shows the saved values again on refresh once saved', () => {
    typeOnly('Nom', 'Jacques');
    act(() => input('Nom').props.onEndEditing());
    saved.NOM_PRET = 'Jacques';
    const callback = CollectionManager.setAlbumBorrower.mock.calls[0][2];
    act(() => callback({error: ''}));
    act(() => markers('copy').props.refreshCallback());
    expect(input('Nom').props.value).toBe('Jacques');
    // Already saved: closing the keyboard sends nothing more
    closeKeyboard();
    expect(CollectionManager.setAlbumBorrower).toHaveBeenCalledTimes(1);
  });

  it('saves the memo typed when leaving the screen', () => {
    showMemo();
    typeOnly('Entrez vos remarques ici', 'Très bon état');
    act(() => tree.unmount());
    expect(CollectionManager.setAlbumComment).toHaveBeenCalledTimes(1);
    // afterEach unmounts it again
    tree = {unmount: () => {}};
  });

  it('keeps the memo to send it again when it could not be saved', () => {
    showMemo();
    typeOnly('Entrez vos remarques ici', 'Très bon état');
    closeKeyboard();
    const callback = CollectionManager.setAlbumComment.mock.calls[0][2];
    act(() => callback({error: 'Erreur de connexion au serveur.'}));
    act(() => markers('copy').props.refreshCallback());
    expect(input('Entrez vos remarques ici').props.value).toBe('Très bon état');
    closeKeyboard();
    expect(CollectionManager.setAlbumComment).toHaveBeenCalledTimes(2);
  });
});

describe('saving feedback of the price', () => {
  const message = () =>
    tree.root.findAllByProps({testID: 'save-error'})[0]?.props.children;
  const isShown = props => tree.root.findAllByProps(props).length > 0;

  it('shows a spinner while saving, then a check that disappears', () => {
    jest.useFakeTimers();
    type('0,00', '12,5');
    expect(input('0,00').props.value).toBe('12,50');
    expect(input('0,00').props.editable).toBe(false);
    expect(isShown({testID: 'save-saving'})).toBe(true);

    const callback = CollectionManager.setAlbumPrice.mock.calls[0][2];
    saved.cote = '12.50';
    act(() => callback({error: ''}));
    expect(isShown({testID: 'save-saving'})).toBe(false);
    expect(isShown({name: 'check-circle'})).toBe(true);
    expect(input('0,00').props.editable).toBe(true);

    act(() => jest.advanceTimersByTime(2000));
    expect(isShown({name: 'check-circle'})).toBe(false);
    jest.useRealTimers();
  });

  it('keeps an invalid price typed and tells how to fix it', () => {
    type('0,00', '12,5x');
    expect(CollectionManager.setAlbumPrice).not.toHaveBeenCalled();
    expect(input('0,00').props.value).toBe('12,5x');
    expect(message()).toBe('Prix invalide, exemple : 12,50');

    // The message disappears as soon as the price is fixed
    act(() => input('0,00').props.onChangeText('12,5'));
    expect(message()).toBeUndefined();
    act(() => input('0,00').props.onEndEditing());
    expect(CollectionManager.setAlbumPrice).toHaveBeenCalledWith(
      album,
      '12.50',
      expect.any(Function),
    );
  });

  it('does not replace an invalid price typed on refresh', () => {
    type('0,00', '12,5x');
    act(() => markers('copy').props.refreshCallback());
    expect(input('0,00').props.value).toBe('12,5x');
  });

  it('shows the saved price again and tells it when the server refuses it', () => {
    type('0,00', '12,50');
    const callback = CollectionManager.setAlbumPrice.mock.calls[0][2];
    act(() => callback({error: 'Erreur de connexion au serveur.'}));
    expect(input('0,00').props.value).toBe('');
    expect(message()).toBe("Le prix n'a pas pu être enregistré");
    expect(isShown({name: 'check-circle'})).toBe(false);
  });

  it('keeps the spinner when the end of editing is reported twice', () => {
    // onEndEditing and onSubmitEditing are both called by the "done" key
    act(() => input('0,00').props.onChangeText('12,50'));
    act(() => input('0,00').props.onSubmitEditing());
    saved.cote = '12.50';
    act(() => input('0,00').props.onEndEditing());
    expect(CollectionManager.setAlbumPrice).toHaveBeenCalledTimes(1);
    expect(isShown({testID: 'save-saving'})).toBe(true);
  });
});

describe('saving feedback of the memo and the borrower', () => {
  const MEMO = 'Entrez vos remarques ici';
  const errors = () =>
    tree.root
      .findAllByProps({testID: 'save-error'})
      .filter(node => typeof node.type === 'function')
      .map(node => node.props.children);
  const statusOf = placeholder =>
    tree.root
      .findAllByProps({testID: 'attribute-input'})
      .find(
        box =>
          box.findAllByType(TextInput)[0].props.placeholder === placeholder,
      )
      .findAllByProps({testID: 'save-saving'}).length > 0
      ? 'saving'
      : null;
  const showMemo = () => act(() => memoButton().props.onPress());
  const checks = () => tree.root.findAllByProps({name: 'check-circle'}).length;

  it('keeps the memo visible while saving, then shows a check', () => {
    jest.useFakeTimers();
    showMemo();
    type(MEMO, 'Très bon état');
    expect(input(MEMO).props.value).toBe('Très bon état');
    expect(statusOf(MEMO)).toBe('saving');

    const callback = CollectionManager.setAlbumComment.mock.calls[0][2];
    saved.comment = 'Très bon état';
    act(() => callback({error: ''}));
    expect(statusOf(MEMO)).toBeNull();
    expect(checks()).toBe(1);
    act(() => jest.advanceTimersByTime(2000));
    expect(checks()).toBe(0);
    jest.useRealTimers();
  });

  it('tells when the memo could not be saved, and keeps it', () => {
    showMemo();
    type(MEMO, 'Très bon état');
    const callback = CollectionManager.setAlbumComment.mock.calls[0][2];
    act(() => callback({error: 'Erreur de connexion au serveur.'}));
    expect(input(MEMO).props.value).toBe('Très bon état');
    expect(errors()).toEqual([
      'Mémo non enregistré : il sera renvoyé à la prochaine modification',
    ]);

    // Sent again at the next end of editing: the message disappears once saved
    act(() => input(MEMO).props.onEndEditing());
    expect(CollectionManager.setAlbumComment).toHaveBeenCalledTimes(2);
    act(() => CollectionManager.setAlbumComment.mock.calls[1][2]({error: ''}));
    expect(errors()).toEqual([]);
  });

  it('keeps the memo typed offline, even on refresh, and tells it', () => {
    global.isConnected = false;
    showMemo();
    type(MEMO, 'Très bon état');
    expect(CollectionManager.setAlbumComment).not.toHaveBeenCalled();
    expect(errors()).toEqual([
      'Mémo non enregistré : il sera renvoyé à la prochaine modification',
    ]);
    act(() => markers('copy').props.refreshCallback());
    expect(input(MEMO).props.value).toBe('Très bon état');
  });

  it('shows a check once the borrower is saved', () => {
    type('Nom', 'Jacques');
    expect(statusOf('Nom')).toBe('saving');
    saved.NOM_PRET = 'Jacques';
    act(() => CollectionManager.setAlbumBorrower.mock.calls[0][2]({error: ''}));
    expect(checks()).toBe(1);
    expect(errors()).toEqual([]);
  });

  it('tells when the borrower could not be saved', () => {
    type('Email / Tel', 'paul@example.com');
    act(() =>
      CollectionManager.setAlbumBorrowerEmail.mock.calls[0][2]({
        error: 'Erreur de connexion au serveur.',
      }),
    );
    expect(input('Email / Tel').props.value).toBe('');
    expect(errors()).toEqual(["L'emprunteur n'a pas pu être enregistré"]);
  });

  it('tells when the price could not be saved offline', () => {
    global.isConnected = false;
    type('0,00', '12,50');
    expect(CollectionManager.setAlbumPrice).not.toHaveBeenCalled();
    expect(input('0,00').props.value).toBe('');
    expect(errors()).toEqual(["Le prix n'a pas pu être enregistré"]);
  });
});

describe('saving feedback of the purchase date', () => {
  // iOS: picker in the screen; Android: button opening the native calendar
  const picker = () => {
    if (Platform.OS === 'ios') {
      return tree.root.findByType('DateTimePicker').props;
    }
    const button = tree.root.findAll(
      node => node.props.title === "Date d'achat" && node.props.onPress,
    )[0];
    act(() => button.props.onPress());
    return DateTimePickerAndroid.open.mock.calls.slice(-1)[0][0];
  };
  const pick = (year, month, day) => {
    const {onValueChange} = picker();
    act(() => onValueChange({}, new Date(year, month - 1, day)));
  };
  const dateStatus = () => {
    const icon = tree.root.findByProps({testID: 'purchase-date-status'});
    if (icon.findAllByProps({testID: 'save-saving'}).length) {
      return 'saving';
    }
    if (icon.findAllByProps({name: 'check-circle'}).length) {
      return 'saved';
    }
    return icon.findAllByProps({name: 'alert-circle'}).length ? 'error' : null;
  };
  const errors = () =>
    tree.root
      .findAllByProps({testID: 'save-error'})
      .filter(node => typeof node.type === 'function')
      .map(node => node.props.children);

  beforeEach(() => {
    saved.DATE_ACHAT = '2026-01-10 00:00:00';
  });

  if (Platform.OS === 'android') {
    it('opens the calendar on the years, to reach an old one quickly', () => {
      expect(picker().startOnYearSelection).toBe(true);
    });

    it.each([true, false])('is a field as the price (dark: %s)', dark => {
      global.isDarkMode = dark;
      rebuildSheet();
      pick(2026, 3, 15);
      const look = node => {
        const {backgroundColor, borderRadius, height} = StyleSheet.flatten(
          node.props.style,
        );
        return {backgroundColor, borderRadius, height};
      };
      const field = tree.root.findAll(
        node => node.props.title === "Date d'achat" && node.props.onPress,
      )[0];
      const price = tree.root.findAllByProps({testID: 'price-field'})[0];
      expect(look(field)).toEqual(look(price));
      expect(field.props.accessibilityLabel).toBe("Date d'achat : 15/03/2026");
      const text = field.findByType(Text);
      expect(text.props.children).toBe('15/03/2026');
      expect(StyleSheet.flatten(text.props.style).color).toBe(
        getMenuTheme().text,
      );
      global.isDarkMode = false;
      rebuildSheet();
    });
  }

  it('keeps the new date shown while saving, then shows a check', () => {
    jest.useFakeTimers();
    pick(2026, 3, 15);
    expect(CollectionManager.setAlbumPurchaseDate).toHaveBeenCalledWith(
      album,
      '2026-03-15',
      expect.any(Function),
    );
    expect(picker().value.getMonth()).toBe(2);
    expect(dateStatus()).toBe('saving');

    saved.DATE_ACHAT = '2026-03-15';
    act(() =>
      CollectionManager.setAlbumPurchaseDate.mock.calls[0][2]({error: ''}),
    );
    expect(dateStatus()).toBe('saved');
    act(() => jest.advanceTimersByTime(2000));
    expect(dateStatus()).toBeNull();
    jest.useRealTimers();
  });

  it('shows the saved date again and tells it when the server refuses it', () => {
    pick(2026, 3, 15);
    act(() =>
      CollectionManager.setAlbumPurchaseDate.mock.calls[0][2]({
        error: 'Erreur de connexion au serveur.',
      }),
    );
    expect(picker().value.getMonth()).toBe(0);
    expect(dateStatus()).toBe('error');
    expect(errors()).toEqual(["La date d'achat n'a pas pu être enregistrée"]);
  });

  it('tells when the date could not be saved offline', () => {
    global.isConnected = false;
    pick(2026, 3, 15);
    expect(CollectionManager.setAlbumPurchaseDate).not.toHaveBeenCalled();
    expect(errors()).toEqual(["La date d'achat n'a pas pu être enregistrée"]);
  });

  it('removes the message once a date is saved', () => {
    global.isConnected = false;
    pick(2026, 3, 15);
    global.isConnected = true;
    pick(2026, 3, 16);
    act(() =>
      CollectionManager.setAlbumPurchaseDate.mock.calls[0][2]({error: ''}),
    );
    expect(errors()).toEqual([]);
  });
});

describe('header', () => {
  const show = (item, params = {}) => {
    const navigation = {push: jest.fn(), addListener: () => () => {}};
    act(() => tree.unmount());
    act(() => {
      tree = renderer.create(
        <AlbumScreen
          route={{params: {item: {...album, ...item}, ...params}}}
          navigation={navigation}
        />,
      );
    });
  };
  const textOf = node =>
    [node.props.children]
      .flat(3)
      .map(child => (child?.props ? textOf(child) : child ?? ''))
      .join('');
  const byId = testID => tree.root.findAllByProps({testID})[0];
  const sections = () =>
    tree.root
      .findAll(node => node.props.sectionName)
      .map(node => node.props.sectionName);

  it.each([true, false])(
    'shows the own rating beside "J\'ai", readable on the cover (dark: %s)',
    dark => {
      global.isDarkMode = dark;
      CollectionManager.getUserRating.mockReturnValue({note: 5});
      show();
      const rating = byId('user-rating');
      const theme = getMenuTheme();
      const label = rating.findByType(Text);
      expect(label.props.children).toBe('Ma note : 2.5');
      expect(StyleSheet.flatten(label.props.style).color).toBe(theme.text);
      expect(rating.props.accessibilityRole ?? 'button').toBe('button');
      CollectionManager.getUserRating.mockReturnValue(0);
      global.isDarkMode = false;
    },
  );

  // As large as before the information went beside it
  it.each([
    [411, 180],
    [360, 158],
    [1280, 180],
  ])('shows a large cover on a window of %d dp', (windowWidth, expected) => {
    const {Dimensions} = require('react-native');
    const initial = Dimensions.get('window');
    const resize = window => act(() => Dimensions.set({window}));
    show();
    resize({...initial, width: windowWidth});
    const cover = tree.root
      .findAllByType('CoverImage')
      .map(node => StyleSheet.flatten(node.props.style))
      .find(style => style?.width);
    expect(Math.round(cover.width)).toBe(expected);
    expect(cover.height / cover.width).toBeCloseTo(244 / 180);
    resize(initial);
  });

  it('proposes to rate an album owned, only when connected', () => {
    show();
    expect(byId('user-rating').findByType(Text).props.children).toBe('Noter');
    global.isConnected = false;
    show();
    expect(byId('user-rating')).toBeUndefined();
  });

  it('only shows the status buttons for an album not owned', () => {
    CollectionManager.isAlbumInCollection.mockReturnValue(false);
    show();
    expect(markers('status')).toBeDefined();
    expect(markers('copy')).toBeUndefined();
    expect(byId('user-rating')).toBeUndefined();
    expect(sections()).not.toContain('Collection');

    // Added with "J'ai": its section appears
    CollectionManager.isAlbumInCollection.mockReturnValue(true);
    act(() => markers('status').props.refreshCallback());
    expect(markers('copy')).toBeDefined();
    expect(sections()).toContain('Collection');
  });

  it('gives the serie, the title and the volume, and leaves the rest to "Infos Album"', () => {
    show({
      TITRE_TOME: 'Le phare, Tome 3',
      NUM_TOME: 3,
      NOM_GENRE: 'Fantastique',
      scpseudo: 'Morel, Anna',
      depseudo: 'Lenoir, Hugo',
      copseudo: 'Caradec, Inès',
    });
    expect(textOf(byId('hero-title'))).toBe('Le phare');
    expect(byId('hero-infos').findAllByType(Text).map(textOf)).toEqual([
      'Série',
      'Le phare',
      'Tome 3',
    ]);
    const texts = tree.root.findAllByType(Text).map(textOf);
    expect(texts).toContain('Fantastique');
    expect(texts).toContain('Hugo Lenoir');
  });

  it('does not repeat the serie as the title of a volume without its own', () => {
    show({TITRE_TOME: 'Série, Tome 2', NUM_TOME: 2, NOM_GENRE: 'Humour'});
    expect(textOf(byId('hero-title'))).toBe('Tome 2');
    const texts = tree.root.findAllByType(Text).map(textOf);
    expect(texts.filter(text => text === 'Série')).toHaveLength(1);
    expect(texts).toContain('Humour');
  });

  it('writes the name of a one shot once, and still opens its serie', () => {
    show({TITRE_TOME: 'Série'});
    const names = () =>
      tree.root
        .findAllByType(Text)
        .map(textOf)
        .filter(text => text === 'Série');
    expect(names()).toHaveLength(1);
    expect(textOf(byId('hero-serie').findByType(Text))).toBe('Voir la série');
    show({TITRE_TOME: 'Série'}, {dontShowSerieScreen: true});
    expect(names()).toHaveLength(1);
    expect(byId('hero-serie')).toBeUndefined();
  });

  it('writes a long title smaller, without cutting it', () => {
    const styleOf = title => {
      show({TITRE_TOME: title});
      expect(byId('hero-title').props.numberOfLines).toBeUndefined();
      return StyleSheet.flatten(byId('hero-title').props.style).fontSize;
    };
    expect(styleOf('Un titre vraiment très long '.repeat(3))).toBeLessThan(
      styleOf('Court'),
    );
  });

  it('does not open the serie from which the album was opened', () => {
    show({}, {dontShowSerieScreen: true});
    expect(byId('hero-serie').props.disabled).toBe(true);
    show();
    expect(byId('hero-serie').props.disabled).toBe(false);
  });
});

it('shows the readers reviews with the same icon as in the menu', () => {
  const {fetchAlbumComments} = require('../api/APIManager');
  const onFetched = fetchAlbumComments.mock.calls[0][1];
  act(() => onFetched({items: [{NOTE: 8, COMMENT: 'Très bon'}]}));
  expect(
    tree.root.findAllByProps({name: 'BDovoreIcons/comments'}),
  ).toHaveLength(1);
});

it('shows that the album is excluded once the server tells it', () => {
  const {fetchExcludeStatusOfSerieAlbums} = require('../api/APIManager');
  const [, onFetched] = fetchExcludeStatusOfSerieAlbums.mock.calls[0];
  // The marker reads the flag while it is rendered: a new element is needed
  const marker = () => markers('status').props;
  const before = marker();
  CollectionManager.isAlbumExcluded.mockReturnValueOnce(true);
  act(() => onFetched({error: '', items: ['0']}));
  expect(CollectionManager.applySerieExclusions).toHaveBeenCalledWith(
    {ID_SERIE: album.ID_SERIE},
    [album],
    ['0'],
  );
  expect(marker()).not.toBe(before);
});
