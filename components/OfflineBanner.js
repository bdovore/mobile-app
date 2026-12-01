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
import {Pressable, StyleSheet, Text, View} from 'react-native';

import * as AuthManager from '../api/AuthManager';
import SettingsManager from '../api/SettingsManager';
import {formatSyncDate, useConnectivity} from '../hooks/useConnectivity';
import {getMenuTheme} from '../styles/MenuTheme';
import {Icon} from './Icon';

// Banner shown on top of the main screens when the app is offline: either the
// offline mode chosen by the user (with a way to get back online), or a lost
// internet connection (informative only, it disappears once connected).
export function OfflineBanner({navigation}) {
  const {forceOffline, isConnected, lastSyncDate} = useConnectivity();

  if (!forceOffline && isConnected) {
    return null;
  }

  const theme = getMenuTheme();
  const syncDate = formatSyncDate(lastSyncDate);
  const title = forceOffline ? 'Mode hors ligne' : 'Pas de connexion internet';
  const subtitle = syncDate
    ? 'Collection synchronisée ' + syncDate
    : 'Collection enregistrée sur l’appareil';

  let action = null;
  if (forceOffline) {
    action = AuthManager.hasSession()
      ? {
          label: 'Revenir en ligne',
          onPress: () => SettingsManager.setForceOffline(false),
        }
      : {label: 'Se connecter', onPress: () => navigation.navigate('Login')};
  }

  return (
    <View
      style={[styles.banner, {backgroundColor: theme.warningBg}]}
      accessibilityRole="summary"
      accessibilityLabel={title + '. ' + subtitle}>
      <Icon name="cloud-off-outline" size={20} color={theme.warning} />
      <View style={styles.texts}>
        <Text style={[styles.title, {color: theme.warning}]} numberOfLines={1}>
          {title}
        </Text>
        <Text
          style={[styles.subtitle, {color: theme.warning}]}
          numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          hitSlop={8}
          style={({pressed}) => [
            styles.action,
            {borderColor: theme.warning},
            pressed && {opacity: 0.6},
          ]}>
          <Text style={[styles.actionText, {color: theme.warning}]}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginHorizontal: 8,
    marginTop: 6,
    borderRadius: 12,
  },
  texts: {
    flex: 1,
    marginHorizontal: 10,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
  },
  action: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
