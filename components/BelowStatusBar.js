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

/* Zone de la barre d'état (heure, batterie…), que l'application ne recouvre
 * jamais. Depuis React Native 0.89, l'application s'étend dessous sur Android
 * 15 et suivants : une bande opaque y tient lieu de la barre du système, comme
 * sur les versions précédentes d'Android, où celle-ci est toujours présente.
 * Sur iOS, les en-têtes des écrans gèrent eux-mêmes cette zone.
 */

import React from 'react';
import {Platform, StatusBar, StyleSheet, View} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

function StatusBarBand() {
  const {top} = useSafeAreaInsets();
  return <View testID="status-bar-band" style={[styles.band, {height: top}]} />;
}

export function BelowStatusBar({isDark, children}) {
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
      {/* The band is dark with both themes */}
      <StatusBar barStyle="light-content" />
      <StatusBarBand />
      {/* Measures its own insets: none is left at the top for the screens */}
      <SafeAreaProvider style={styles.content}>{children}</SafeAreaProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  // Color of the system bar before Android 15
  band: {
    backgroundColor: '#303030',
  },
  content: {
    flex: 1,
  },
});
