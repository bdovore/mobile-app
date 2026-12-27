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
import {Image, Pressable, StyleSheet, Switch, Text, View} from 'react-native';

import {DragArea} from './AnimatedModal';
import {useNavigationBarHeight} from './BetweenSystemBars';
import {BottomSheet} from './BottomSheet';
import {Icon} from './Icon';
import {CommonStyles} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';

// Feuille de menu : poignée, titre (et sous-titre) avec bouton de fermeture, puis le contenu.
export function MenuSheet({
  isVisible,
  visibleSetter,
  title,
  subtitle,
  style,
  modalProps,
  children,
}) {
  const theme = getMenuTheme();
  const close = () => visibleSetter?.(false);
  const paddingBottom = Math.max(28, useNavigationBarHeight() + 12);

  return (
    <BottomSheet
      isVisible={isVisible}
      visibleSetter={close}
      modalProps={modalProps}
      containerStyle={CommonStyles.bottomSheetContainerStyle}>
      <View
        testID="menu-sheet"
        style={[
          styles.sheet,
          {backgroundColor: theme.sheet, paddingBottom},
          style,
        ]}>
        <DragArea>
          <View style={[styles.notch, {backgroundColor: theme.separator}]} />

          {title ? (
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text
                  style={[styles.headerTitle, {color: theme.text}]}
                  numberOfLines={1}>
                  {title}
                </Text>
                {subtitle ? (
                  <Text
                    style={[styles.headerSubtitle, {color: theme.muted}]}
                    numberOfLines={2}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={close}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
                style={({pressed}) => [
                  styles.closeButton,
                  {backgroundColor: theme.chip},
                  pressed && {opacity: 0.6},
                ]}>
                <Icon name="close" size={18} color={theme.text} />
              </Pressable>
            </View>
          ) : null}
        </DragArea>

        {children}
      </View>
    </BottomSheet>
  );
}

// Titre de section en petites capitales, au-dessus d'une MenuCard.
export function MenuSectionTitle({title}) {
  const theme = getMenuTheme();
  return (
    <Text style={[styles.sectionTitle, {color: theme.muted}]}>
      {title.toUpperCase()}
    </Text>
  );
}

// Carte arrondie regroupant des lignes de menu.
export function MenuCard({style, children}) {
  const theme = getMenuTheme();
  return (
    <View
      style={[
        styles.card,
        {backgroundColor: theme.card, borderColor: theme.border},
        style,
      ]}>
      {children}
    </View>
  );
}

// Ligne de menu : pastille d'icône optionnelle, titre, sous-titre optionnel et élément à droite.
// 'icon' est un nom d'icône ou une image (require(...)).
// 'iconActive' colore seulement l'icône (ex. réglage activé), 'selected' surligne toute la ligne.
// 'roundIcon' place l'icône dans un disque plutôt qu'un carré arrondi.
export function MenuRow({
  icon,
  iconActive = false,
  roundIcon = false,
  title,
  subtitle,
  selected = false,
  onPress,
  right,
  isLast = false,
}) {
  const theme = getMenuTheme();
  const color = selected ? theme.accent : theme.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      android_ripple={{color: theme.pressed}}
      style={({pressed}) => [
        styles.row,
        {paddingLeft: icon ? 12 : 4},
        selected && {backgroundColor: theme.activeBg},
        pressed && !selected && {backgroundColor: theme.pressed},
      ]}>
      {icon ? (
        <View
          style={[
            styles.iconChip,
            roundIcon && styles.iconChipRound,
            {backgroundColor: selected ? theme.activeChip : theme.chip},
          ]}>
          {typeof icon === 'string' ? (
            <Icon
              name={icon}
              size={20}
              color={selected || iconActive ? theme.accent : theme.text}
            />
          ) : (
            <Image source={icon} style={styles.iconImage} />
          )}
        </View>
      ) : null}
      <View
        style={[
          styles.rowContent,
          !isLast && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: theme.separator,
          },
        ]}>
        <View style={styles.rowText}>
          <Text
            style={[
              styles.rowTitle,
              {color},
              selected && styles.rowTitleSelected,
            ]}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.rowSubtitle, {color: theme.muted}]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </Pressable>
  );
}

// Menu de choix unique : options [{ key, label, icon?, subtitle? }], l'option 'selectedKey' est cochée.
// 'roundIcons' place les icônes dans des disques. 'children' est affiché sous les options
// (ex. réglage complémentaire du choix).
export function OptionSheet({
  isVisible,
  visibleSetter,
  title,
  options,
  selectedKey,
  onSelect,
  modalProps,
  roundIcons = false,
  children,
}) {
  const theme = getMenuTheme();

  return (
    <MenuSheet
      isVisible={isVisible}
      visibleSetter={visibleSetter}
      title={title}
      modalProps={modalProps}>
      <MenuCard style={styles.optionCard}>
        {options.map((option, index) => {
          const selected = String(option.key) === String(selectedKey);
          return (
            <MenuRow
              key={option.key}
              icon={option.icon}
              roundIcon={roundIcons}
              title={option.label}
              subtitle={option.subtitle}
              selected={selected}
              isLast={index === options.length - 1}
              onPress={() => onSelect(option.key)}
              right={
                selected ? (
                  <Icon name="check" size={20} color={theme.accent} />
                ) : null
              }
            />
          );
        })}
      </MenuCard>
      {children}
    </MenuSheet>
  );
}

// Carte « Ordre inversé » d'un menu de tri : switch, avec l'ordre en cours en sous-titre.
// 'orders' : [ordre naturel, ordre inversé], chacun { label, icon }. Rien n'est affiché
// sans ordres (ex. mode de tri inconnu).
export function ReverseOrderCard({orders, reversed, onChange}) {
  const theme = getMenuTheme();
  const order = orders?.[reversed ? 1 : 0];
  if (!order) {
    return null;
  }
  return (
    <MenuCard style={styles.optionCard}>
      <MenuRow
        icon={order.icon}
        title="Ordre inversé"
        subtitle={order.label}
        isLast={true}
        onPress={() => onChange(!reversed)}
        right={
          <Switch
            accessibilityLabel="Ordre inversé"
            value={reversed}
            onValueChange={onChange}
            thumbColor="white"
            ios_backgroundColor={theme.switchOff}
            trackColor={{false: theme.switchOff, true: theme.accent}}
          />
        }
      />
    </MenuCard>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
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
  headerText: {
    flex: 1,
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 13,
    marginTop: 2,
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
  optionCard: {
    marginTop: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconChip: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconChipRound: {
    borderRadius: 17,
  },
  iconImage: {
    width: 28,
    height: 28,
  },
  rowContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
    minHeight: 54,
    paddingVertical: 10,
    paddingRight: 14,
  },
  rowText: {
    flex: 1,
    marginRight: 8,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  rowTitleSelected: {
    fontWeight: '700',
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
});
