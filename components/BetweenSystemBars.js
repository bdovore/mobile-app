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

/* Place de l'application entre les barres du système : la barre d'état (heure,
 * batterie…) en haut, et la navigation d'Android en bas. L'application ne les
 * recouvre jamais. Depuis React Native 0.89, elle s'étend dessous sur Android 15
 * et suivants : des bandes opaques leur sont réservées, comme le fait le système
 * sur les versions précédentes d'Android.
 * Sur iOS, les écrans gèrent eux-mêmes ces zones.
 */

import React, {createContext, useContext} from 'react';
import {Platform, StatusBar, StyleSheet, View} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

const NavigationBarHeight = createContext(0);

// A sheet has its own window, which does extend below the navigation bar of
// Android: height to leave free at its bottom (0 when there is none, and on iOS)
export const useNavigationBarHeight = () => useContext(NavigationBarHeight);

function AndroidLayout({navigationBarColor, children}) {
  const {top, bottom} = useSafeAreaInsets();
  return (
    <NavigationBarHeight.Provider value={bottom}>
      <View
        testID="status-bar-band"
        style={[styles.statusBar, {height: top}]}
      />
      {/* Measures its own insets: none is left at the top nor at the bottom for
          the screens */}
      <SafeAreaProvider style={styles.content}>{children}</SafeAreaProvider>
      <View
        testID="navigation-bar-band"
        style={{height: bottom, backgroundColor: navigationBarColor}}
      />
    </NavigationBarHeight.Provider>
  );
}

export function BetweenSystemBars({
  isDark,
  // The one of the tab bar, just above it on most screens
  navigationBarColor,
  children,
}) {
  if (Platform.OS !== 'android') {
    return (
      <>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        {children}
      </>
    );
  }
  return (
    <SafeAreaProvider>
      {/* The status bar band is dark with both themes */}
      <StatusBar barStyle="light-content" />
      <AndroidLayout navigationBarColor={navigationBarColor}>
        {children}
      </AndroidLayout>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  // Color of the system bar before Android 15
  statusBar: {
    backgroundColor: '#303030',
  },
  content: {
    flex: 1,
  },
});
