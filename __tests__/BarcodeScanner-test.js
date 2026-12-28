/* Tests of the barcode scanner with CODE_128 labels (library or price
 * stickers). On Android, the ML Kit 1D decoder aborts natively when it detects
 * a 1D format that was not requested: the scanner must request CODE_128 too,
 * and must only search the EAN codes.
 *
 * The scanned codes come from real CODE_128 images (fixtures/code128-*.png),
 * decoded here the way the camera would.
 */
import {Buffer} from 'buffer';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import React from 'react';
import {Text} from 'react-native';
import renderer, {act} from 'react-test-renderer';
import {useCodeScanner} from 'react-native-vision-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BarcodeScanner, {
  CONFIRMATION_DELAY,
  REQUIRED_READS,
  SCANNER_MODE_KEY,
  confirmRead,
} from '../screens/BarcodeScanner';
import {Camera} from 'react-native-vision-camera';
import * as APIManager from '../api/APIManager';
import CollectionManager from '../api/CollectionManager';
import * as Helpers from '../api/Helpers';
import SettingsManager from '../api/SettingsManager';
import * as PendingScans from '../api/PendingScans';

jest.mock('react-native-vision-camera', () => ({
  Camera: Object.assign(() => null, {
    getCameraPermissionStatus: () => 'granted',
    requestCameraPermission: () => 'granted',
  }),
  useCameraDevice: () => ({hasTorch: false}),
  useCodeScanner: jest.fn(() => ({})),
}));
let mockIsFocused = true;
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockIsFocused,
}));
jest.mock('react-native-toast-message', () => () => null);
jest.mock('../styles/CommonStyles', () => ({
  CommonStyles: {},
  bdovored: 'red',
  bdovorlightred: 'red',
}));
jest.mock('../components/Icon', () => ({Icon: 'Icon'}));
jest.mock('../api/APIManager', () => ({fetchAlbum: jest.fn()}));
jest.mock('../api/CollectionManager', () => ({
  isAlbumInCollection: jest.fn(() => false),
  getAlbumInCollection: jest.fn(() => null),
  isAlbumInWishlist: jest.fn(() => false),
  addAlbumToCollection: jest.fn(),
  removeAlbumFromCollection: jest.fn(),
  addAlbumToWishlist: jest.fn(),
  removeAlbumFromWishlist: jest.fn(),
  getAlbumEditionsInCollection: jest.fn(() => []),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

// ── Minimal CODE_128 reader for the fixture images ──

// Bar and space widths of the CODE_128 symbols, by value (106 is the stop)
const PATTERNS = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 ' +
  '221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 ' +
  '212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 ' +
  '231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 ' +
  '112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 ' +
  '214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 233111'
).split(' ');
const [START_A, START_B, START_C, STOP] = [103, 104, 105, 106];
const [CODE_C, CODE_B, CODE_A] = [99, 100, 101];

// Darkness of each pixel of the middle row of an 8-bit RGBA PNG
function readMiddleRow(file) {
  const png = fs.readFileSync(file);
  let width, height;
  const data = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const type = png.toString('ascii', at + 4, at + 8);
    const chunk = png.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      // 8 bits per channel, RGBA, not interlaced
      expect([chunk[8], chunk[9], chunk[12]]).toEqual([8, 6, 0]);
    } else if (type === 'IDAT') {
      data.push(chunk);
    }
    at += length + 12;
  }
  const pixels = zlib.inflateSync(Buffer.concat(data));
  const stride = width * 4;
  // Undo the row filters up to the middle row
  let previous = Buffer.alloc(stride);
  let row;
  for (let y = 0; y <= height / 2; y++) {
    const filter = pixels[y * (stride + 1)];
    row = Buffer.from(
      pixels.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)),
    );
    for (let i = 0; i < stride; i++) {
      const left = i >= 4 ? row[i - 4] : 0;
      const up = previous[i];
      const upLeft = i >= 4 ? previous[i - 4] : 0;
      const p = left + up - upLeft;
      const [pa, pb, pc] = [p - left, p - up, p - upLeft].map(Math.abs);
      const predictor = [
        0,
        left,
        up,
        Math.floor((left + up) / 2),
        pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft,
      ][filter];
      row[i] = (row[i] + predictor) % 256;
    }
    previous = row;
  }
  const dark = [];
  for (let x = 0; x < width; x++) {
    const [r, g, b, a] = row.subarray(x * 4, x * 4 + 4);
    // Composited on a white background
    const light = 255 - (a * (255 - (r + g + b) / 3)) / 255;
    dark.push(light < 128);
  }
  return dark;
}

// Decodes a CODE_128 image as the camera reports it: {type, value}
function scanCode128(file) {
  const dark = readMiddleRow(file);
  // Widths of the successive bars and spaces, from the first bar
  const runs = [];
  for (let x = dark.indexOf(true); x < dark.length; x++) {
    if (runs.length % 2 === (dark[x] ? 1 : 0)) {
      runs[runs.length - 1]++;
    } else if (dark[x] || runs.length) {
      runs.push(1);
    }
  }
  const symbols = [];
  for (let i = 0; symbols[symbols.length - 1] !== STOP; i += 6) {
    const widths = runs.slice(i, i + 6);
    const module = widths.reduce((sum, width) => sum + width, 0) / 11;
    const pattern = widths.map(width => Math.round(width / module)).join('');
    const symbol = PATTERNS.indexOf(pattern);
    expect(symbol).toBeGreaterThanOrEqual(0);
    symbols.push(symbol);
  }
  const [start, ...rest] = symbols;
  const values = rest.slice(0, -2);
  const checksum = rest[rest.length - 2];
  expect(checksum).toBe(
    values.reduce((sum, value, i) => sum + value * (i + 1), start) % 103,
  );
  let set = {[START_A]: 'A', [START_B]: 'B', [START_C]: 'C'}[start];
  expect(set).toBeDefined();
  let text = '';
  for (const value of values) {
    if (value === CODE_A || value === CODE_B || value === CODE_C) {
      set = {[CODE_A]: 'A', [CODE_B]: 'B', [CODE_C]: 'C'}[value];
    } else if (set === 'C') {
      text += String(value).padStart(2, '0');
    } else {
      text += String.fromCharCode(
        set === 'A' && value >= 64 ? value - 64 : value + 32,
      );
    }
  }
  return {type: 'code-128', value: text};
}

const fixture = name => path.join(__dirname, 'fixtures', name);
const libraryLabel = scanCode128(fixture('code128-1234567890.png'));
const priceLabel = scanCode128(fixture('code128-39123439.png'));
const ean = {type: 'ean-13', value: '9782505000123'};

// ── Scanner ──

let tree;
const scanner = () =>
  useCodeScanner.mock.calls[useCodeScanner.mock.calls.length - 1][0];
const scan = async codes => act(async () => scanner().onCodeScanned(codes));
// A code is used once read several times (several frames of the camera)
const scanConfirmed = async codes => {
  for (let i = 0; i < REQUIRED_READS; i++) {
    await scan(codes);
  }
};

let navigation;
const renderScanner = async () => {
  navigation = {
    addListener: jest.fn(() => jest.fn()),
    goBack: jest.fn(),
    push: jest.fn(),
  };
  await act(async () => {
    tree = renderer.create(<BarcodeScanner navigation={navigation} />);
  });
};

// The button of a mode of the scanner, by its label
const modeButton = label =>
  tree.root.find(
    node =>
      node.props.accessibilityRole === 'radio' &&
      node.props.onPress &&
      node.findAll(t => t.props.children === label).length > 0,
  );

beforeEach(async () => {
  jest.clearAllMocks();
  mockIsFocused = true;
  await AsyncStorage.clear();
  PendingScans.getPendingScans().forEach(scan =>
    PendingScans.removePendingScan(scan.id),
  );
  await renderScanner();
});

afterEach(() => {
  act(() => tree.unmount());
});

it('reads the CODE_128 fixtures', () => {
  expect(libraryLabel).toEqual({type: 'code-128', value: '1234567890'});
  expect(priceLabel).toEqual({type: 'code-128', value: '39123439'});
});

it('requests CODE_128 along with the EAN codes', () => {
  expect(scanner().codeTypes).toEqual(
    expect.arrayContaining(['ean-13', 'ean-8', 'code-128']),
  );
});

it('ignores a CODE_128 label alone', async () => {
  await scan([libraryLabel]);
  await scan([priceLabel]);
  await scan([libraryLabel, priceLabel]);
  expect(APIManager.fetchAlbum).not.toHaveBeenCalled();
});

it('searches the EAN when a CODE_128 label is also in view', async () => {
  await scanConfirmed([libraryLabel, ean, priceLabel]);
  expect(APIManager.fetchAlbum).toHaveBeenCalledTimes(1);
  expect(APIManager.fetchAlbum.mock.calls[0][1]).toEqual({EAN: ean.value});
});

describe('failed search', () => {
  const failures = [
    ['the server does not answer', 'Le serveur ne répond pas.', true],
    ['the album is unknown', '', false],
  ];
  beforeEach(() => {
    jest.useFakeTimers();
    global.isConnected = true;
    jest.spyOn(Helpers, 'showToast').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    Helpers.showToast.mockRestore();
    APIManager.fetchAlbum.mockReset();
  });
  const search = async error => {
    APIManager.fetchAlbum.mockImplementation(callback =>
      callback({error, items: []}),
    );
    await scanConfirmed([ean]);
    await act(async () => jest.advanceTimersByTime(2000));
    return Helpers.showToast.mock.calls.map(call => call[1]);
  };

  it.each(failures)('tells it when %s', async (_, error, failed) => {
    expect(await search(error)).toEqual([
      failed ? 'Recherche impossible' : 'Aucun album trouvé avec ce code',
    ]);
  });

  it.each(failures)('tells it when adding if %s', async (_, error, failed) => {
    await act(async () => modeButton("J'ai").props.onPress());
    expect(await search(error)).toEqual([
      failed ? 'Recherche impossible' : 'Aucun album trouvé avec ce code',
    ]);
    // An unknown album can be proposed, not one that could not be searched
    const proposal = tree.root.findAll(
      node => node.props.accessibilityLabel === 'Proposer cet album',
    );
    expect(proposal.length > 0).toBe(!failed);
  });
});

describe('search', () => {
  const album = {ID_TOME: 1, TITRE_TOME: 'Album', NOM_SERIE: 'Série'};
  let answer;
  beforeEach(async () => {
    global.isConnected = true;
    jest.spyOn(Helpers, 'showToast').mockImplementation(() => {});
    APIManager.fetchAlbum.mockImplementation(callback => {
      answer = result => act(async () => callback(result));
    });
    await scanConfirmed([ean]);
  });
  afterEach(() => {
    Helpers.showToast.mockRestore();
    APIManager.fetchAlbum.mockReset();
  });

  it('opens the album instead of the scanner', async () => {
    await answer({error: '', items: [album]});
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(navigation.push).toHaveBeenCalledWith('Album', {item: album});
  });

  const answers = [
    ['found', {error: '', items: [album]}],
    ['failed', {error: 'Erreur', items: []}],
  ];
  it.each(answers)(
    'does not change the screen shown if the scanner was closed (%s)',
    async (_, result) => {
      await act(async () => tree.unmount());
      await answer(result);
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(navigation.push).not.toHaveBeenCalled();
      expect(Helpers.showToast).not.toHaveBeenCalled();
    },
  );

  it('does not open the album if another tab is shown', async () => {
    mockIsFocused = false;
    await act(async () =>
      tree.update(<BarcodeScanner navigation={navigation} />),
    );
    await answer({error: '', items: [album]});
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(navigation.push).not.toHaveBeenCalled();
  });
});

// ── Adding mode ──

describe('adding mode', () => {
  const albumOf = code => ({
    ID_TOME: Number(code.slice(-4)),
    ID_EDITION: 1,
    TITRE_TOME: 'Album ' + code,
    NOM_SERIE: 'Série',
  });
  const eanA = {type: 'ean-13', value: '9782505000123'};
  const eanB = {type: 'ean-13', value: '9782505000456'};
  let answers;

  const scanAndWait = async codes => {
    await scanConfirmed(codes);
    await act(async () => jest.advanceTimersByTime(2000));
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    global.isConnected = true;
    jest.spyOn(Helpers, 'showToast').mockImplementation(() => {});
    APIManager.fetchAlbum.mockImplementation((callback, params) =>
      callback({error: '', items: [albumOf(params.EAN)]}),
    );
    answers = [];
    CollectionManager.addAlbumToCollection.mockImplementation(
      (album, callback) => answers.push({album, callback}),
    );
    await act(async () => modeButton("J'ai").props.onPress());
  });

  afterEach(() => {
    jest.useRealTimers();
    Helpers.showToast.mockRestore();
  });

  const addedToasts = () =>
    Helpers.showToast.mock.calls.filter(
      call => call[1] === 'Nouvel album ajouté à la collection',
    );

  it('reports the album as added only once the server confirmed it', async () => {
    await scanAndWait([eanA]);
    expect(answers.length).toBe(1);
    expect(addedToasts().length).toBe(0);

    await act(async () => answers[0].callback({error: ''}));
    expect(addedToasts().length).toBe(1);
  });

  it('does not report an album that could not be added', async () => {
    await scanAndWait([eanA]);
    await act(async () => answers[0].callback({error: 'Erreur serveur'}));
    expect(addedToasts().length).toBe(0);

    // The code can be scanned again
    await scanAndWait([eanA]);
    expect(answers.length).toBe(2);
  });

  it('does not add twice an album scanned again before the server answer', async () => {
    await scanAndWait([eanA]);
    await scanAndWait([eanB]);
    await scanAndWait([eanA]);
    expect(answers.map(a => a.album.ID_TOME)).toEqual([123, 456]);

    await act(async () => answers.forEach(a => a.callback({error: ''})));
    expect(addedToasts().length).toBe(2);
  });

  describe('albums added during the session', () => {
    const texts = () =>
      tree.root.findAllByType(Text).map(t => t.props.children);
    const statusPill = () =>
      tree.root
        .findAll(node => node.props.onPress && 'disabled' in node.props)
        .find(node => node.findAll(t => t.props.numberOfLines === 1).length);
    const undoButton = name =>
      tree.root.find(
        node =>
          node.props.accessibilityLabel === "Annuler l'ajout de " + name &&
          node.props.onPress,
      );
    let removals;

    const addAlbums = async (...codes) => {
      for (const code of codes) {
        await scanAndWait([code]);
        await act(async () => answers.at(-1).callback({error: ''}));
      }
    };

    beforeEach(() => {
      jest.spyOn(Helpers, 'checkConnection').mockImplementation(() => true);
      removals = [];
      CollectionManager.removeAlbumFromCollection.mockImplementation(
        (album, callback) => removals.push({album, callback}),
      );
    });

    afterEach(() => Helpers.checkConnection.mockRestore());

    it('lists them, the last one first, from the status pill', async () => {
      expect(statusPill().props.disabled).toBe(true);
      await addAlbums(eanA, eanB);
      expect(texts()).toContain('2 albums ajoutés');
      expect(statusPill().props.disabled).toBe(false);
      expect(texts()).not.toContain('Album 9782505000123 / Série');

      await act(async () => statusPill().props.onPress());
      const names = texts().filter(text => /^Album \d+ \/ Série$/.test(text));
      expect(names).toEqual([
        'Album 9782505000456 / Série',
        'Album 9782505000123 / Série',
      ]);
    });

    it('undoes the add of an album', async () => {
      await addAlbums(eanA, eanB);
      await act(async () => statusPill().props.onPress());
      await act(async () =>
        undoButton('Album 9782505000123 / Série').props.onPress(),
      );
      expect(removals.map(r => r.album.ID_TOME)).toEqual([123]);
      // A spinner while the server removes it
      expect(() => undoButton('Album 9782505000123 / Série')).toThrow();

      await act(async () => removals[0].callback({error: ''}));
      expect(texts()).toContain('1 album ajouté');
      expect(texts()).not.toContain('Album 9782505000123 / Série');
      expect(CollectionManager.addAlbumToWishlist).not.toHaveBeenCalled();

      // It can be scanned again to add it again
      await addAlbums(eanA);
      expect(answers.length).toBe(3);
    });

    it('keeps the album in the list when it could not be removed', async () => {
      await addAlbums(eanA);
      await act(async () => statusPill().props.onPress());
      await act(async () =>
        undoButton('Album 9782505000123 / Série').props.onPress(),
      );
      await act(async () => removals[0].callback({error: 'Erreur serveur'}));
      expect(texts()).toContain('1 album ajouté');
      // It can be undone again
      expect(undoButton('Album 9782505000123 / Série')).toBeTruthy();
    });

    it('puts back in the wishlist an album that was wished', async () => {
      CollectionManager.isAlbumInWishlist.mockReturnValueOnce(true);
      await addAlbums(eanA);
      await act(async () => statusPill().props.onPress());
      await act(async () =>
        undoButton('Album 9782505000123 / Série').props.onPress(),
      );
      await act(async () => removals[0].callback({error: ''}));
      expect(CollectionManager.addAlbumToWishlist).toHaveBeenCalledWith(
        answers[0].album,
      );
      // No more album added: the list is closed
      expect(statusPill().props.disabled).toBe(true);
    });

    it('does not undo without connection', async () => {
      await addAlbums(eanA);
      await act(async () => statusPill().props.onPress());
      Helpers.checkConnection.mockImplementation(() => false);
      await act(async () =>
        undoButton('Album 9782505000123 / Série').props.onPress(),
      );
      expect(removals.length).toBe(0);
    });
  });

  describe('without connection', () => {
    const texts = () =>
      tree.root.findAllByType(Text).map(t => t.props.children);
    const statusPill = () =>
      tree.root
        .findAll(node => node.props.onPress && 'disabled' in node.props)
        .find(node => node.findAll(t => t.props.numberOfLines === 1).length);
    const undoButton = name =>
      tree.root.find(
        node =>
          node.props.accessibilityLabel === "Annuler l'ajout de " + name &&
          node.props.onPress,
      );
    const rowIcons = () =>
      tree.root
        .findAll(node => node.type === 'Icon')
        .map(node => node.props.accessibilityLabel)
        .filter(Boolean);
    const setConnected = connected => {
      global.isConnected = connected;
      act(() => SettingsManager.notifyConnectivity());
    };

    beforeEach(() => {
      global.db = {};
      jest
        .spyOn(Helpers, 'checkConnection')
        .mockImplementation(() => global.isConnected);
      setConnected(false);
    });

    afterEach(() => {
      Helpers.checkConnection.mockRestore();
      delete global.db;
      global.isConnected = true;
    });

    it('saves the code scanned, to add its album later', async () => {
      expect(texts()).toContain(
        'Hors connexion : les albums seront ajoutés au retour du réseau',
      );
      await scanAndWait([eanA]);
      expect(APIManager.fetchAlbum).not.toHaveBeenCalled();
      expect(PendingScans.getPendingScans()).toMatchObject([
        {ean: eanA.value, target: 'collection'},
      ]);
      expect(texts()).toContain('1 code en attente');
      expect(Helpers.showToast).toHaveBeenCalledWith(
        false,
        'Hors connexion : code enregistré',
        "L'album sera ajouté à votre collection au retour du réseau",
        3000,
      );

      // Listed, and can be forgotten without connection
      await act(async () => statusPill().props.onPress());
      expect(rowIcons()).toEqual(['En attente pour la collection']);
      act(() => undoButton('Code ' + eanA.value).props.onPress());
      expect(PendingScans.getPendingScans()).toEqual([]);
      expect(texts()).not.toContain('Code ' + eanA.value);
    });

    it('saves the code when the connection is lost while searching', async () => {
      setConnected(true);
      APIManager.fetchAlbum.mockImplementation(callback => {
        global.isConnected = false;
        callback({error: APIManager.NETWORK_ERROR, items: []});
      });
      await scanAndWait([eanB]);
      expect(answers).toEqual([]);
      expect(PendingScans.getPendingScans()).toMatchObject([
        {ean: eanB.value, target: 'collection'},
      ]);
    });

    it('replaces the code by its album once added', async () => {
      await scanAndWait([eanA]);
      await act(async () => statusPill().props.onPress());
      CollectionManager.addAlbumToCollection.mockImplementation(
        (album, callback) => callback({error: ''}),
      );
      setConnected(true);
      await act(async () => {
        await PendingScans.processPendingScans();
      });
      expect(PendingScans.getPendingScans()).toEqual([]);
      expect(texts()).toContain('1 album ajouté');
      expect(rowIcons()).toEqual(['En collection']);
      // It is undone like the other albums
      expect(undoButton('Album 9782505000123 / Série')).toBeTruthy();
    });

    it('lists the codes still waiting from a previous session', async () => {
      act(() => tree.unmount());
      PendingScans.addPendingScan(eanB.value, 'wishlist');
      await renderScanner();
      expect(texts()).toContain('1 code en attente');
      await act(async () => statusPill().props.onPress());
      expect(rowIcons()).toEqual(['En attente pour la wishlist']);
    });
  });

  describe('wishlist', () => {
    let wishes;
    const texts = () =>
      tree.root.findAllByType(Text).map(t => t.props.children);
    const toastTitles = () => Helpers.showToast.mock.calls.map(c => c[1]);

    beforeEach(async () => {
      jest.spyOn(Helpers, 'checkConnection').mockImplementation(() => true);
      wishes = [];
      CollectionManager.addAlbumToWishlist.mockImplementation(
        (album, callback) => wishes.push({album, callback}),
      );
      await act(async () => modeButton('Je veux').props.onPress());
    });

    afterEach(() => Helpers.checkConnection.mockRestore());

    it('adds the scanned edition to the wishlist', async () => {
      expect(texts()).toContain('Ajout à la wishlist');
      await scanAndWait([eanA]);
      expect(answers.length).toBe(0);
      expect(wishes.map(w => w.album.ID_TOME)).toEqual([123]);
      expect(wishes[0].album.ID_EDITION).toBe(1);

      await act(async () => wishes[0].callback({error: ''}));
      expect(toastTitles()).toContain('Nouvel album ajouté à la wishlist');
      expect(texts()).toContain('1 album en wishlist');
    });

    it('shows the details of the album already owned', async () => {
      CollectionManager.getAlbumInCollection.mockImplementation(album => ({
        ...album,
        FLG_LU: 'N',
        FLG_PRET: 'O',
        NOM_PRET: 'Paul',
        DATE_ACHAT: '2024-03-15',
        comment: 'Signé par l’auteur',
      }));
      try {
        await scanAndWait([eanA]);
      } finally {
        CollectionManager.getAlbumInCollection.mockImplementation(() => null);
      }
      expect(wishes.length).toBe(0);
      expect(texts()).toEqual(
        expect.arrayContaining([
          'Vous avez déjà cet album',
          'Album 9782505000123 / Série',
          'Non lu',
          'Prêté à Paul',
          'Acheté le 15/03/2024',
          'Signé par l’auteur',
        ]),
      );

      // Its sheet opens from the card, the scanner stays below
      const seeSheet = tree.root.find(
        node =>
          node.props.accessibilityRole === 'button' &&
          node.props.onPress &&
          node.findAll(t => t.props.children === 'Voir la fiche').length,
      );
      act(() => seeSheet.props.onPress());
      expect(navigation.push).toHaveBeenCalledWith('Album', {
        item: expect.objectContaining({ID_TOME: 123, NOM_PRET: 'Paul'}),
      });
      expect(navigation.goBack).not.toHaveBeenCalled();

      // The card is closed by the next album scanned
      await scanAndWait([eanB]);
      expect(texts()).not.toContain('Vous avez déjà cet album');
      expect(wishes.length).toBe(1);
    });

    it('closes the card of the album owned', async () => {
      CollectionManager.getAlbumInCollection.mockImplementationOnce(
        album => album,
      );
      await scanAndWait([eanA]);
      expect(texts()).toContain('Vous avez déjà cet album');
      act(() =>
        tree.root
          .find(n => n.props.accessibilityLabel === 'Fermer' && n.props.onPress)
          .props.onPress(),
      );
      expect(texts()).not.toContain('Vous avez déjà cet album');
    });

    it('does not add twice an album already wished', async () => {
      CollectionManager.isAlbumInWishlist.mockReturnValueOnce(true);
      await scanAndWait([eanA]);
      expect(wishes.length).toBe(0);
      expect(toastTitles()).toContain('Album déjà dans votre wishlist');
    });

    it('tells when another edition is owned', async () => {
      CollectionManager.getAlbumEditionsInCollection.mockReturnValueOnce([
        {ID_TOME: 123, ID_EDITION: 2},
      ]);
      await scanAndWait([eanA]);
      await act(async () => wishes[0].callback({error: ''}));
      expect(toastTitles()).toContain(
        'Ajouté à la wishlist (vous avez une autre édition)',
      );
    });

    it('lists the albums of both modes and undoes each one in its list', async () => {
      await scanAndWait([eanA]);
      await act(async () => wishes[0].callback({error: ''}));
      await act(async () => modeButton("J'ai").props.onPress());
      await scanAndWait([eanB]);
      await act(async () => answers[0].callback({error: ''}));
      expect(texts()).toContain('1 en collection · 1 en wishlist');

      const removedWishes = [];
      CollectionManager.removeAlbumFromWishlist.mockImplementation(
        (album, callback) => removedWishes.push({album, callback}),
      );
      const statusPill = tree.root
        .findAll(node => node.props.onPress && 'disabled' in node.props)
        .find(node => node.findAll(t => t.props.numberOfLines === 1).length);
      await act(async () => statusPill.props.onPress());
      const icons = tree.root
        .findAll(node => node.type === 'Icon')
        .map(node => node.props.accessibilityLabel)
        .filter(Boolean);
      expect(icons).toEqual(['En collection', 'En wishlist']);

      const undo = tree.root.find(
        node =>
          node.props.accessibilityLabel ===
            "Annuler l'ajout de Album 9782505000123 / Série" &&
          node.props.onPress,
      );
      await act(async () => undo.props.onPress());
      expect(removedWishes.map(r => r.album.ID_TOME)).toEqual([123]);
      expect(
        CollectionManager.removeAlbumFromCollection,
      ).not.toHaveBeenCalled();
      await act(async () => removedWishes[0].callback({error: ''}));
      expect(texts()).toContain('1 album ajouté');
    });

    it('is the mode used the next time', async () => {
      expect(await AsyncStorage.getItem(SCANNER_MODE_KEY)).toBe('wishlist');
      act(() => tree.unmount());
      await renderScanner();
      expect(modeButton('Je veux').props.accessibilityState).toEqual({
        checked: true,
      });
    });
  });
});

// ── Confirmation of the codes read ──

describe('confirmation of a code', () => {
  const other = {type: 'ean-13', value: '9782505000456'};

  it('uses a code only once read several times', async () => {
    for (let i = 1; i < REQUIRED_READS; i++) {
      await scan([ean]);
    }
    expect(APIManager.fetchAlbum).not.toHaveBeenCalled();
    await scan([ean]);
    expect(APIManager.fetchAlbum).toHaveBeenCalledTimes(1);
    expect(APIManager.fetchAlbum.mock.calls[0][1]).toEqual({EAN: ean.value});
  });

  it('ignores a misreading read twice in a row', async () => {
    // Sequence seen with a real photo: the right code, then twice the valid
    // code of another album, between other reads of the right code
    for (const code of [ean, other, other, ean, ean, ean]) {
      await scan([code]);
    }
    expect(APIManager.fetchAlbum).toHaveBeenCalledTimes(1);
    expect(APIManager.fetchAlbum.mock.calls[0][1]).toEqual({EAN: ean.value});
  });

  it('confirms a code despite some misreadings among its reads', () => {
    let reads = [];
    const read = (code, time) => {
      const result = confirmRead(reads, code, time);
      reads = result.reads;
      return result.confirmed;
    };
    expect(read(ean.value, 0)).toBe(false);
    expect(read(other.value, 100)).toBe(false);
    expect(read(ean.value, 200)).toBe(false);
    expect(read(ean.value, 300)).toBe(false);
    expect(read(other.value, 400)).toBe(false);
    expect(read(ean.value, 500)).toBe(true);
    expect(reads).toEqual([]);
  });

  it('ignores the misreadings of a real photo', () => {
    // Reads reported by the camera of the emulator aimed at test_isbn.jpg
    // (EAN 9782205048568, a slanted barcode): one in three is wrong, often
    // the valid EAN of another album
    const raw = fs
      .readFileSync(fixture('test_isbn-reads.txt'), 'utf8')
      .trim()
      .split('\n')
      .map(line => {
        const [clock, code] = line.split(' ');
        const [h, m, sec] = clock.split(':').map(Number);
        const [type, value] = code.split(':');
        return {time: ((h * 60 + m) * 60 + sec) * 1000, type, value};
      })
      .filter(read => ['ean-13', 'ean-8'].includes(read.type));
    // The scanner ignores the reads for 2 s after a code it uses
    const used = [];
    let reads = [];
    let lockedUntil = 0;
    for (const {time, value} of raw) {
      if (time < lockedUntil) {
        continue;
      }
      const result = confirmRead(reads, value, time);
      reads = result.reads;
      if (result.confirmed) {
        used.push(value);
        lockedUntil = time + 2000;
      }
    }
    expect(raw.filter(read => read.value !== '9782205048568').length).toBe(97);
    expect(used.length).toBeGreaterThan(0);
    expect(new Set(used)).toEqual(new Set(['9782205048568']));
  });

  it('needs all the reads within the delay', () => {
    const reads = [0, 100, 200].map(time => ({code: ean.value, time}));
    expect(
      confirmRead(reads, ean.value, CONFIRMATION_DELAY + 1).confirmed,
    ).toBe(false);
    expect(confirmRead(reads, ean.value, CONFIRMATION_DELAY).confirmed).toBe(
      true,
    );
  });
});

// ── Camera back on the screen ──

describe('camera', () => {
  const initializing = () =>
    tree.root
      .findAllByType(Text)
      .some(text => text.props.children === 'Initialisation de la caméra…');
  const rerender = async () =>
    act(async () =>
      tree.update(
        <BarcodeScanner
          navigation={{addListener: () => () => {}, goBack: jest.fn()}}
        />,
      ),
    );

  it('is shown again when the screen is focused again', async () => {
    const camera = () => tree.root.findByType(Camera);
    await act(async () => camera().props.onInitialized());
    expect(initializing()).toBe(false);

    // Another tab, then back: the camera only restarts (no new initialization)
    mockIsFocused = false;
    await rerender();
    expect(initializing()).toBe(true);
    mockIsFocused = true;
    await rerender();
    await act(async () => camera().props.onStarted?.());
    expect(initializing()).toBe(false);
  });
});
