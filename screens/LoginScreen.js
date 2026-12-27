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
import {StyleSheet, Text} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AuthManager from '../api/AuthManager';
import * as APIManager from '../api/APIManager';
import CollectionManager from '../api/CollectionManager';
import {assignPendingScans} from '../api/PendingScans';
import SettingsManager from '../api/SettingsManager';
import ProfileScreen from './ProfileScreen';
import {
  AccountButton,
  AccountDivider,
  AccountField,
  AccountPage,
  passwordHelp,
} from '../components/AccountForm';

function LoginScreen({navigation}) {
  const [ready, setReady] = useState(false);
  const [connected, setConnected] = useState(false);
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [loginNeedsPseudo, setLoginNeedsPseudo] = useState(false);
  const [accountPseudo, setAccountPseudo] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    AuthManager.initialize()
      .then(() => {
        if (!active) {
          return;
        }
        setUsername(global.collectionOwnerLogin ?? '');
        setConnected(AuthManager.hasSession());
        setReady(true);
      })
      .catch(err => {
        if (active) {
          setError(err.message);
          setReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  // At startup without session, the login screen is the only screen: replace
  // it by the main screen instead of stacking the main screen above it.
  const close = () =>
    navigation.canGoBack()
      ? navigation.goBack()
      : navigation.reset({index: 0, routes: [{name: 'CoreTab'}]});

  const changeMode = useCallback((next, nextMessage = '') => {
    setLoginNeedsPseudo(false);
    setAccountPseudo('');
    setMode(next);
    setError('');
    setMessage(nextMessage);
    setPassword('');
    setConfirmation('');
    setCode('');
  }, []);
  const onSessionEnded = useCallback(() => {
    setConnected(false);
    changeMode('login');
  }, [changeMode]);
  // A ref, not the busy state: a double tap calls execute twice before the
  // screen is rendered again, so the state would still be false
  const actionInFlight = useRef(false);
  const execute = async action => {
    if (actionInFlight.current) {
      return;
    }
    actionInFlight.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (err) {
      if (err.code === 'pseudo_required') {
        setLoginNeedsPseudo(true);
      }
      setError(err.message);
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  };
  const requireMatchingPassword = () => {
    if (!password || password !== confirmation) {
      throw new Error('Les mots de passe ne correspondent pas.');
    }
  };
  const signIn = () =>
    execute(async () => {
      const network = await NetInfo.fetch();
      if (!network.isConnected) {
        throw new Error(
          'La connexion nécessite Internet. Vous pouvez consulter votre collection hors ligne.',
        );
      }
      await AuthManager.login(
        username.trim(),
        password,
        async () => {
          if (!global.db) {
            throw new Error(
              'La collection locale est en cours d’ouverture. Réessayez.',
            );
          }
          await assignPendingScans();
          CollectionManager.clearDatabase();
        },
        accountPseudo.trim(),
      );
      global.isConnected = true;
      // The login leaves the offline mode (see AuthManager.login)
      SettingsManager.setForceOffline(false);
      APIManager.fetchSponsors(result => {
        if (!result.error) {
          global.sponsorsList = JSON.stringify(result.items);
          AsyncStorage.setItem('sponsorsList', global.sponsorsList).catch(
            () => {},
          );
        }
      });
      setPassword('');
      setConnected(true);
      close();
    });
  const register = () =>
    execute(async () => {
      requireMatchingPassword();
      const result = await AuthManager.request('/apiauth/register', {
        body: {username: username.trim(), email: email.trim(), password},
      });
      setChallenge(result.challenge_id);
      changeMode(
        'verify',
        'Un code a été envoyé par e-mail. Il est valable 10 minutes.',
      );
    });
  const verify = () =>
    execute(async () => {
      await AuthManager.request('/apiauth/verify', {
        body: {challenge_id: challenge, code: code.trim()},
      });
      changeMode(
        'login',
        'Votre compte est confirmé. Connectez-vous avec votre pseudo et votre mot de passe.',
      );
    });
  const forgot = () =>
    execute(async () => {
      const result = await AuthManager.request('/apiauth/forgotpassword', {
        body: {username: username.trim(), email: email.trim()},
      });
      setChallenge(result.challenge_id);
      changeMode('reset', result.message);
    });
  const forgotLogin = () =>
    execute(async () => {
      const result = await AuthManager.request('/apiauth/forgotlogin', {
        body: {email: email.trim()},
      });
      changeMode('login', result.message);
    });
  const reset = () =>
    execute(async () => {
      requireMatchingPassword();
      await AuthManager.request('/apiauth/resetpassword', {
        body: {challenge_id: challenge, code: code.trim(), password},
      });
      changeMode('login', 'Mot de passe modifié. Veuillez vous connecter.');
    });
  const offline = () =>
    execute(async () => {
      if (!global.collectionOwnerLogin || !global.collectionFetched) {
        throw new Error('Aucune collection enregistrée sur cet appareil.');
      }
      await SettingsManager.setForceOffline(true);
      close();
    });
  if (connected && AuthManager.hasSession()) {
    return (
      <ProfileScreen
        navigation={navigation}
        onClose={close}
        onSessionEnded={onSessionEnded}
      />
    );
  }
  const subtitles = {
    login: 'Retrouvez votre collection sur tous vos appareils.',
    register: 'Rejoignez la communauté des BDovores.',
    verify: 'Saisissez le code reçu par e-mail.',
    forgot: 'Nous vous enverrons un code de réinitialisation.',
    forgotLogin: 'Retrouvez le pseudo associé à votre e-mail.',
    reset: 'Choisissez un nouveau mot de passe.',
  };
  const titles = {
    login: 'Connexion',
    register: 'Créer mon compte',
    verify: 'Confirmer mon compte',
    forgot: 'Mot de passe oublié',
    forgotLogin: 'Pseudo oublié',
    reset: 'Nouveau mot de passe',
  };
  // Without session nor offline mode, the main screen would immediately send
  // back to this screen (after showing the local collection): it cannot be
  // closed, the user has to log in or choose the offline mode.
  const canClose = AuthManager.hasSession() || global.forceOffline;
  return (
    <AccountPage
      title={titles[mode]}
      subtitle={subtitles[mode]}
      showLogo
      message={message}
      error={error}
      busy={busy || !ready}
      onClose={canClose ? close : undefined}>
      {['login', 'register', 'forgot'].includes(mode) ? (
        <AccountField
          label={mode === 'login' ? 'Pseudo ou e-mail' : 'Pseudo'}
          value={username}
          onChangeText={value => {
            setUsername(value);
            if (mode === 'login') {
              setLoginNeedsPseudo(false);
              setAccountPseudo('');
            }
          }}
          autoComplete="username"
          icon="person-outline"
        />
      ) : null}
      {mode === 'login' && loginNeedsPseudo ? (
        <AccountField
          label="Pseudo de la collection"
          value={accountPseudo}
          onChangeText={setAccountPseudo}
          autoComplete="off"
        />
      ) : null}
      {['register', 'forgot', 'forgotLogin'].includes(mode) ? (
        <AccountField
          label="Adresse e-mail"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoComplete="email"
          icon="mail-outline"
        />
      ) : null}
      {['verify', 'reset'].includes(mode) ? (
        <AccountField
          label="Code reçu par e-mail"
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          maxLength={8}
          autoComplete="one-time-code"
          icon="keypad-outline"
        />
      ) : null}
      {['login', 'register', 'reset'].includes(mode) ? (
        <AccountField
          label={mode === 'reset' ? 'Nouveau mot de passe' : 'Mot de passe'}
          value={password}
          onChangeText={setPassword}
          password
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          icon="lock-closed-outline"
        />
      ) : null}
      {['register', 'reset'].includes(mode) ? (
        <>
          <AccountField
            label="Confirmer le mot de passe"
            value={confirmation}
            onChangeText={setConfirmation}
            password
            autoComplete="new-password"
            icon="lock-closed-outline"
          />
          <Text style={styles.help}>{passwordHelp}</Text>
        </>
      ) : null}
      {mode === 'login' ? (
        <>
          <AccountButton
            title="Mot de passe oublié"
            onPress={() => changeMode('forgot')}
            link
            align="right"
          />
          <AccountButton
            title="Se connecter"
            onPress={signIn}
            disabled={!ready || busy}
          />
          <AccountButton
            title="Pseudo oublié"
            prefix="Vous avez oublié votre pseudo ?"
            onPress={() => changeMode('forgotLogin')}
            link
          />
          {global.collectionOwnerLogin && global.collectionFetched ? (
            <AccountButton
              title={'Consulter hors ligne : ' + global.collectionOwnerLogin}
              onPress={offline}
              secondary
            />
          ) : null}
          <AccountDivider />
          <AccountButton
            title="Créer un compte"
            prefix="Pas encore de compte ?"
            onPress={() => changeMode('register')}
            link
          />
        </>
      ) : null}
      {mode === 'register' ? (
        <AccountButton title="Créer mon compte" onPress={register} />
      ) : null}
      {mode === 'verify' ? (
        <>
          <AccountButton title="Confirmer mon compte" onPress={verify} />
          <AccountButton
            title="Renvoyer un code"
            onPress={() =>
              changeMode(
                'register',
                'Renseignez à nouveau les mêmes identifiants pour recevoir un nouveau code.',
              )
            }
            link
          />
        </>
      ) : null}
      {mode === 'forgot' ? (
        <>
          <AccountButton title="Recevoir un code" onPress={forgot} />
          <AccountButton
            title="Pseudo oublié"
            onPress={() => changeMode('forgotLogin')}
            link
          />
        </>
      ) : null}
      {mode === 'forgotLogin' ? (
        <>
          <Text style={styles.help}>
            Nous vous enverrons le ou les pseudos de vos comptes BDovore actifs
            associés à cette adresse e-mail.
          </Text>
          <AccountButton title="Recevoir mes pseudos" onPress={forgotLogin} />
          <AccountButton
            title="J’ai aussi oublié mon mot de passe"
            onPress={() => changeMode('forgot')}
            link
          />
        </>
      ) : null}
      {mode === 'reset' ? (
        <>
          <AccountButton title="Enregistrer le mot de passe" onPress={reset} />
          <AccountButton
            title="Demander un autre code"
            onPress={() => changeMode('forgot')}
            link
          />
        </>
      ) : null}
      {mode !== 'login' ? (
        <>
          <AccountDivider />
          <AccountButton
            title="Retour à la connexion"
            onPress={() => changeMode('login')}
            link
          />
        </>
      ) : null}
    </AccountPage>
  );
}
export default LoginScreen;
const styles = StyleSheet.create({
  help: {
    color: '#8a8a8a',
    fontSize: 13,
    lineHeight: 18,
    marginTop: -6,
    marginBottom: 14,
  },
});
