/* Copyright 2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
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
import {StyleSheet, TextInput, View} from 'react-native';

import {SaveStatusIcon} from './SaveStatusIcon';
import {getMenuTheme} from '../styles/MenuTheme';

// Champ de saisie des infos de l'exemplaire (emprunteur, mémo...) : couleurs du
// thème clair/sombre, bordure pendant la saisie et état de l'enregistrement
// (voir useSaveStatus), comme le champ du prix/cote. Le texte reste visible
// pendant l'envoi.
export function AttributeInput({
  style,
  multiline,
  status,
  onFocus,
  onBlur,
  ...props
}) {
  const theme = getMenuTheme();
  const [focused, setFocused] = useState(false);
  const failed = status === 'invalid' || status === 'error';
  const borderColor = failed
    ? theme.accent
    : focused
    ? theme.muted
    : theme.fieldBorder;
  return (
    <View
      testID="attribute-input"
      style={[
        styles.box,
        multiline ? styles.multilineBox : null,
        {backgroundColor: theme.field, borderColor},
        style,
      ]}>
      <TextInput
        {...props}
        multiline={multiline}
        placeholderTextColor={theme.muted}
        onFocus={event => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={event => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          multiline ? styles.multilineInput : null,
          {color: theme.text},
        ]}
      />
      <SaveStatusIcon
        status={status}
        style={multiline ? styles.multilineStatus : null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 36,
  },
  multilineBox: {
    alignItems: 'flex-start',
    minHeight: 60,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingHorizontal: 10,
    paddingVertical: 6,
    textAlignVertical: 'center',
  },
  multilineInput: {
    minHeight: 58,
    textAlignVertical: 'top',
  },
  multilineStatus: {
    marginTop: 8,
  },
});
