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

import {Alert, Platform, Share} from 'react-native';

import * as APIManager from './APIManager';
import * as Helpers from './Helpers';

export const ShareIconName =
  Platform.OS === 'ios'
    ? 'Ionicons/share-outline'
    : 'Ionicons/share-social-outline';

export const shareUrl = url => {
  Share.share({
    message: url,
    url: url,
  });
};

// Share the public page of the collection or of the wishlist: it can only be
// seen by others once the collection is open (Compte > Mon profil)
export const sharePublicPage = (path, title, closedMessage) => {
  const share = () =>
    shareUrl(
      APIManager.bdovoreBaseURL + path + '?user=' + Helpers.getLoggedUserid(),
    );

  if (global.openCollection) {
    share();
  } else {
    Alert.alert(
      title,
      closedMessage,
      [
        {
          text: 'Oui',
          onPress: share,
        },
        {
          text: 'Annuler',
          onPress: () => {},
          style: 'cancel',
        },
      ],
      {cancelable: true},
    );
  }
};

export const onShareCollectionPress = () =>
  sharePublicPage(
    '/guest',
    'Partager ma collection',
    "Le lien partagé ne fonctionnera qu'après avoir autorisé la consultation de " +
      "votre collection par d'autres utilisateurs dans Compte > Mon profil.",
  );

export const onShareWishlistPress = () =>
  sharePublicPage(
    '/guest/wishlist',
    'Partager ma wishlist',
    'Le lien partagé ne fonctionnera que si vous avez autorisé la consultation de ' +
      "votre collection par d'autres utilisateurs dans Compte > Mon profil.",
  );

// Number of the tome of an album, to sort the albums of a serie
const tomeNumber = album => {
  const num = parseInt(album.NUM_TOME, 10);
  return Number.isNaN(num) ? Number.MAX_SAFE_INTEGER : num;
};

const compareText = (a, b) =>
  (a ?? '').localeCompare(b ?? '', 'fr', {sensitivity: 'base'});

// One line of an album of the shared wishlist: title, publisher and ISBN
const wishlistLine = (album, withTome) => {
  const isbn = album.EAN_EDITION || album.ISBN_EDITION;
  return (
    '• ' +
    (withTome ? Helpers.getAlbumName(album) : album.TITRE_TOME) +
    (album.NOM_EDITEUR ? ' (' + album.NOM_EDITEUR + ')' : '') +
    (isbn ? ' - ISBN ' + isbn : '')
  );
};

// Text of the wishlist to send to someone (gift ideas): the albums grouped
// by serie, in alphabetical order, with their ISBN to find them in a shop.
// 'genre' is the name of the collection shown ('BD', 'Mangas'…), if any.
export function formatWishlistText(albums, genre = null) {
  const series = new Map();
  albums.forEach(album => {
    const name = album.NOM_SERIE || album.TITRE_TOME || '';
    if (!series.has(name)) {
      series.set(name, []);
    }
    series.get(name).push(album);
  });
  const lines = [
    'Ma wishlist BDovore' +
      (genre ? ' (' + genre + ')' : '') +
      ' : ' +
      Helpers.pluralWord(albums.length, 'album'),
  ];
  [...series.keys()].sort(compareText).forEach(name => {
    const serieAlbums = series
      .get(name)
      .sort(
        (a, b) =>
          tomeNumber(a) - tomeNumber(b) ||
          compareText(a.TITRE_TOME, b.TITRE_TOME),
      );
    const [first] = serieAlbums;
    lines.push('');
    if (
      serieAlbums.length === 1 &&
      !(parseInt(first.NUM_TOME, 10) > 0) &&
      compareText(first.TITRE_TOME, name) === 0
    ) {
      // One shot: its title is enough
      lines.push(wishlistLine(first, false));
      return;
    }
    lines.push(name);
    serieAlbums.forEach(album => lines.push(wishlistLine(album, true)));
  });
  return lines.join('\n');
}

// Send the list of the albums of the wishlist (see formatWishlistText)
export function shareWishlistText(albums, genre = null) {
  return Share.share({message: formatWishlistText(albums, genre)}).catch(
    () => {},
  );
}
