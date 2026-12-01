/* Copyright 2021-2025 Joachim Pouderoux, Thomas Cohu & Association BDovore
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

import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import SettingsManager from '../api/SettingsManager';
import { useFocusEffect } from '@react-navigation/native';

import { MenuCard, MenuRow, MenuSectionTitle, MenuSheet } from '../components/MenuSheet';
import { getMenuTheme } from '../styles/MenuTheme';
import * as Helpers from '../api/Helpers';


const GridSizeKeys = ['small', 'medium', 'large'];
const GridSizeLabels = ['Petites', 'Moyennes', 'Grandes'];

// Réglages booléens, regroupés par section. 'key' est le nom de la variable globale sauvegardée.
const Sections = [
  {
    title: 'Affichage',
    withGridSize: true,
    items: [
      { key: 'retractableButtons', icon: 'gesture-tap-button', title: 'Boutons albums rétractables', subtitle: 'Masque les actions secondaires' },
      { key: 'showBDovoreIds', icon: 'pound', title: 'Identifiants BDovore', subtitle: 'Affiche les ID dans les fiches' },
    ],
  },
  {
    title: 'Collection & données',
    items: [
      { key: 'autoSync', icon: 'sync', title: 'Synchronisation automatique', subtitle: 'Met à jour la collection à l\'ouverture' },
      { key: 'imageOnWifi', icon: 'wifi', title: 'Images uniquement en Wi-Fi', subtitle: 'Économise les données mobiles' },
      { key: 'confirmDeletion', icon: 'delete-alert-outline', title: 'Confirmer les suppressions', subtitle: 'Demande avant de retirer un album' },
    ],
  },
  {
    title: 'Avancé',
    items: [
      { key: 'showConnectionMessages', icon: 'lan-connect', title: 'Messages de connexion', subtitle: 'Signale les changements de réseau' },
      { key: 'verbose', icon: 'bug-outline', title: 'Informations de débogage', subtitle: 'Affiche des messages techniques' },
    ],
  },
];

const AllKeys = Sections.flatMap(section => section.items.map(item => item.key));

const readGlobals = () => Object.fromEntries(AllKeys.map(key => [key, !!global[key]]));


function SettingsPanel({ isVisible, visibleSetter }) {

  const theme = getMenuTheme();

  const [gridSize, setGridSize] = useState(() => SettingsManager.getAlbumGridSize());
  const [values, setValues] = useState(readGlobals);

  useEffect(() => SettingsManager.subscribeToGridSize(setGridSize), []);

  useFocusEffect(useCallback(() => {
    setValues(readGlobals());
  }, []));

  const onToggle = (key, value) => {
    setValues(prev => ({ ...prev, [key]: value }));
    Helpers.setAndSaveGlobal(key, value);
  };

  const SegmentedControl = () =>
    <View style={[styles.segmented, { backgroundColor: theme.chip }]}>
      {GridSizeLabels.map((label, index) => {
        const selected = GridSizeKeys[index] === gridSize;
        return (
          <Pressable key={label}
            onPress={() => SettingsManager.setAlbumGridSize(GridSizeKeys[index])}
            style={[styles.segment, selected && [styles.segmentSelected, { backgroundColor: theme.card }]]}>
            <Text style={[styles.segmentText, { color: selected ? theme.accent : theme.muted }, selected && styles.segmentTextSelected]}>
              {label}
            </Text>
          </Pressable>);
      })}
    </View>;

  return (
    <MenuSheet isVisible={isVisible} visibleSetter={visibleSetter} title='Paramètres'>
      {Sections.map(section =>
        <View key={section.title}>
          <MenuSectionTitle title={section.title} />
          <MenuCard>
            {section.withGridSize ?
              <View>
                <MenuRow icon='view-grid-outline' title='Taille des vignettes en grille' isLast />
                <SegmentedControl />
                <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.separator, marginLeft: 58 }} />
              </View> : null}
            {section.items.map((item, index) =>
              <MenuRow key={item.key}
                icon={item.icon}
                iconActive={values[item.key]}
                title={item.title}
                subtitle={item.subtitle}
                isLast={index === section.items.length - 1}
                onPress={() => onToggle(item.key, !values[item.key])}
                right={
                  <Switch
                    value={values[item.key]}
                    onValueChange={value => onToggle(item.key, value)}
                    thumbColor='white'
                    ios_backgroundColor={theme.switchOff}
                    trackColor={{ false: theme.switchOff, true: theme.accent }} />} />)}
          </MenuCard>
        </View>
      )}
    </MenuSheet>
  );
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    marginHorizontal: 12,
    marginBottom: 12,
    padding: 3,
    borderRadius: 12,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 9,
  },
  segmentSelected: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '500',
  },
  segmentTextSelected: {
    fontWeight: '700',
  },
});

export default SettingsPanel;
