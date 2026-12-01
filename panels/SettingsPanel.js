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

import { BottomSheet } from '../components/BottomSheet';
import { Icon } from '../components/Icon';
import { CommonStyles } from '../styles/CommonStyles';
import { getMenuTheme } from '../styles/MenuTheme';
import * as Helpers from '../api/Helpers';


const GridSizeKeys = ['small', 'medium', 'large'];
const GridSizeLabels = ['Petites', 'Moyennes', 'Grandes'];

// Réglages booléens, regroupés par section. 'key' est le nom de la variable globale sauvegardée.
const Sections = [
  {
    title: 'AFFICHAGE',
    withGridSize: true,
    items: [
      { key: 'retractableButtons', icon: 'gesture-tap-button', title: 'Boutons albums rétractables', subtitle: 'Masque les actions secondaires' },
      { key: 'showBDovoreIds', icon: 'pound', title: 'Identifiants BDovore', subtitle: 'Affiche les ID dans les fiches' },
    ],
  },
  {
    title: 'COLLECTION & DONNÉES',
    items: [
      { key: 'autoSync', icon: 'sync', title: 'Synchronisation automatique', subtitle: 'Met à jour la collection à l\'ouverture' },
      { key: 'imageOnWifi', icon: 'wifi', title: 'Images uniquement en Wi-Fi', subtitle: 'Économise les données mobiles' },
      { key: 'confirmDeletion', icon: 'delete-alert-outline', title: 'Confirmer les suppressions', subtitle: 'Demande avant de retirer un album' },
    ],
  },
  {
    title: 'AVANCÉ',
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

  const SettingRow = ({ item, isLast }) =>
    <Pressable
      onPress={() => onToggle(item.key, !values[item.key])}
      android_ripple={{ color: theme.pressed }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.pressed }]}>
      <View style={[styles.iconChip, { backgroundColor: theme.chip }]}>
        <Icon name={item.icon} size={20} color={values[item.key] ? theme.accent : theme.text} />
      </View>
      <View style={[styles.rowContent, !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.separator }]}>
        <View style={styles.rowText}>
          <Text style={[styles.rowTitle, { color: theme.text }]}>{item.title}</Text>
          <Text style={[styles.rowSubtitle, { color: theme.muted }]}>{item.subtitle}</Text>
        </View>
        <Switch
          value={values[item.key]}
          onValueChange={value => onToggle(item.key, value)}
          thumbColor='white'
          ios_backgroundColor={theme.switchOff}
          trackColor={{ false: theme.switchOff, true: theme.accent }} />
      </View>
    </Pressable>;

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
    <BottomSheet isVisible={isVisible} visibleSetter={visibleSetter} containerStyle={CommonStyles.bottomSheetContainerStyle}>
      <View style={[styles.sheet, { backgroundColor: theme.sheet }]}>

        <View style={[styles.notch, { backgroundColor: theme.separator }]} />

        <View style={styles.header}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Paramètres</Text>
          <Pressable onPress={() => visibleSetter(false)} hitSlop={10}
            style={({ pressed }) => [styles.closeButton, { backgroundColor: theme.chip }, pressed && { opacity: 0.6 }]}>
            <Icon name='close' size={18} color={theme.text} />
          </Pressable>
        </View>

        {Sections.map(section =>
          <View key={section.title}>
            <Text style={[styles.sectionTitle, { color: theme.muted }]}>{section.title}</Text>
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              {section.withGridSize ?
                <View>
                  <View style={styles.gridSizeRow}>
                    <View style={[styles.iconChip, { backgroundColor: theme.chip }]}>
                      <Icon name='view-grid-outline' size={20} color={theme.text} />
                    </View>
                    <Text style={[styles.rowTitle, styles.rowText, { color: theme.text, marginLeft: 12 }]}>Taille des vignettes en grille</Text>
                  </View>
                  <SegmentedControl />
                  <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.separator, marginLeft: 58 }} />
                </View> : null}
              {section.items.map((item, index) =>
                <SettingRow key={item.key} item={item} isLast={index === section.items.length - 1} />)}
            </View>
          </View>
        )}

      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingBottom: 28,
  },
  notch: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    marginTop: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginLeft: 12,
    marginTop: 16,
    marginBottom: 6,
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
  },
  iconChip: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
    paddingVertical: 10,
    paddingRight: 8,
  },
  rowText: {
    flex: 1,
    marginRight: 8,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  gridSizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  segmented: {
    flexDirection: 'row',
    margin: 12,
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
