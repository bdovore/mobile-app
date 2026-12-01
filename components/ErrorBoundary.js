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
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';

import {bdovored, bdovorlightred} from '../styles/CommonStyles';

// Catches the errors thrown while rendering the screens below it: without it,
// any such error closes the whole application. A message is shown instead,
// with a button to render the screens again.
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {error: null};
  }

  static getDerivedStateFromError(error) {
    return {error};
  }

  componentDidCatch(error, info) {
    console.error("Erreur d'affichage", error, info?.componentStack);
  }

  retry = () => this.setState({error: null});

  render() {
    if (!this.state.error) {
      return this.props.children;
    }
    const dark = global.isDarkMode;
    return (
      <View
        style={[
          styles.container,
          {backgroundColor: dark ? '#1c1c1c' : 'white'},
        ]}>
        <Text style={[styles.title, {color: dark ? 'white' : 'black'}]}>
          Une erreur est survenue
        </Text>
        <Text style={[styles.message, {color: dark ? '#aaaaaa' : '#6e6e6e'}]}>
          L'affichage de cet écran a échoué. Vos données ne sont pas perdues.
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={this.retry}
          style={[
            styles.button,
            {backgroundColor: dark ? bdovorlightred : bdovored},
          ]}>
          <Text style={styles.buttonText}>Réessayer</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {fontSize: 14, textAlign: 'center', marginBottom: 20},
  button: {borderRadius: 20, paddingHorizontal: 20, paddingVertical: 10},
  buttonText: {color: 'white', fontSize: 15, fontWeight: '600'},
});
