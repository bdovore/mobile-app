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

import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Text, View} from 'react-native';

import {Image} from 'react-native-elements';
import SettingsManager from '../api/SettingsManager';

import {
  CommonStyles,
  AlbumImageHeight,
  AlbumImageWidth,
  FullAlbumImageHeight,
  FullAlbumImageWidth,
} from '../styles/CommonStyles';
import {Icon} from '../components/Icon';
import * as APIManager from '../api/APIManager';
import {getMenuTheme} from '../styles/MenuTheme';

// Delays before downloading again a cover which could not be downloaded (e.g.
// the server could not be reached): it is not shown again by itself
export const COVER_RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000];

export function CoverImage({item, category, style, noResize, largeMode}) {
  const [width, setWidth] = useState(AlbumImageWidth);
  const [height, setHeight] = useState(AlbumImageHeight);
  // The image could not be loaded from the cache (no download allowed)
  const [notCached, setNotCached] = useState(false);
  // Downloads of the image done again after an error (the image is mounted
  // again to download it again)
  const [attempt, setAttempt] = useState(0);
  const retryTimer = useRef(null);

  // Computed while rendering (an effect would render every cover twice)
  const source = useMemo(
    () => APIManager.getCoverURL(item, category),
    [item, category],
  );

  useEffect(() => {
    setNotCached(false);
    setAttempt(0);
    return () => clearTimeout(retryTimer.current);
  }, [source]);

  // The size of the current image (not the previous one) is used
  useEffect(() => {
    if (largeMode && source) {
      Image.getSize(
        source,
        (srcWidth, srcHeight) => {
          if (srcWidth > srcHeight) {
            setWidth(FullAlbumImageHeight * 2);
            setHeight(FullAlbumImageHeight);
          } else {
            setWidth(FullAlbumImageWidth);
            setHeight(FullAlbumImageHeight);
          }
        },
        error => {
          console.debug(error);
        },
      );
    }
  }, [source, largeMode]);

  // When images cannot be downloaded, the cached ones are still shown (the
  // placeholder is only shown for the images which are not in the cache).
  const nodownload = !SettingsManager.canDownloadImages();

  const onError = () => {
    if (nodownload) {
      setNotCached(true);
    } else if (attempt < COVER_RETRY_DELAYS.length) {
      clearTimeout(retryTimer.current);
      retryTimer.current = setTimeout(
        () => setAttempt(count => count + 1),
        COVER_RETRY_DELAYS[attempt],
      );
    }
  };

  // Shown while the image is loading (light grey by default, which stands out
  // in the dark theme)
  const placeholderStyle = {backgroundColor: getMenuTheme().chip};

  // Not shown in the white text of the dark theme on a light grey: the colors
  // of the current theme
  const theme = getMenuTheme();
  return nodownload && notCached ? (
    <View style={[{width, height, backgroundColor: theme.chip}, style]}>
      <Text
        style={[
          CommonStyles.defaultText,
          CommonStyles.evenSmallerText,
          {
            textAlign: 'center',
            height: '100%',
            textAlignVertical: 'center',
            color: theme.muted,
          },
        ]}>
        <Icon
          name="MaterialIcons/image-not-supported"
          size={20}
          color={theme.muted}
        />
        {'\n'}
        Image{'\n'}non disponible{'\n'}hors{' '}
        {!global.isConnected ? 'connexion' : 'WiFi'}
      </Text>
    </View>
  ) : (
    <Image
      key={attempt}
      source={{
        uri: source,
        cache: nodownload ? 'only-if-cached' : 'default',
      }}
      onError={onError}
      placeholderStyle={placeholderStyle}
      style={[
        CommonStyles.albumImageStyle,
        noResize ? {resizeMode: 'cover'} : {height, width},
        style,
      ]}
      //PlaceholderContent={nodownload ? null : <ActivityIndicator size='small' color={bdovored} />}
    />
  );
}
