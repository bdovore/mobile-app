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

import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert,
  AppState,
  Linking,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as AuthManager from '../api/AuthManager';
import SettingsManager from '../api/SettingsManager';
import {getPublicUserId} from '../api/Helpers';

import {bdovoreBaseURL} from '../api/Config';
import {
  AccountAvatar,
  AccountButton,
  AccountDivider,
  AccountField,
  AccountPage,
  AccountRow,
  AccountSection,
  passwordHelp,
} from '../components/AccountForm';

function ProfileScreen({navigation, onClose, onSessionEnded}) {
  const [profile, setProfile] = useState(AuthManager.getUser());
  const [mode, setMode] = useState('profile');
  const [busy, setBusy] = useState(false);
  const [pendingPreference, setPendingPreference] = useState(null);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const actionInFlight = useRef(false);
  const profileRefresh = useRef(null);

  const refresh = useCallback(() => {
    if (actionInFlight.current || profileRefresh.current) {
      return profileRefresh.current;
    }
    profileRefresh.current = Promise.resolve().then(async () => {
      try {
        const network = await NetInfo.fetch();
        const connected =
          !!network.isConnected &&
          network.isInternetReachable !== false &&
          !global.forceOffline;
        setOnline(connected);
        if (connected && AuthManager.hasSession()) {
          setProfile(await AuthManager.refreshProfile());
        }
      } catch (err) {
        setError(err.message);
        if (err.code === 'invalid_session') {
          onSessionEnded();
        }
      } finally {
        profileRefresh.current = null;
      }
    });
    return profileRefresh.current;
  }, [onSessionEnded]);
  useEffect(() => {
    refresh();
    const focus = navigation.addListener('focus', refresh);
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => {
      focus();
      appState.remove();
    };
  }, [navigation, refresh]);

  const changeMode = next => {
    setMode(next);
    setError('');
    setMessage('');
    setCurrentPassword('');
    setPassword('');
    setConfirmation('');
    setCode('');
  };
  const execute = async action => {
    if (actionInFlight.current) {
      return;
    }
    actionInFlight.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      // Finish any earlier read before a write replaces the cached profile.
      await profileRefresh.current;
      const network = await NetInfo.fetch();
      if (
        !network.isConnected ||
        network.isInternetReachable === false ||
        global.forceOffline
      ) {
        throw new Error('Cette modification nécessite une connexion Internet.');
      }
      await action();
    } catch (err) {
      setError(err.message);
      if (err.code === 'invalid_session') {
        onSessionEnded();
      }
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  };
  const savePreference = async (field, value) => {
    if (!online || actionInFlight.current) {
      return;
    }
    setPendingPreference({field, value});
    try {
      await execute(async () => {
        setProfile(await AuthManager.updateProfile({[field]: value}));
      });
    } finally {
      setPendingPreference(null);
    }
  };
  const changePassword = () =>
    execute(async () => {
      if (password !== confirmation) {
        throw new Error('Les mots de passe ne correspondent pas.');
      }
      await AuthManager.request('/apicompte/password', {
        authenticated: true,
        body: {current_password: currentPassword, password},
      });
      await AuthManager.clearSession();
      onSessionEnded();
      Alert.alert(
        'Mot de passe modifié',
        'Veuillez vous reconnecter avec votre nouveau mot de passe.',
      );
    });
  const requestEmail = () =>
    execute(async () => {
      const result = await AuthManager.request('/apicompte/requestemail', {
        authenticated: true,
        body: {email: email.trim(), current_password: currentPassword},
      });
      setChallenge(result.challenge_id);
      changeMode('confirmEmail');
      setMessage(
        'Un code a été envoyé à votre nouvelle adresse. Il est valable 10 minutes.',
      );
    });
  const confirmEmail = () =>
    execute(async () => {
      const user = await AuthManager.confirmEmail({
        challenge_id: challenge,
        code: code.trim(),
      });
      setProfile(user);
      changeMode('profile');
      setMessage('Adresse e-mail modifiée.');
    });
  const openWebsite = url =>
    Linking.openURL(url).catch(() => {
      Alert.alert('Impossible d’ouvrir le lien', 'Veuillez réessayer.');
    });
  const shareCollection = url =>
    Share.share({message: url}).catch(() => {
      Alert.alert('Impossible de partager le lien', 'Veuillez réessayer.');
    });
  const logout = async () => {
    setBusy(true);
    try {
      await AuthManager.logout();
    } catch (err) {
      Alert.alert('Déconnexion', err.message);
    }
    // No setBusy(false): this screen is replaced by the login form
    onSessionEnded();
  };
  const toggleOffline = async () => {
    await SettingsManager.setForceOffline(!global.forceOffline);

    await profileRefresh.current;
    await refresh();
  };
  const preferenceProps = field => ({
    value:
      pendingPreference?.field === field
        ? pendingPreference.value
        : !!profile[field],
    onValueChange: value => savePreference(field, value),
    disabled: !online || busy,
  });
  const titles = {
    profile: 'Mon profil',
    email: 'Changer mon e-mail',
    confirmEmail: 'Confirmer mon e-mail',
    password: 'Changer mon mot de passe',
  };
  const subtitles = {
    email: 'Un code de confirmation sera envoyé à la nouvelle adresse.',
    confirmEmail: 'Saisissez le code reçu sur votre nouvelle adresse.',
    password: 'Vous devrez ensuite vous reconnecter.',
  };
  if (!profile) {
    return null;
  }
  const publicId = profile.public_id ?? getPublicUserId(profile.user_id);
  const publicCollectionUrl = `${bdovoreBaseURL}/guest?user=${publicId}`;
  const textColor = global.isDarkMode ? '#f5f5f5' : '#1a1a1a';
  const mutedColor = global.isDarkMode ? '#a8a8a8' : '#6b6b6b';
  const linkColor = global.isDarkMode ? '#ff6b6b' : '#990000';
  return (
    <AccountPage
      title={titles[mode]}
      subtitle={subtitles[mode]}
      showLogo
      message={
        message ||
        (!online
          ? 'Hors ligne : affichage des dernières informations enregistrées.'
          : '')
      }
      error={error}
      busy={busy}
      onClose={onClose}>
      {mode === 'profile' ? (
        <>
          <View style={styles.identity}>
            <AccountAvatar name={profile.username} />
            <View style={styles.identityText}>
              <Text style={[styles.username, {color: textColor}]}>
                {profile.username}
              </Text>
              <Text style={[styles.email, {color: mutedColor}]}>
                {profile.email}
              </Text>
            </View>
          </View>
          <AccountSection
            title="Préférences"
            footer="BDovore recense tous les types de BD, comics et mangas. Par défaut, les couvertures des contenus « pour adultes » ne sont pas affichées sur le site ni dans l’application mobile.">
            <AccountRow
              icon="globe-outline"
              label="Activer la page publique de ma collection"
              {...preferenceProps('open_collection')}>
              {profile.open_collection &&
              pendingPreference?.field !== 'open_collection' ? (
                <View style={styles.publicCollection}>
                  <Text
                    accessibilityRole="link"
                    numberOfLines={1}
                    ellipsizeMode="middle"
                    style={[styles.publicLink, {color: linkColor}]}
                    onPress={() => openWebsite(publicCollectionUrl)}>
                    {publicCollectionUrl}
                  </Text>
                  <AccountButton
                    title="Partager"
                    icon="share-outline"
                    onPress={() => shareCollection(publicCollectionUrl)}
                    secondary
                    small
                  />
                </View>
              ) : null}
            </AccountRow>
            <AccountRow
              icon="eye-outline"
              label="Afficher le contenu adulte"
              {...preferenceProps('explicit_content')}
            />
          </AccountSection>
          <AccountSection title="Compte">
            <AccountRow
              icon="mail-outline"
              label="Changer mon e-mail"
              disabled={!online}
              onPress={() => {
                setEmail(profile.email);
                changeMode('email');
              }}
            />
            <AccountRow
              icon="key-outline"
              label="Changer mon mot de passe"
              disabled={!online}
              onPress={() => changeMode('password')}
            />
            <AccountRow
              icon={
                global.forceOffline
                  ? 'cloud-done-outline'
                  : 'cloud-offline-outline'
              }
              label={
                global.forceOffline
                  ? 'Revenir en mode connecté'
                  : 'Passer en mode hors ligne'
              }
              onPress={toggleOffline}
            />
          </AccountSection>
          <AccountButton
            title="Se déconnecter"
            icon="log-out-outline"
            onPress={logout}
            secondary
          />
          <Text
            accessibilityRole="link"
            accessibilityHint="Ouvre votre compte sur le site BDovore pour suivre la procédure de suppression"
            style={[styles.deleteLink, {color: linkColor}]}
            onPress={() => openWebsite(`${bdovoreBaseURL}/compte?mobile=T`)}>
            Supprimer mon compte
          </Text>
        </>
      ) : null}
      {mode === 'email' ? (
        <AccountField
          label="Nouvelle adresse e-mail"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoComplete="email"
          icon="mail-outline"
        />
      ) : null}
      {['email', 'password'].includes(mode) ? (
        <AccountField
          label="Mot de passe actuel"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          password
          autoComplete="current-password"
          icon="lock-closed-outline"
        />
      ) : null}
      {mode === 'password' ? (
        <>
          <AccountField
            label="Nouveau mot de passe"
            value={password}
            onChangeText={setPassword}
            password
            autoComplete="new-password"
            icon="lock-closed-outline"
          />
          <AccountField
            label="Confirmer le mot de passe"
            value={confirmation}
            onChangeText={setConfirmation}
            password
            autoComplete="new-password"
            icon="lock-closed-outline"
          />
          <Text style={[styles.help, {color: mutedColor}]}>{passwordHelp}</Text>
          <AccountButton
            title="Enregistrer le mot de passe"
            onPress={changePassword}
          />
        </>
      ) : null}
      {mode === 'email' ? (
        <AccountButton
          title="Recevoir le code de confirmation"
          onPress={requestEmail}
        />
      ) : null}
      {mode === 'confirmEmail' ? (
        <>
          <AccountField
            label="Code reçu par e-mail"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={8}
            autoComplete="one-time-code"
            icon="keypad-outline"
          />
          <AccountButton title="Confirmer mon e-mail" onPress={confirmEmail} />
          <AccountButton
            title="Demander un autre code"
            onPress={() => changeMode('email')}
            link
          />
        </>
      ) : null}
      {mode !== 'profile' ? (
        <>
          <AccountDivider />
          <AccountButton
            title="Retour au profil"
            onPress={() => changeMode('profile')}
            link
          />
        </>
      ) : null}
    </AccountPage>
  );
}
const styles = StyleSheet.create({
  identity: {flexDirection: 'row', alignItems: 'center', marginVertical: 12},
  identityText: {flex: 1},
  username: {fontSize: 20, fontWeight: '700'},
  email: {fontSize: 15, marginTop: 2},
  publicCollection: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    paddingLeft: 44,
  },
  publicLink: {
    flex: 1,
    fontSize: 14,
    textDecorationLine: 'underline',
    marginRight: 10,
  },
  help: {fontSize: 13, lineHeight: 18, marginTop: -6, marginBottom: 14},
  deleteLink: {
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 14,
  },
});
export default ProfileScreen;
