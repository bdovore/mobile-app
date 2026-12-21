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
import {useConnectivity} from '../hooks/useConnectivity';
import {CommonStyles} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';
import {Icon} from './Icon';

// Full screen message of the screens unavailable offline. In the offline
// mode chosen by the user, it proposes to get back online (or to log in);
// otherwise to retry once the connection is back.
export function OfflineMessage({title, navigation, onRetry, children}) {
  const {forceOffline} = useConnectivity();
  const theme = getMenuTheme();

  let action;
  if (!forceOffline) {
    action = {label: 'Réessayer', icon: 'refresh', onPress: onRetry};
  } else if (AuthManager.hasSession()) {
    action = {
      label: 'Revenir en ligne',
      icon: 'cloud-outline',
      onPress: () => SettingsManager.setForceOffline(false),
    };
  } else {
    action = {
      label: 'Se connecter',
      icon: 'account-outline',
      onPress: () => navigation.navigate('Login'),
    };
  }

  return (
    <View style={[styles.container, CommonStyles.screenStyle]}>
      <View style={[styles.icon, {backgroundColor: theme.activeBg}]}>
        <Icon
          name={forceOffline ? 'cloud-off-outline' : 'wifi-off'}
          size={36}
          color={theme.accent}
        />
      </View>
      <Text style={[styles.title, {color: theme.text}]}>{title}</Text>
      {forceOffline ? (
        <Text style={[styles.subtitle, {color: theme.muted}]}>
          Le mode hors ligne est activé.
        </Text>
      ) : null}
      {action.onPress ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          style={({pressed}) => [
            styles.button,
            {backgroundColor: theme.accent},
            pressed && {opacity: 0.6},
          ]}>
          <Icon name={action.icon} size={16} color="white" />
          <Text style={styles.buttonText}>{action.label}</Text>
        </Pressable>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  icon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {fontSize: 17, fontWeight: '700', textAlign: 'center'},
  subtitle: {fontSize: 14, textAlign: 'center', marginTop: -8},
  button: {
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    minHeight: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  buttonText: {fontSize: 14, fontWeight: '600', color: 'white', marginLeft: 6},
});
