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
import {Image, Linking, Platform, StyleSheet, Text, View} from 'react-native';
import Toast from 'react-native-toast-message';

import {Icon} from '../components/Icon';
import {MenuCard, MenuRow, MenuSheet} from '../components/MenuSheet';
import {getMenuTheme} from '../styles/MenuTheme';
import * as Helpers from '../api/Helpers';
import * as ReviewManager from '../api/ReviewManager';

const pkg = require('../app.json');

function AboutPanel({isVisible, visibleSetter}) {
  const theme = getMenuTheme();

  const onToggleSponsoredLinks = () => {
    global.hideSponsoredLinks = !global.hideSponsoredLinks;
    Helpers.setAndSaveGlobal('hideSponsoredLinks', global.hideSponsoredLinks);
    Helpers.showToast(
      false,
      'Sponsored linked are now ' +
        (global.hideSponsoredLinks ? 'disabled' : 'enabled') +
        '!',
      '',
      1000,
      'top',
    );
  };

  const openIcon = <Icon name="open-in-new" size={18} color={theme.muted} />;

  return (
    <MenuSheet
      isVisible={isVisible}
      visibleSetter={visibleSetter}
      title="À propos">
      <View style={styles.logoContainer}>
        <Image
          source={require('../assets/logo_v2.png')}
          resizeMode="cover"
          style={styles.logo}
        />
      </View>

      <MenuCard style={styles.infoCard}>
        <Text style={[styles.appName, {color: theme.text}]}>
          {pkg.displayName}
        </Text>
        <Text style={[styles.version, {color: theme.muted}]}>
          Version {pkg.version} · {Platform.OS === 'ios' ? 'iOS' : 'Android'} ·
          Décembre 2026
        </Text>
        <Text
          style={[styles.authors, {color: theme.muted}]}
          onPress={onToggleSponsoredLinks}>
          Code par Joachim Pouderoux & Thomas Cohu
        </Text>
      </MenuCard>

      <MenuCard style={styles.linksCard}>
        <MenuRow
          icon="forum-outline"
          title="Forum BDovore"
          subtitle="forum.bdovore.com"
          onPress={() => Linking.openURL('https://forum.bdovore.com')}
          right={openIcon}
        />
        <MenuRow
          icon="discord"
          title="Discord"
          subtitle="Rejoindre la communauté"
          onPress={() => Linking.openURL('https://discord.gg/NJVptrR9y9')}
          right={openIcon}
        />
        <MenuRow
          icon="star-outline"
          title="Noter l'application"
          subtitle={
            Platform.OS === 'ios'
              ? "Laisser un avis sur l'App Store"
              : 'Laisser un avis sur le Play Store'
          }
          onPress={ReviewManager.openStorePage}
          right={openIcon}
          isLast
        />
      </MenuCard>

      <Toast />
    </MenuSheet>
  );
}

const styles = StyleSheet.create({
  logoContainer: {
    alignItems: 'center',
    marginTop: 12,
  },
  logo: {
    height: 160,
    width: 320,
    maxWidth: '100%',
    borderRadius: 16,
  },
  infoCard: {
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 12,
    marginTop: 16,
  },
  appName: {
    fontSize: 18,
    fontWeight: '700',
  },
  version: {
    fontSize: 13,
    marginTop: 4,
  },
  authors: {
    fontSize: 13,
    marginTop: 10,
  },
  linksCard: {
    marginTop: 12,
  },
});

export default AboutPanel;
