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

import React, {useMemo} from 'react';
import {FlatList, Image, Linking, TouchableOpacity} from 'react-native';

import {CommonStyles} from '../styles/CommonStyles';

const defaultSponsors = [
  {
    label: 'BDfugue',
    title: 'Achetez sur BDfugue !',
    logo: 'https://www.bdovore.com/images/bdfugue.png',
    patterns: {
      ean: 'https://www.bdfugue.com/a/?ref=295&ean={ean}',
      title: 'https://www.bdfugue.com/catalogsearch/result/?ref=295&q={title}',
    },
  },
  {
    label: 'Amazon',
    title: 'Achetez sur Amazon !',
    logo: 'https://www.bdovore.com/images/amazon%20blanc.jpg',
    patterns: {
      isbn: 'https://www.amazon.fr/exec/obidos/ASIN/{isbn}/bdovorecom-21/',
      title:
        'https://www.amazon.fr/exec/obidos/external-search?tag=bdovorecom-21&keyword={title}&mode=books-fr',
    },
  },
];

// Parse the sponsors list fetched from the server (JSON string), or use the
// default list if missing or invalid
function parseSponsorsList(json) {
  if (json) {
    try {
      const parsedList = JSON.parse(json);
      if (Array.isArray(parsedList) && parsedList.length > 0) {
        return parsedList;
      }
    } catch (error) {
      console.debug('Unable to parse sponsors list', error);
    }
  }
  return defaultSponsors;
}

export function AchatSponsorIcon({album, style}) {
  // Note: hooks must be called unconditionally, before any early return
  const sponsorsListJson = global.sponsorsList;
  const sponsorsList = useMemo(
    () => parseSponsorsList(sponsorsListJson),
    [sponsorsListJson],
  );

  // The sponsors are shuffled once per album (not on each render)
  const sponsorsWithLinks = useMemo(() => {
    const shuffled = [...sponsorsList].sort(() => 0.5 - Math.random());
    return shuffled
      .map(sponsor => {
        const patterns = sponsor && sponsor.patterns;
        if (!patterns) {
          return null;
        }
        let url = null;
        if (patterns.ean && album.EAN_EDITION) {
          url = patterns.ean.replace('{ean}', album.EAN_EDITION);
        } else if (patterns.isbn && album.ISBN_EDITION) {
          url = patterns.isbn.replace('{isbn}', album.ISBN_EDITION);
        } else if (patterns.title && album.TITRE_TOME) {
          url = patterns.title.replace(
            '{title}',
            encodeURIComponent(album.TITRE_TOME),
          );
        }
        return url ? {...sponsor, url} : null;
      })
      .filter(Boolean);
  }, [album, sponsorsList]);

  // Sponsored links are disabled on iOS according AppStore rules.
  if (global.hideSponsoredLinks || !global.isConnected) {
    return null;
  }

  if (sponsorsWithLinks.length === 0) {
    return null;
  }

  const renderItem = ({item}) => (
    <TouchableOpacity
      onPress={() => Linking.openURL(item.url)}
      title={item.title}
      accessibilityRole="link"
      accessibilityLabel={item.title}
      style={{marginRight: 16}}>
      <Image source={{uri: item.logo}} style={CommonStyles.sponsorIcon} />
    </TouchableOpacity>
  );

  return (
    <FlatList
      style={[{marginTop: 10}, style]}
      data={sponsorsWithLinks}
      horizontal
      keyExtractor={item => item.label}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{alignItems: 'center'}}
      renderItem={renderItem}
    />
  );
}
