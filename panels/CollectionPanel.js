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
import { CommonActions } from '@react-navigation/native';

import { OptionSheet } from '../components/MenuSheet';
import CollectionManager from '../api/CollectionManager';


const CollectionIcons = {
  0: 'bookshelf',
  1: 'book-open-page-variant-outline',
  2: 'book-open-variant',
  3: 'lightning-bolt-outline',
};

function CollectionPanel({ route, navigation, isVisible, visibleSetter, collectionGenre, setCollectionGenre, noAllEntry = false }) {

  const onCollectionGenreChanged = (mode) => {
    setCollectionGenre(mode);
    visibleSetter(false);
    navigation.dispatch({
      ...CommonActions.setParams({
        collectionGenre: mode
      }),
      source: route.key,
    });
  }

  const options = Object.entries(CollectionManager.CollectionGenres)
    .slice(noAllEntry ? 1 : 0)
    .map(([mode, title]) => ({ key: mode, label: title[0], icon: CollectionIcons[mode] }));

  return (
    <OptionSheet
      isVisible={isVisible}
      visibleSetter={visibleSetter}
      title='Collection à afficher'
      options={options}
      selectedKey={collectionGenre}
      onSelect={onCollectionGenreChanged} />
  );
}

export default CollectionPanel;
