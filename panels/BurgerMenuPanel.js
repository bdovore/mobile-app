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

import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  useNavigation,
  useRoute,
  getFocusedRouteNameFromRoute,
} from '@react-navigation/native';

import {getMenuTheme, TabBarHeight} from '../styles/MenuTheme';
import {AnimatedModal} from '../components/AnimatedModal';
import {Icon} from '../components/Icon';
import {useConnectivity} from '../hooks/useConnectivity';
import CollectionManager from '../api/CollectionManager';
import AboutPanel from './AboutPanel';
import SettingsPanel from './SettingsPanel';
import {ScannerParams} from '../routes/ScreenIds';

const ScannerRoute = {screen: 'Rechercher', params: ScannerParams};

function BurgerMenuPanel({isVisible, visibleSetter}) {
  const [showAboutPanel, setShowAboutPanel] = useState(false);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);

  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const routeName = getFocusedRouteNameFromRoute(route) ?? '';

  const theme = getMenuTheme();
  const accent = theme.accent;

  const isLogged =
    typeof global.login === 'string' && global.login.trim().length > 0;
  const {forceOffline, isConnected} = useConnectivity();
  const offline = forceOffline || !isConnected;

  const close = () => visibleSetter(false);

  // Number of albums lent, from the local collection
  const loansSubtitle = () => {
    const count = isVisible ? CollectionManager.getLentAlbums().length : 0;
    return count > 0
      ? `${count} album${count > 1 ? 's' : ''} prêté${count > 1 ? 's' : ''}`
      : null;
  };

  // The menu is outside of the tabs: a screen is opened from its tab
  const navigate = screen => {
    if (screen === 'Login') {
      navigation.navigate('Login');
    } else {
      navigation.navigate(
        'CoreTab',
        screen === 'BarcodeScanner' ? ScannerRoute : {screen},
      );
    }
    close();
  };

  const renderItem = ({icon, title, subtitle, screen, callback}) => {
    const active = !!screen && routeName == screen;
    return (
      <Pressable
        onPress={callback ?? (() => navigate(screen))}
        android_ripple={{color: theme.pressed}}
        style={({pressed}) => [
          styles.item,
          active && {backgroundColor: theme.activeBg},
          pressed && !active && {backgroundColor: theme.pressed},
        ]}>
        <View
          style={[
            styles.iconChip,
            {backgroundColor: active ? theme.activeChip : theme.chip},
          ]}>
          <Icon name={icon} size={20} color={active ? accent : theme.text} />
        </View>
        <View style={styles.itemTextContainer}>
          <Text
            style={[styles.itemTitle, {color: active ? accent : theme.text}]}
            numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.itemSubtitle, {color: theme.muted}]}
              numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Icon
          name="chevron-right"
          size={18}
          color={active ? accent : theme.muted}
        />
      </Pressable>
    );
  };

  const renderSection = ({title, children}) => (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, {color: theme.muted}]}>{title}</Text>
      {children}
    </View>
  );

  return (
    <AnimatedModal
      coverScreen={false}
      isVisible={isVisible}
      onClose={close}
      fade={true}
      openDuration={220}
      closeDuration={180}
      backdropOpacity={0.35}
      style={styles.modal}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.card,
            borderColor: theme.border,
            marginBottom: TabBarHeight + insets.bottom + 8,
          },
        ]}>
        {/* En-tête compte */}
        <Pressable
          onPress={() => navigate('Login')}
          style={({pressed}) => [
            styles.accountHeader,
            {
              backgroundColor:
                routeName === 'Login' ? theme.activeBg : theme.chip,
            },
            pressed && {opacity: 0.7},
          ]}>
          <View style={[styles.avatar, {backgroundColor: accent}]}>
            {isLogged ? (
              <Text style={styles.avatarText}>
                {global.login.trim().charAt(0).toUpperCase()}
              </Text>
            ) : (
              <Icon name="account-outline" size={22} color="white" />
            )}
            {offline ? (
              <View
                style={[
                  styles.offlineBadge,
                  {backgroundColor: theme.card, borderColor: theme.card},
                ]}>
                <Icon
                  name="cloud-off-outline"
                  size={12}
                  color={theme.warning}
                />
              </View>
            ) : null}
          </View>
          <View style={styles.itemTextContainer}>
            <Text
              style={[styles.accountName, {color: theme.text}]}
              numberOfLines={1}>
              {isLogged ? global.login : 'Se connecter'}
            </Text>
            <Text
              style={[
                styles.itemSubtitle,
                {color: offline ? theme.warning : theme.muted},
              ]}
              numberOfLines={1}>
              {offline
                ? forceOffline
                  ? 'Mode hors ligne'
                  : 'Pas de connexion internet'
                : isLogged
                ? 'Gérer mon compte'
                : 'Synchronisez votre collection'}
            </Text>
          </View>
          <Icon name="chevron-right" size={18} color={theme.muted} />
        </Pressable>

        {renderSection({
          title: 'MA COLLECTION',
          children: (
            <>
              {renderItem({
                icon: 'monitor-dashboard',
                title: 'Tableau de bord',
                screen: 'Dashboard',
              })}
              {renderItem({
                icon: 'handshake-outline',
                title: 'Mes prêts',
                subtitle: loansSubtitle(),
                screen: 'Prets',
              })}
              {renderItem({
                icon: 'finance',
                title: 'Statistiques',
                screen: 'CollectionStat',
              })}
              {renderItem({
                icon: 'FontAwesome/comments-o',
                title: 'Critiques',
                screen: 'Critiques',
              })}
              {renderItem({
                icon: 'barcode-scan',
                title: 'Scan code-barre',
                screen: 'BarcodeScanner',
              })}
            </>
          ),
        })}

        <View style={[styles.divider, {backgroundColor: theme.border}]} />

        {renderSection({
          title: 'APPLICATION',
          children: (
            <>
              {renderItem({
                icon: 'cog-outline',
                title: 'Paramètres',
                callback: () => setShowSettingsPanel(true),
              })}
              {renderItem({
                icon: 'information-outline',
                title: 'À propos',
                callback: () => setShowAboutPanel(true),
              })}
            </>
          ),
        })}
      </View>

      <SettingsPanel
        navigation={navigation}
        isVisible={showSettingsPanel}
        visibleSetter={visible => {
          if (!visible) {
            close();
          }
          setShowSettingsPanel(visible);
        }}
      />

      <AboutPanel
        navigation={navigation}
        isVisible={showAboutPanel}
        visibleSetter={visible => {
          if (!visible) {
            close();
          }
          setShowAboutPanel(visible);
        }}
      />
    </AnimatedModal>
  );
}

const styles = StyleSheet.create({
  modal: {
    margin: 0,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  card: {
    width: 290,
    maxWidth: '92%',
    marginRight: 10,
    padding: 8,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 16,
  },
  accountHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    marginBottom: 4,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '700',
  },
  accountName: {
    fontSize: 16,
    fontWeight: '600',
  },
  section: {
    paddingTop: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginLeft: 12,
    marginBottom: 4,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 14,
    overflow: 'hidden',
  },
  iconChip: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTextContainer: {
    flex: 1,
    marginLeft: 12,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  itemSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
    marginTop: 8,
  },
});

export default BurgerMenuPanel;
