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

import {Dimensions, StyleSheet} from 'react-native';

import SettingsManager from '../api/SettingsManager';

export const bdovored = '#990000';
export const bdovorlightred = '#e90101';
export const bdovorgray = '#aaaaaa'; // Same as iOS UIColor.lightGray
export const bdovordarkgray = '#1c1c1c';

export let windowWidth = Dimensions.get('window').width;
export let windowHeight = Dimensions.get('window').height;

export const FullAlbumImageWidth = 180;
export const FullAlbumImageHeight = 244;

export let AlbumImageWidth =
  Math.min(windowWidth, windowHeight) / (SettingsManager.isTablet() ? 8 : 4);
export let AlbumImageHeight =
  AlbumImageWidth * (FullAlbumImageHeight / FullAlbumImageWidth);
// Line between the rows of the lists (see Helpers.renderSeparator)
export const SeparatorHeight = StyleSheet.hairlineWidth * 2;
// Row of an album or a serie in the lists, with its separator
export let AlbumItemHeight = AlbumImageHeight + SeparatorHeight;

// Styles of the light or dark theme
const createStyles = isDarkMode => {
  const background = isDarkMode ? bdovordarkgray : 'white';
  const textColor = isDarkMode ? 'white' : 'black';
  const red = isDarkMode ? bdovorlightred : bdovored;
  const separatorColor = isDarkMode ? '#333' : '#eee';
  // Smaller texts on the narrow screens
  const baseFontSize = Dimensions.get('window').width > 340 ? 16 : 14;

  return StyleSheet.create({
    screenStyle: {
      backgroundColor: background,
      flex: 1,
    },

    // *************
    // Image styles
    albumImageStyle: {
      marginLeft: 5,
      marginRight: 5,
      resizeMode: 'contain',
      width: AlbumImageWidth,
      height: AlbumImageHeight, // respect the aspect ratio
    },
    fullAlbumImageStyle: {
      resizeMode: 'contain',
      width: windowWidth * 0.8,
      height: FullAlbumImageHeight,
    },
    sponsorIcon: {
      height: 33,
      aspectRatio: 4,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: 'lightgrey',
      marginRight: 10,
    },
    iconStyle: {
      color: textColor, // #222
    },

    // ************
    // Text styles

    defaultText: {
      color: textColor,
    },
    itemText: {
      color: bdovorgray,
    },
    center: {
      textAlign: 'center',
    },
    smallerText: {
      fontSize: 0.7 * baseFontSize,
    },
    evenSmallerText: {
      fontSize: 0.5 * baseFontSize,
    },
    errorTextStyle: {
      color: red,
      textAlign: 'center',
      fontSize: 14,
    },
    linkText: {
      color: red, //'dodgerblue',
      //textDecorationLine: 'underline',
    },

    //****************
    // Markers styles

    markerStyle: {
      alignItems: 'center',
      alignContent: 'center',
      minWidth: 48,
      paddingVertical: 8,
      zIndex: 2,
    },
    markerAlbumItemStyle: {
      paddingRight: 5,
      position: 'absolute',
      bottom: 0,
      right: -7,
      zIndex: 2,
    },
    markerIconStyle: {
      textAlign: 'center',
      paddingTop: 3,
      borderWidth: 0.5,
      borderColor: bdovorgray,
      borderRadius: 3,
      width: 32,
      height: 32,
    },
    markerChipStyle: {
      width: 32,
      height: 32,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth * 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    markerTextStyle: {
      fontSize: 9.5,
      marginTop: 3,
    },
    markIconEnabled: {
      color: 'green',
    },
    markWishIconEnabled: {
      color: red,
    },
    markIconDisabled: {
      color: textColor,
    },

    //**********************
    // Bottom sheets styles
    bottomSheetContainerStyle: {
      backgroundColor: 'rgba(0.5, 0.25, 0, 0.2)',
    },

    //***************
    // Toolbars (sélecteur + boutons en haut des listes, recherche en tête de liste)
    toolbarStyle: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      paddingVertical: 6,
      gap: 8,
    },
    listSearchHeaderStyle: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      gap: 8,
      backgroundColor: background,
    },

    //*********************
    // Rating stars styles
    ratingStarColor: {
      color: 'orange', //$textcolor',
      backgroundColor: background,
    },

    separatorStyle: {
      borderBottomColor: separatorColor,
      borderBottomWidth: SeparatorHeight,
    },
  });
};

const stylesByTheme = {};

// Styles of the current theme. The object is always the same: its content is
// replaced by rebuildSheet.
export const CommonStyles = {};

// To call when the theme changes
export function rebuildSheet() {
  const theme = global.isDarkMode ? 'dark' : 'light';
  // Computed once: a style is the same object as long as the theme is the same
  stylesByTheme[theme] =
    stylesByTheme[theme] ?? createStyles(!!global.isDarkMode);
  Object.assign(CommonStyles, stylesByTheme[theme]);
}

rebuildSheet();
