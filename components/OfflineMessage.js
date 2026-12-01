import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import * as AuthManager from '../api/AuthManager';
import SettingsManager from '../api/SettingsManager';
import { useConnectivity } from '../hooks/useConnectivity';
import { CommonStyles } from '../styles/CommonStyles';
import { getMenuTheme } from '../styles/MenuTheme';
import { Icon } from './Icon';

// Full screen message of the screens unavailable offline. In the offline
// mode chosen by the user, it proposes to get back online (or to log in);
// otherwise to retry once the connection is back.
export function OfflineMessage({ title, navigation, onRetry }) {
  const { forceOffline } = useConnectivity();
  const theme = getMenuTheme();

  let action;
  if (!forceOffline) {
    action = { label: 'Réessayer', icon: 'refresh', onPress: onRetry };
  } else if (AuthManager.hasSession()) {
    action = { label: 'Revenir en ligne', icon: 'cloud-outline', onPress: () => SettingsManager.setForceOffline(false) };
  } else {
    action = { label: 'Se connecter', icon: 'account-outline', onPress: () => navigation.navigate('Login') };
  }

  return (
    <View style={[styles.container, CommonStyles.screenStyle]}>
      <View style={[styles.icon, { backgroundColor: theme.activeBg }]}>
        <Icon name={forceOffline ? 'cloud-off-outline' : 'wifi-off'} size={36} color={theme.accent} />
      </View>
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      {forceOffline ?
        <Text style={[styles.subtitle, { color: theme.muted }]}>Le mode hors ligne est activé.</Text> : null}
      {action.onPress ?
        <Pressable
          onPress={action.onPress}
          accessibilityRole='button'
          style={({ pressed }) => [styles.button, { backgroundColor: theme.accent }, pressed && { opacity: 0.6 }]}>
          <Icon name={action.icon} size={16} color='white' />
          <Text style={styles.buttonText}>{action.label}</Text>
        </Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  icon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  subtitle: { fontSize: 14, textAlign: 'center', marginTop: -8 },
  button: {
    flexDirection: 'row', alignSelf: 'center', alignItems: 'center', minHeight: 36,
    borderRadius: 18, paddingHorizontal: 14,
  },
  buttonText: { fontSize: 14, fontWeight: '600', color: 'white', marginLeft: 6 },
});
