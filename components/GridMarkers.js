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

// Compact, icon-only markers displayed over the covers in grid mode.

import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import {Icon} from './Icon';

export const GridMarkerSize = 28;
export const GridPillPadding = 1;
export const GridPillBorder = 1;

// The pill is always dark & translucent over the cover, so these colors
// do not depend on the light/dark theme.
export const GridColors = {
  off: 'rgba(255, 255, 255, 0.92)',
  own: '#5fd068',
  wish: '#ff6b6b',
  excluded: '#ff6b6b',
};

export function gridPillWidth(nbButtons) {
  return nbButtons * GridMarkerSize + 2 * (GridPillPadding + GridPillBorder);
}

export function GridMarkerPill({children}) {
  return <View style={styles.pill}>{children}</View>;
}

export function GridMarkerButton({
  icon,
  color,
  label,
  onPress,
  processing: isProcessing = false,
  // Toggled marker (undefined for a simple button): told to screen readers
  checked,
}) {
  // Callers may pass a bitmask value: native props require a real boolean.
  const processing = Boolean(isProcessing);
  const content = processing ? (
    <ActivityIndicator size="small" color={GridColors.off} />
  ) : (
    <Icon name={icon} size={20} color={color} />
  );
  if (!onPress) {
    // Status badge only
    return (
      <View
        style={styles.button}
        accessible
        accessibilityLabel={label}
        accessibilityState={
          checked === undefined ? undefined : {checked: Boolean(checked)}
        }>
        {content}
      </View>
    );
  }
  return (
    <TouchableOpacity
      style={styles.button}
      onPress={onPress}
      disabled={processing}
      hitSlop={4}
      accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
      accessibilityLabel={label}
      accessibilityState={{
        disabled: processing,
        busy: processing,
        ...(checked === undefined ? {} : {checked: Boolean(checked)}),
      }}>
      {content}
    </TouchableOpacity>
  );
}

export function GridMoreButton({onPress}) {
  return (
    <GridMarkerButton
      icon="MaterialIcons/more-horiz"
      color={GridColors.off}
      label="Plus d'actions"
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: GridPillPadding,
    borderRadius: GridMarkerSize / 2 + GridPillPadding + GridPillBorder,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    // Light outline so that the pill stands out on light or busy covers
    borderWidth: GridPillBorder,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  button: {
    width: GridMarkerSize,
    height: GridMarkerSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
