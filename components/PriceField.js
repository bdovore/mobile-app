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
import {StyleSheet, Text, TextInput, View} from 'react-native';

import {SaveStatusIcon} from './SaveStatusIcon';
import {getMenuTheme} from '../styles/MenuTheme';

// Messages à afficher sous le champ selon l'état de l'enregistrement
export const PriceFieldMessages = {
  invalid: 'Prix invalide, exemple : 12,50',
  error: "Le prix n'a pas pu être enregistré",
};

// Champ de saisie du prix/cote d'un album de la collection, avec le retour de
// l'enregistrement : status vaut 'saving' (envoi en cours), 'saved' (enregistré),
// 'invalid' (saisie incorrecte), 'error' (refusé par le serveur) ou null.
export function PriceField({value, status, onChangeText, onSave}) {
  const theme = getMenuTheme();
  const [focused, setFocused] = useState(false);
  const failed = status === 'invalid' || status === 'error';
  const borderColor = failed
    ? theme.accent
    : focused
    ? theme.muted
    : 'transparent';

  return (
    <View
      testID="price-field"
      style={[styles.box, {backgroundColor: theme.field, borderColor}]}>
      <TextInput
        multiline={false}
        placeholder="0,00"
        placeholderTextColor={theme.muted}
        numberOfLines={1}
        editable={status !== 'saving'}
        maxLength={7}
        keyboardType="decimal-pad"
        textContentType="none"
        accessibilityLabel="Prix/cote en euros"
        style={[styles.input, {color: theme.text}]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChangeText={onChangeText}
        onEndEditing={onSave}
        onSubmitEditing={onSave}
        returnKeyType="done"
        value={value}
        autoFocus={false}
      />
      <SaveStatusIcon
        status={status}
        style={styles.suffix}
        idle={<Text style={[styles.euro, {color: theme.muted}]}>€</Text>}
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
    height: 36,
    marginLeft: 8,
    paddingLeft: 10,
  },
  input: {
    width: 56,
    fontSize: 15,
    padding: 0,
    textAlign: 'right',
    textAlignVertical: 'center',
  },
  // « € », remplacé par l'état de l'enregistrement le temps de l'afficher
  suffix: {
    width: 20,
    marginLeft: 2,
    marginRight: 4,
  },
  euro: {
    fontSize: 15,
  },
});
