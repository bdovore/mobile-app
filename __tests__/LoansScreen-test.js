/* Copyright 2021-2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
 *
 * Redistribution and use in source and binary forms, with or without modification,
 * are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software without
 *    specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
 * ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Linking, SectionList, Share, Text} from 'react-native';
import {makeFocusEvents} from '../test-utils/FakeNavigation';

jest.mock('../api/CollectionManager', () => ({
  getLentAlbums: jest.fn(() => []),
  setAlbumLendFlag: jest.fn(),
  lendAlbum: jest.fn(),
}));
jest.mock('../api/Helpers', () => ({
  toDict: item => ({...item}),
  isValid: () => true,
  getAlbumUID: item => item.ID_TOME * 1000000 + item.ID_EDITION,
  getAlbumName: item => item.TITRE_TOME,
  checkConnectionToEdit: jest.fn(() => true),
  showToast: jest.fn(),
}));
jest.mock('../components/CoverImage', () => ({CoverImage: 'CoverImage'}));

const CollectionManager = require('../api/CollectionManager');
const Helpers = require('../api/Helpers');
const {getBrowsedAlbums, setLastAlbum} = require('../components/AlbumInfo');
const {ReturnDelay} = require('../hooks/useReturnToAlbum');
const LoansScreen = require('../screens/LoansScreen').default;

const album = (id, serie, tome, borrower, email = '') => ({
  ID_TOME: id,
  ID_EDITION: id,
  NOM_SERIE: serie,
  NUM_TOME: tome,
  TITRE_TOME: `${serie}, Tome ${tome}`,
  FLG_PRET: 'O',
  NOM_PRET: borrower,
  EMAIL_PRET: email,
});

let screen;
let navigation;
let events;
const focus = () => events.focus();

const render = albums => {
  CollectionManager.getLentAlbums.mockReturnValue(albums);
  events = makeFocusEvents();
  navigation = {
    push: jest.fn(),
    addListener: events.addListener,
  };
  act(() => {
    screen = renderer.create(<LoansScreen navigation={navigation} />);
  });
};
const texts = () =>
  screen.root
    .findAllByType(Text)
    .map(node => [].concat(node.props.children).join(''));
const button = label =>
  screen.root.find(
    node => node.props.accessibilityLabel === label && node.props.onPress,
  );

beforeEach(() => {
  jest.clearAllMocks();
  global.isConnected = true;
  Helpers.checkConnectionToEdit.mockReturnValue(true);
});

afterEach(() => act(() => screen?.unmount()));

const loans = () => [
  album(1, 'Astérix', 4, 'Alice', 'alice@example.org'),
  album(2, 'Blake et Mortimer', 29, 'Bruno'),
  album(3, 'Astérix', 2, 'Alice'),
  album(4, 'Kariba', 1, ''),
];

it('says when no album is lent', () => {
  render([]);
  expect(texts()).toContain('Aucun album prêté');
});

it('shows the albums lent by borrower', () => {
  render(loans());
  const shown = texts();
  expect(shown).toContain('4 albums prêtés à 2 personnes');
  expect(shown).toEqual(
    expect.arrayContaining(['Alice', 'Bruno', 'Emprunteur non précisé']),
  );
  // Alice first (2 albums), her albums by tome
  const order = ['Alice', 'Astérix, Tome 2', 'Astérix, Tome 4', 'Bruno'].map(
    text => shown.indexOf(text),
  );
  expect(order).toEqual([...order].sort((a, b) => a - b));
  // No reminder without borrower
  const reminders = new Set(
    screen.root
      .findAll(
        node =>
          typeof node.props.accessibilityLabel === 'string' &&
          node.props.accessibilityLabel.startsWith('Envoyer un rappel') &&
          node.props.onPress,
      )
      .map(node => node.props.accessibilityLabel),
  );
  expect([...reminders]).toEqual([
    'Envoyer un rappel à Alice',
    'Envoyer un rappel à Bruno',
  ]);
});

it('opens an album', () => {
  render(loans());
  const row = screen.root.find(
    node =>
      node.props.onPress &&
      node.props.android_ripple &&
      node
        .findAllByType(Text)
        .some(text => text.props.children === 'Kariba, Tome 1'),
  );
  act(() => row.props.onPress());
  expect(navigation.push).toHaveBeenCalledWith('Album', {
    item: expect.objectContaining({ID_TOME: 4}),
    dontShowSerieScreen: false,
    listId: expect.any(Number),
    listIndex: expect.any(Number),
  });
  // The other albums lent are reached from the sheet, in the order shown
  const [, {listId, listIndex}] = navigation.push.mock.calls[0];
  const albums = getBrowsedAlbums(listId);
  expect(albums).toHaveLength(loans().length);
  expect(albums[listIndex].ID_TOME).toBe(4);
});

it('shows the last album reached from the album sheets', async () => {
  render(loans());
  const [row] = screen.root.findAll(
    node => node.props.onPress && node.props.android_ripple,
  );
  const scroll = jest
    .spyOn(SectionList.prototype, 'scrollToLocation')
    .mockImplementation(() => {});
  act(() => row.props.onPress());
  const [, {listId}] = navigation.push.mock.calls[0];
  const albums = getBrowsedAlbums(listId);
  const sections = screen.root.findByType(SectionList).props.sections;
  setLastAlbum(listId, albums.at(-1));
  await act(async () => {
    focus();
    await new Promise(resolve => setTimeout(resolve, ReturnDelay + 20));
  });
  expect(scroll).toHaveBeenCalledWith({
    sectionIndex: sections.length - 1,
    itemIndex: sections.at(-1).data.length - 1,
    viewPosition: 0.5,
    animated: false,
  });
  scroll.mockRestore();
});

it('marks an album as returned, and cancels it', () => {
  render(loans());
  act(() => button('Blake et Mortimer, Tome 29 rendu').props.onPress());
  expect(CollectionManager.setAlbumLendFlag).toHaveBeenCalledWith(
    expect.objectContaining({ID_TOME: 2}),
    false,
    expect.any(Function),
  );
  // Still shown, to cancel it; no more counted
  expect(texts()).toContain('3 albums prêtés à 1 personne');
  act(() =>
    button('Annuler le retour de Blake et Mortimer, Tome 29').props.onPress(),
  );
  expect(CollectionManager.lendAlbum).toHaveBeenCalledWith(
    expect.objectContaining({ID_TOME: 2}),
    'Bruno',
    '',
    expect.any(Function),
  );
  expect(texts()).toContain('4 albums prêtés à 2 personnes');
});

it('lends the album again when the return fails', () => {
  render(loans());
  CollectionManager.setAlbumLendFlag.mockImplementation((a, flag, callback) =>
    callback({error: 'Erreur'}),
  );
  act(() => button('Kariba, Tome 1 rendu').props.onPress());
  expect(texts()).toContain('4 albums prêtés à 2 personnes');
  expect(button('Kariba, Tome 1 rendu')).toBeDefined();
});

it('does not change a loan offline', () => {
  render(loans());
  global.isConnected = false;
  Helpers.checkConnectionToEdit.mockReturnValue(false);
  act(() => button('Kariba, Tome 1 rendu').props.onPress());
  expect(CollectionManager.setAlbumLendFlag).not.toHaveBeenCalled();
  // The helper tells it (see Helpers-test)
  expect(Helpers.checkConnectionToEdit).toHaveBeenCalledWith(
    'Le prêt ne peut pas être modifié hors connexion.',
  );
});

it('sends a reminder by email, or shares it', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const share = jest.spyOn(Share, 'share').mockResolvedValue({});
  render(loans());
  await act(() => button('Envoyer un rappel à Alice').props.onPress());
  expect(openURL).toHaveBeenCalledWith(
    expect.stringMatching(/^mailto:alice%40example\.org\?subject=/),
  );
  expect(share).not.toHaveBeenCalled();

  // Without email
  await act(() => button('Envoyer un rappel à Bruno').props.onPress());
  expect(share).toHaveBeenCalledWith({
    title: 'Ma BD prêtée',
    message: expect.stringContaining('- Blake et Mortimer, tome 29'),
  });

  // No email app
  openURL.mockRejectedValueOnce(new Error('No app'));
  await act(() => button('Envoyer un rappel à Alice').props.onPress());
  expect(share).toHaveBeenLastCalledWith({
    title: 'Mes BD prêtées',
    message: expect.stringContaining('Bonjour Alice,'),
  });
  openURL.mockRestore();
  share.mockRestore();
});

it('loads the loans again when shown again', () => {
  render(loans());
  act(() => button('Kariba, Tome 1 rendu').props.onPress());
  CollectionManager.getLentAlbums.mockReturnValue(loans().slice(0, 3));
  act(() => focus());
  expect(texts()).toContain('3 albums prêtés à 2 personnes');
  expect(texts()).not.toContain('Emprunteur non précisé');
});
