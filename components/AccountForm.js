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

import React, {useState} from 'react';
import {
  ActivityIndicator,
  Image,
  useWindowDimensions,
  Platform,
  Switch,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';
import {bdovored, bdovorlightred} from '../styles/CommonStyles';

const logo = require('../assets/logo_v2.png');
const heroBackground = require('../assets/bdo_fond.jpg');
const HERO_BACKGROUND_RATIO = 4096 / 2304;
// Part of the background image cropped at the top, so the logo stands over the
// sparser bottom part of the covers
const HERO_BACKGROUND_TOP_CROP = 0.35;
// Part of the hero height the background is lifted by, so its faded bottom
// stands behind the logo and tagline (a plain white fill matches it below)
const HERO_BACKGROUND_LIFT = 0.25;

// Size and place the hero background so it fills the hero, lifted from the
// bottom and cropped at the top
function heroBackgroundStyle({width, height}) {
  if (!width || !height) {
    return null;
  }
  const imageHeight = Math.max(
    height / (1 - HERO_BACKGROUND_TOP_CROP),
    width / HERO_BACKGROUND_RATIO,
  );
  const imageWidth = imageHeight * HERO_BACKGROUND_RATIO;
  return {
    width: imageWidth,
    height: imageHeight,
    left: (width - imageWidth) / 2,
    bottom: height * HERO_BACKGROUND_LIFT,
  };
}

function palette() {
  const dark = !!global.isDarkMode;
  return {
    dark,
    bg: dark ? '#141414' : '#f2f0ee',
    hero: dark ? '#c4b4a3' : '#f4ece4',
    card: dark ? '#222222' : '#ffffff',
    text: dark ? '#f5f5f5' : '#1a1a1a',
    muted: dark ? '#a8a8a8' : '#6b6b6b',
    inputBg: dark ? '#2c2c2c' : '#f5f3f1',
    inputBorder: dark ? '#3a3a3a' : '#e2ddd8',
    accent: dark ? bdovorlightred : bdovored,
    link: dark ? '#ff6b6b' : bdovored,
  };
}

export function AccountPage({
  title,
  subtitle,
  message,
  error,
  busy,
  children,
  onClose,
  showLogo = false,
}) {
  const c = palette();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const logoWidth = Math.min(width * 0.78, 340);
  const [heroSize, setHeroSize] = useState({width: 0, height: 0});
  const heroImageStyle = heroBackgroundStyle(heroSize);
  // The hero is light with both themes, but the page below it is not: once
  // scrolled under the status bar, a dark page needs light icons
  const [heroScrolled, setHeroScrolled] = useState(false);
  const onScroll = ({nativeEvent}) =>
    setHeroScrolled(
      heroSize.height > 0 &&
        nativeEvent.contentOffset.y > heroSize.height - insets.top,
    );
  return (
    <View style={[styles.flex, {backgroundColor: c.bg}]}>
      {showLogo ? (
        <StatusBar
          barStyle={c.dark && heroScrolled ? 'light-content' : 'dark-content'}
        />
      ) : null}
      {/* Scrolls the focused field above the virtual keyboard, also on
          Android 15+ where the window is no longer resized for it */}
      <KeyboardAwareScrollView
        style={styles.flex}
        bottomOffset={24}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}>
        {showLogo ? (
          <View
            onLayout={e => setHeroSize(e.nativeEvent.layout)}
            style={[
              styles.hero,
              {backgroundColor: c.hero, paddingTop: insets.top + 36},
            ]}>
            {heroImageStyle ? (
              // White layer + image faded together, so the white bottom of the
              // image blends seamlessly with the area below it
              <View
                pointerEvents="none"
                needsOffscreenAlphaCompositing
                style={styles.heroBackdrop}>
                <Image
                  source={heroBackground}
                  resizeMode="stretch"
                  style={[styles.heroImage, heroImageStyle]}
                  accessible={false}
                />
              </View>
            ) : null}
            <Image
              source={logo}
              style={{width: logoWidth, height: (logoWidth * 1074) / 2350}}
              resizeMode="contain"
              accessibilityRole="image"
              accessibilityLabel="BDovore"
            />
            <Text style={[styles.tagline, {color: bdovored}]}>
              Votre collection de BD, partout avec vous
            </Text>
          </View>
        ) : (
          <View style={{height: insets.top + 56}} />
        )}
        <View
          style={[
            styles.card,
            {backgroundColor: c.card},
            showLogo && styles.cardOverlap,
            !c.dark && styles.cardShadow,
          ]}>
          <View style={styles.titleRow}>
            <Text
              style={[styles.title, styles.titleText, {color: c.text}]}
              accessibilityRole="header">
              {title}
            </Text>
            {onClose ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Fermer"
                accessibilityState={{disabled: busy}}
                onPress={onClose}
                disabled={busy}
                hitSlop={12}
                style={[
                  styles.close,
                  {backgroundColor: c.dark ? '#333333' : '#efebe7'},
                ]}>
                <Ionicons name="close" size={22} color={c.text} />
              </TouchableOpacity>
            ) : null}
          </View>
          {subtitle ? (
            <Text style={[styles.subtitle, {color: c.muted}]}>{subtitle}</Text>
          ) : null}
          {message ? (
            <View style={[styles.banner, styles.infoBanner]}>
              <Ionicons
                name="information-circle"
                size={20}
                color="#2f7d4f"
                style={styles.bannerIcon}
              />
              <Text style={[styles.bannerText, {color: c.text}]}>
                {message}
              </Text>
            </View>
          ) : null}
          {error ? (
            <View
              style={[styles.banner, styles.errorBanner]}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite">
              <Ionicons
                name="alert-circle"
                size={20}
                color="#d93b3b"
                style={styles.bannerIcon}
              />
              <Text style={[styles.bannerText, {color: c.text}]}>{error}</Text>
            </View>
          ) : null}
          {/* Not collapsable: toggling busy must not flatten or unflatten
              native views (Fabric fails to mount when it happens in the same
              commit as the removal of the page, e.g. on logout) */}
          <View collapsable={false} pointerEvents={busy ? 'none' : 'auto'}>
            {children}
          </View>
          {busy ? (
            <ActivityIndicator
              style={styles.spinner}
              accessibilityLabel="Chargement"
              color={c.accent}
            />
          ) : null}
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

export function AccountField({
  label,
  value,
  onChangeText,
  password = false,
  keyboardType,
  maxLength,
  autoComplete,
  icon,
  ...props
}) {
  const c = palette();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={styles.field}>
      <Text style={[styles.label, {color: c.muted}]}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: c.inputBg,
            borderColor: focused ? c.accent : c.inputBorder,
          },
        ]}>
        {icon ? (
          <Ionicons
            name={icon}
            size={19}
            color={focused ? c.accent : c.muted}
            style={styles.inputIcon}
          />
        ) : null}
        <TextInput
          {...props}
          accessibilityLabel={label}
          style={[styles.input, {color: c.text}]}
          placeholderTextColor={c.muted}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          secureTextEntry={password && hidden}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={keyboardType}
          maxLength={maxLength}
          autoComplete={autoComplete}
        />
        {password ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              hidden ? 'Afficher le mot de passe' : 'Masquer le mot de passe'
            }
            onPress={() => setHidden(!hidden)}
            hitSlop={10}>
            <Ionicons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={c.muted}
            />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

export function AccountButton({
  title,
  onPress,
  secondary = false,
  link = false,
  prefix,
  align = 'center',
  small = false,
  icon,
  disabled = false,
}) {
  const c = palette();
  if (link) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{disabled}}
        onPress={onPress}
        disabled={disabled}
        hitSlop={8}
        style={[
          styles.link,
          {alignSelf: align === 'right' ? 'flex-end' : 'center'},
          disabled && styles.disabled,
        ]}>
        <Text style={[styles.linkText, {color: c.muted}]}>
          {prefix ? prefix + ' ' : ''}
          <Text style={[styles.linkStrong, {color: c.link}]}>{title}</Text>
        </Text>
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{disabled}}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      style={[
        styles.button,
        small && styles.smallButton,
        secondary
          ? [styles.secondary, {borderColor: c.inputBorder}]
          : {backgroundColor: bdovored},
        disabled && styles.disabled,
      ]}>
      {icon ? (
        <Ionicons
          name={icon}
          size={small ? 16 : 19}
          color={secondary ? c.text : '#ffffff'}
          style={styles.buttonIcon}
        />
      ) : null}
      <Text
        style={[
          styles.buttonText,
          small && styles.smallButtonText,
          {color: secondary ? c.text : '#ffffff'},
        ]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

export function AccountDivider() {
  const c = palette();
  return <View style={[styles.divider, {backgroundColor: c.inputBorder}]} />;
}

// Rounded group of settings rows, separated by hairlines
export function AccountSection({title, footer, children}) {
  const c = palette();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.section}>
      {title ? (
        <Text style={[styles.label, styles.sectionTitle, {color: c.muted}]}>
          {title}
        </Text>
      ) : null}
      <View style={[styles.sectionBody, {backgroundColor: c.inputBg}]}>
        {rows.map((row, index) => (
          <View
            key={row.key ?? index}
            style={
              index > 0 && [
                styles.sectionSeparator,
                {borderTopColor: c.inputBorder},
              ]
            }>
            {row}
          </View>
        ))}
      </View>
      {footer ? (
        <Text style={[styles.sectionFooter, {color: c.muted}]}>{footer}</Text>
      ) : null}
    </View>
  );
}

// Settings row: icon, label, then either a switch (value/onValueChange) or a
// chevron when the label is a link (onPress)
export function AccountRow({
  icon,
  label,
  onPress,
  value,
  onValueChange,
  disabled = false,
  destructive = false,
  children,
}) {
  const c = palette();
  const isSwitch = onValueChange !== undefined;
  const color = destructive ? c.link : c.text;
  return (
    // Not collapsable: the opacity of a disabled row would unflatten it (see
    // AccountPage)
    <View collapsable={false} style={[styles.row, disabled && styles.disabled]}>
      <View style={styles.rowMain}>
        {icon ? (
          <View
            style={[
              styles.rowIcon,
              {backgroundColor: destructive ? 'rgba(217,59,59,0.14)' : c.card},
            ]}>
            <Ionicons
              name={icon}
              size={18}
              color={destructive ? c.link : c.accent}
            />
          </View>
        ) : null}
        {isSwitch ? (
          <Text style={[styles.rowLabel, {color}]}>{label}</Text>
        ) : (
          <Text
            accessibilityRole="link"
            accessibilityState={{disabled}}
            disabled={disabled}
            onPress={onPress}
            suppressHighlighting
            style={[styles.rowLabel, styles.rowLink, {color}]}>
            {label}
          </Text>
        )}
        {isSwitch ? (
          <Switch
            accessibilityLabel={label}
            value={value}
            onValueChange={onValueChange}
            disabled={disabled}
            trackColor={{false: c.inputBorder, true: bdovored}}
            thumbColor={Platform.OS === 'android' ? '#ffffff' : undefined}
            ios_backgroundColor={c.inputBorder}
          />
        ) : (
          <Ionicons name="chevron-forward" size={18} color={c.muted} />
        )}
      </View>
      {children}
    </View>
  );
}

// Round badge with the first letter of the user name
export function AccountAvatar({name}) {
  const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <View style={styles.avatar} accessible={false}>
      <Text style={styles.avatarText}>{initial}</Text>
    </View>
  );
}

export const passwordHelp =
  'Au moins 6 caractères, au maximum 72 octets. Les espaces sont autorisés.';

const styles = StyleSheet.create({
  flex: {flex: 1},
  page: {paddingBottom: 40, alignItems: 'center'},
  hero: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingBottom: 56,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
  },
  // Same rendering as the former login screen: covers faded over the hero color
  // Rounded corners come from the hero's overflow clipping: radii on the
  // Image itself break resizeMode="cover" on Android
  heroBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#ffffff',
    opacity: 0.6,
  },
  heroImage: {position: 'absolute'},
  tagline: {marginTop: 6, fontSize: 15, fontWeight: '600', opacity: 0.85},
  card: {
    width: '100%',
    maxWidth: 480,
    paddingHorizontal: 22,
    paddingVertical: 24,
    borderRadius: 20,
    marginHorizontal: 16,
    alignSelf: 'center',
  },
  cardOverlap: {marginTop: -32, width: '92%'},
  cardShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: {width: 0, height: 6},
    elevation: 4,
  },
  title: {fontSize: 24, fontWeight: '700', marginBottom: 4},
  subtitle: {fontSize: 15, marginBottom: 20, lineHeight: 21},
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  infoBanner: {backgroundColor: 'rgba(47,125,79,0.14)'},
  errorBanner: {backgroundColor: 'rgba(217,59,59,0.14)'},
  bannerIcon: {marginRight: 8, marginTop: 1},
  bannerText: {flex: 1, fontSize: 14, lineHeight: 20},
  field: {marginBottom: 16},
  label: {
    marginBottom: 6,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  inputIcon: {marginRight: 10},
  input: {flex: 1, fontSize: 16, paddingVertical: 12},
  button: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginVertical: 6,
  },
  smallButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  smallButtonText: {fontSize: 14},
  buttonIcon: {marginRight: 8},
  secondary: {borderWidth: 1.5},
  buttonText: {fontWeight: '700', fontSize: 16},
  link: {paddingVertical: 8, marginVertical: 2},
  linkText: {fontSize: 15},
  linkStrong: {fontWeight: '700'},
  section: {marginBottom: 20},
  sectionTitle: {marginLeft: 4},
  sectionBody: {borderRadius: 14, overflow: 'hidden'},
  sectionSeparator: {borderTopWidth: StyleSheet.hairlineWidth * 2},
  sectionFooter: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
    marginHorizontal: 4,
  },
  row: {paddingHorizontal: 14},
  rowMain: {flexDirection: 'row', alignItems: 'center', minHeight: 54},
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowLabel: {flex: 1, fontSize: 16, marginRight: 10},
  rowLink: {paddingVertical: 16},
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: bdovored,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  avatarText: {color: '#ffffff', fontSize: 28, fontWeight: '700'},
  divider: {height: StyleSheet.hairlineWidth * 2, marginVertical: 14},
  spinner: {marginTop: 12},
  disabled: {opacity: 0.5},
  titleRow: {flexDirection: 'row', alignItems: 'flex-start'},
  titleText: {flex: 1},
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginLeft: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
