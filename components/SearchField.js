/* Copyright 2025 Joachim Pouderoux, Thomas Cohu & Association BDovore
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
import { Pressable, StyleSheet, View } from 'react-native';
import { SearchBar } from 'react-native-elements';

import { Icon } from './Icon';
import { getMenuTheme } from '../styles/MenuTheme';


// Champ de recherche arrondi, aux couleurs des menus.
// 'onClear' est appelé par le bouton d'effacement et par « Annuler ».
export function SearchField({ value, onChangeText, onClear, placeholder, style, ...props }) {
  const theme = getMenuTheme();
  const clear = () => (onClear ? onClear() : onChangeText?.(''));
  return (
    <View style={[styles.container, style]}>
      <SearchBar
        platform='ios'
        value={value}
        onChangeText={onChangeText}
        onCancel={clear}
        onClear={clear}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        autoCapitalize='none'
        autoCorrect={false}
        cancelButtonTitle='Annuler'
        cancelButtonProps={{ color: theme.accent, buttonTextStyle: styles.cancel }}
        containerStyle={styles.searchContainer}
        inputContainerStyle={[styles.inputContainer, { backgroundColor: theme.chip }]}
        inputStyle={[styles.input, { color: theme.text }]}
        leftIconContainerStyle={styles.leftIcon}
        searchIcon={<Icon name='magnify' size={20} color={theme.muted} />}
        clearIcon={value ?
          <Pressable onPress={clear} hitSlop={8}>
            <Icon name='close-circle' size={18} color={theme.muted} />
          </Pressable> : null}
        {...props} />
    </View>);
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchContainer: {
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    margin: 0,
  },
  inputContainer: {
    height: 34,
    borderRadius: 12,
    marginLeft: 0,
  },
  input: {
    fontSize: 14,
    marginLeft: 4,
  },
  leftIcon: {
    marginLeft: 8,
  },
  cancel: {
    fontSize: 14,
  },
});
