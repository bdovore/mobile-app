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
// Fork & highly customized version of FaiChou's react-native-star-view component
// to display vector black stars instead of yellow bitmaps ones
// Code by Joachim Pouderoux, 2021

import React from 'react';
import {StyleSheet, View} from 'react-native';
import Icons from 'react-native-vector-icons/MaterialCommunityIcons';

const STAR_COUNT = 5;

// default total score is 5
// if score >= 3.3 and score < 3.8, draw half a star
// default length is 150, height is 30, color is black
class Star extends React.PureComponent {
  render() {
    const {score, totalScore, style, starColor} = this.props;
    const scale = totalScore / STAR_COUNT;
    let fullStarCount = ~~(score / scale);
    let halfStarCount = 0;
    let voidStarCount = STAR_COUNT - fullStarCount;
    const dif = score / scale - fullStarCount;
    if (dif >= 0 && dif < 0.3) {
    } else if (dif >= 0.3 && dif < 0.8) {
      halfStarCount = 1;
      voidStarCount--;
    } else if (dif >= 0.8) {
      fullStarCount++;
      voidStarCount--;
    }
    let flattenStyle = {};
    if (typeof style === 'number') {
      flattenStyle = StyleSheet.flatten([style]);
    } else {
      flattenStyle = style;
    }
    const starWidth = flattenStyle.width / STAR_COUNT || 30;
    const Star = ({source, color = starColor}) => (
      <Icons name={source} size={starWidth} color={color} style={Styles.icon} />
    );
    return (
      <View style={[Styles.container, style]}>
        {Array(fullStarCount)
          .fill()
          .map((e, i) => (
            <Star key={i.toString()} source={'star'} />
          ))}
        {Array(halfStarCount)
          .fill()
          .map((e, i) => (
            <Star key={i.toString()} source={'star-half-full'} />
          ))}
        {Array(voidStarCount)
          .fill()
          .map((e, i) => (
            <Star key={i.toString()} source={'star-outline'} />
          ))}
      </View>
    );
  }
}

const Styles = StyleSheet.create({
  container: {
    width: 150,
    height: 30,
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  star: {
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  icon: {
    textShadowColor: 'lightgrey',
    textShadowRadius: 3.0,
    textShadowOffset: {width: 1.5, height: 0.5},
  },
});

Star.defaultProps = {
  totalScore: 5,
  style: {
    width: 150,
    height: 30,
  },
  starColor: 'black',
};

export default Star;
