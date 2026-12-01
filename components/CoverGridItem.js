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

import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {CoverImage} from './CoverImage';
import {CommonStyles} from '../styles/CommonStyles';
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
}) {
  const {fontScale} = useWindowDimensions();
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
      <View style={coverStyle}>
        <CoverImage
          item={item}
          category={category}
          style={[styles.cover, coverStyle]}
        />
        {actions ? <View style={styles.coverActions}>{actions}</View> : null}
      </View>
      <Text
        style={[
          CommonStyles.defaultText,
          styles.title,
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
  return (
    <Text
      style={[CommonStyles.itemText, styles.detail, {height: GridDetailHeight * fontScale}, style]}
      numberOfLines={1}>
      {children}
    </Text>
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
  cover: {marginLeft: 0, marginRight: 0},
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
  },
  detail: {
    alignSelf: 'stretch',
    textAlign: 'left',
    fontSize: 12,
    lineHeight: GridDetailHeight,
  },
});
