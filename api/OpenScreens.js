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

// Opening of the album and author screens from data that is not complete
// (e.g. an author of a serie, an album of a review)

import * as APIManager from './APIManager';
import * as Helpers from './Helpers';
import CollectionManager from './CollectionManager';

// Opens the screen of an author, fetched from its id
export function openAuthor(navigation, auteur) {
  if (auteur?.id && global.isConnected) {
    APIManager.fetchAuteur(auteur.id, (result) => Helpers.openFetchedItem(navigation, 'Auteur', result, 'author'));
  }
}

// Opens the screen of an album: the edition owned if any, otherwise the
// album fetched from the server
export function openAlbumOfTome(navigation, item) {
  const colAlb = CollectionManager.getAlbumInCollection(item);
  if (colAlb) {
    navigation.push('Album', { item: colAlb });
  } else if (global.isConnected) {
    APIManager.fetchAlbum((result) => Helpers.openFetchedItem(navigation, 'Album', result),
      { id_tome: item.ID_TOME, id_serie: item.ID_SERIE });
  }
}
