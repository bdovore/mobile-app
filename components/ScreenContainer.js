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
import {View, useColorScheme} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {CommonStyles} from '../styles/CommonStyles';
import {ErrorBoundary} from './ErrorBoundary';

// Container of every navigation screen:
// - Since Android 15, apps are displayed edge-to-edge: in landscape the system
//   navigation bar (or a display cutout) overlays a side of the screen. The headers
//   and the tab bar already handle these insets, the container does the same for
//   the content of the screens.
// - The styles are computed once by EStyleSheet: when the system theme changes,
//   they are rebuilt (see App) and the screens must be re-mounted to use them
//   (headers and tab bar follow the navigation theme by themselves). Re-mounting
//   the screens only keeps the navigation state (current tab, opened screens).
export function withScreenContainer(Screen) {
  function ScreenContainer(props) {
    const insets = useSafeAreaInsets();
    const colorScheme = useColorScheme() ?? 'light';
    return (
      <View
        style={{
          flex: 1,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          backgroundColor: CommonStyles.screenStyle?.backgroundColor,
        }}>
        {/* An error in a screen keeps the header and the tabs usable */}
        <ErrorBoundary key={colorScheme}>
          <Screen {...props} />
        </ErrorBoundary>
      </View>
    );
  }
  ScreenContainer.displayName = `ScreenContainer(${
    Screen.displayName || Screen.name || 'Screen'
  })`;
  return ScreenContainer;
}
