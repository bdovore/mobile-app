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

/* Message en bas de l'écran après une action, avec un bouton pour l'annuler
 * pendant quelques secondes.
 */

import React, {useEffect} from 'react';
import {Platform, Pressable, StyleSheet, Text, View} from 'react-native';
import {initialWindowMetrics} from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import {useLatestCallback} from '../hooks/useLatestCallback';
import {getMenuTheme, TabBarHeight} from '../styles/MenuTheme';
import {Icon} from './Icon';

export const UndoDelay = 5000;

// Above the tab bar, which includes the bottom safe area on iOS (on Android, the
// app is already between the system bars)
const BottomOffset =
  TabBarHeight +
  12 +
  (Platform.OS === 'ios' ? initialWindowMetrics?.insets.bottom ?? 0 : 0);

function UndoMessage({text1, text2, props}) {
  const theme = getMenuTheme();
  return (
    <View
      style={[
        styles.message,
        // Lighter than the cards of the dark theme, to stand out over the lists
        {
          backgroundColor: theme.dark ? '#383838' : theme.card,
          borderColor: theme.border,
        },
      ]}>
      <Icon name={props.icon} size={22} color={theme.accent} />
      <View style={styles.texts} accessible accessibilityLiveRegion="polite">
        <Text style={[styles.title, {color: theme.text}]} numberOfLines={1}>
          {text1}
        </Text>
        {text2 ? (
          <Text
            style={[
              styles.subtitle,
              {color: theme.dark ? '#b8b8b8' : theme.muted},
            ]}
            numberOfLines={1}>
            {text2}
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={props.onUndo}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Annuler"
        style={({pressed}) => [
          styles.button,
          {backgroundColor: theme.dark ? theme.chip : theme.activeBg},
          pressed && styles.pressed,
        ]}>
        <Text
          style={[
            styles.buttonText,
            {color: theme.dark ? theme.text : theme.accent},
          ]}>
          Annuler
        </Text>
      </Pressable>
    </View>
  );
}

const toastConfig = {undo: params => <UndoMessage {...params} />};

// Place of the messages of the app (see Helpers.showToast), including this one
export function AppToast() {
  return <Toast config={toastConfig} />;
}

// 'onUndo' is called if the button is pressed
export function showUndoToast({icon, title, subtitle, onUndo}) {
  Toast.show({
    type: 'undo',
    text1: title,
    text2: subtitle,
    position: 'bottom',
    bottomOffset: BottomOffset,
    visibilityTime: UndoDelay,
    props: {
      icon,
      onUndo: () => {
        Toast.hide();
        onUndo();
      },
    },
  });
}

export const hideUndoToast = () => Toast.hide();

const undoneListeners = new Set();

// To call once an action is undone
export const notifyUndone = () =>
  [...undoneListeners].forEach(listener => listener());

// The lists refresh their content once an action is undone: the user may have
// left the screen where it was done
export function useUndone(callback) {
  const onUndone = useLatestCallback(callback);
  useEffect(() => {
    undoneListeners.add(onUndone);
    return () => {
      undoneListeners.delete(onUndone);
    };
  }, [onUndone]);
}

const styles = StyleSheet.create({
  message: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '94%',
    maxWidth: 480,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    elevation: 6,
    shadowColor: 'black',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 2},
  },
  texts: {flex: 1, marginHorizontal: 12},
  title: {fontSize: 15, fontWeight: '600'},
  subtitle: {fontSize: 13, marginTop: 1},
  button: {paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10},
  buttonText: {fontSize: 15, fontWeight: '700'},
  pressed: {opacity: 0.7},
});
