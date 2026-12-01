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
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {Icon} from './Icon';
import {getMenuTheme} from '../styles/MenuTheme';

// Hauteur fixe des en-têtes, utilisée par les getItemLayout des listes à sections.
export const SectionHeaderHeight = 32;

// En-tête de section : bandeau rouge arrondi en haut, icône optionnelle, titre en gras, compteur optionnel et élément à droite.
// 'icon' (optionnelle) est affichée devant le titre, dans la couleur du fond de l'écran
// (noire en mode sombre, blanche en mode clair), comme découpée dans le bandeau.
// 'collapsed' (true/false) affiche un chevron de repli ; 'navigable' un chevron vers la droite.
export function SectionHeader({
  title,
  icon,
  count,
  right,
  onPress,
  collapsed,
  navigable = false,
  style,
}) {
  const theme = getMenuTheme();
  const chevron =
    collapsed !== undefined
      ? collapsed
        ? 'chevron-down'
        : 'chevron-up'
      : navigable
      ? 'chevron-right'
      : null;

  return (
    <View style={[styles.container, {backgroundColor: theme.screen}, style]}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        style={({pressed}) => [
          styles.header,
          {backgroundColor: theme.accent},
          pressed && {opacity: 0.85},
        ]}>
        {icon ? (
          <Icon
            name={icon}
            size={17}
            color={theme.screen}
            style={styles.icon}
          />
        ) : null}
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {count !== undefined && count !== null ? (
          <Text style={styles.count}>{count}</Text>
        ) : null}
        <View style={styles.spacer} />
        {right}
        {chevron ? (
          <Icon
            name={chevron}
            size={20}
            color={SectionHeaderColors.muted}
            style={styles.chevron}
          />
        ) : null}
      </Pressable>
    </View>
  );
}

// Petit bouton-icône posé sur le bandeau rouge (ex. tri).
export function SectionHeaderButton({icon, onPress, accessibilityLabel}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{top: 8, bottom: 8, left: 14, right: 10}}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({pressed}) => [styles.button, pressed && {opacity: 0.6}]}>
      <Icon name={icon} size={18} color={SectionHeaderColors.text} />
    </Pressable>
  );
}

// Couleurs des éléments posés sur le bandeau rouge (identiques en mode clair et sombre).
export const SectionHeaderColors = {
  text: 'white',
  muted: 'rgba(255, 255, 255, 0.85)',
  switchOn: 'rgba(255, 255, 255, 0.55)',
  switchOff: 'rgba(0, 0, 0, 0.25)',
};

const styles = StyleSheet.create({
  // Fond opaque autour du bandeau : les en-têtes de liste restent collés en haut au défilement.
  container: {
    height: SectionHeaderHeight,
    paddingTop: 3,
  },
  header: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    // Seul le haut est arrondi : le bandeau coiffe le contenu de la section
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    paddingLeft: 10,
    paddingRight: 8,
  },
  icon: {
    marginRight: 7,
  },
  title: {
    flexShrink: 1,
    color: SectionHeaderColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  count: {
    color: SectionHeaderColors.text,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    fontSize: 12,
    fontWeight: '700',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 1,
    marginLeft: 8,
  },
  spacer: {
    flex: 1,
  },
  chevron: {
    marginLeft: 4,
  },
  button: {
    width: 28,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    marginLeft: 6,
  },
});
