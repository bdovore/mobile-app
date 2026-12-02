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
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {CoverImage} from './CoverImage';
import {Icon} from './Icon';
import {CommonStyles} from '../styles/CommonStyles';
import {getMenuTheme, getProgressColor} from '../styles/MenuTheme';
import {
  CoverRatio,
  GridCardPadding,
  GridCardVerticalPadding,
  GridDetailHeight,
  GridTitleHeight,
  GridTitleMargin,
  getCoverWidth,
  getGridItemHeight,
} from './GridLayout';

// Kept for existing imports
export {getCoverWidth, getGridItemHeight};

export function CoverGridItem({
  item,
  width,
  category,
  title,
  onPress,
  onLongPress,
  children,
  actions,
  badge,
  badgeRight,
}) {
  const {fontScale} = useWindowDimensions();
  const theme = getMenuTheme();
  const coverWidth = getCoverWidth(width);
  const coverStyle = {width: coverWidth, height: coverWidth * CoverRatio};
  // Each detail line is a direct child (null children are ignored)
  const nbDetails = React.Children.toArray(children).length;
  const height = getGridItemHeight(width, nbDetails, fontScale);
  return (
    <TouchableOpacity
      style={[styles.card, {width, height}]}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}>
      <View style={[styles.coverContainer, coverStyle]}>
        <CoverImage
          item={item}
          category={category}
          style={[styles.cover, coverStyle]}
        />
        {badge ? <View style={styles.coverBadge}>{badge}</View> : null}
        {badgeRight ? (
          <View style={styles.coverBadgeRight}>{badgeRight}</View>
        ) : null}
        {actions ? <View style={styles.coverActions}>{actions}</View> : null}
      </View>
      <Text
        style={[
          styles.title,
          {color: theme.text},
          {height: GridTitleHeight * fontScale},
        ]}
        numberOfLines={1}
        ellipsizeMode="tail">
        {title}
      </Text>
      {children}
    </TouchableOpacity>
  );
}

export function CoverGridDetail({children, style}) {
  const {fontScale} = useWindowDimensions();
  const theme = getMenuTheme();
  return (
    <Text
      style={[
        CommonStyles.itemText,
        styles.detail,
        {color: theme.muted, height: GridDetailHeight * fontScale},
        style,
      ]}
      numberOfLines={1}>
      {children}
    </Text>
  );
}

// Detail line with the number of owned albums and a progress bar (same height as CoverGridDetail)
export function CoverGridProgress({owned, total}) {
  const {fontScale} = useWindowDimensions();
  const theme = getMenuTheme();
  const complete = total > 0 && owned >= total;
  const progress = total > 0 ? Math.min(1, owned / total) : 0;
  return (
    <View style={[styles.progress, {height: GridDetailHeight * fontScale}]}>
      <Icon
        name="bookshelf"
        size={13}
        color={complete ? theme.success : theme.muted}
      />
      <Text
        style={[
          styles.progressText,
          {color: complete ? theme.success : theme.text},
        ]}
        numberOfLines={1}>
        {owned} / {total}
      </Text>
      <View style={[styles.progressTrack, {backgroundColor: theme.chip}]}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${Math.max(progress * 100, 4)}%`,
              backgroundColor: getProgressColor(progress),
            },
          ]}
        />
      </View>
    </View>
  );
}

// Small pill displayed over the cover (e.g. the rating)
export function CoverGridBadge({icon, text, color, iconColor, children}) {
  return (
    <View style={styles.badge}>
      {icon ? <Icon name={icon} size={12} color={iconColor ?? color} /> : null}
      {text ? <Text style={[styles.badgeText, {color}]}>{text}</Text> : null}
      {children}
    </View>
  );
}

// Lays out a row of grid cells for lists without numColumns support (SectionList).
export function GridRow({items, width, renderCell}) {
  return (
    <View style={styles.row}>
      {items.map((item, index) => (
        <View key={index} style={{width}}>
          {renderCell(item, index)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    paddingHorizontal: GridCardPadding,
    paddingVertical: GridCardVerticalPadding,
    overflow: 'hidden',
  },
  coverContainer: {borderRadius: 8, overflow: 'hidden'},
  cover: {marginLeft: 0, marginRight: 0},
  coverBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
  },
  coverBadgeRight: {
    position: 'absolute',
    top: 4,
    right: 4,
  },
  coverActions: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    maxWidth: '100%',
  },
  row: {flexDirection: 'row'},
  title: {
    alignSelf: 'stretch',
    textAlign: 'left',
    marginTop: GridTitleMargin,
    lineHeight: GridTitleHeight,
    fontSize: 15,
    fontWeight: '600',
  },
  detail: {
    alignSelf: 'stretch',
    textAlign: 'left',
    fontSize: 12,
    lineHeight: GridDetailHeight,
  },
  progress: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
    marginRight: 6,
  },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 3,
  },
});
