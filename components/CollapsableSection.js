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
import {LayoutAnimation, View} from 'react-native';

import {SectionHeader} from './SectionHeader';

export function CollapsableSection({
  props,
  sectionName,
  icon,
  isCollapsed = false,
  style = null,
  collapsable = true,
  children,
  onCollapse = v => {},
  noAnimation = false,
  right, // element shown on the header
}) {
  const [collasped, setCollapsed] = useState(isCollapsed);

  const onCollapsePress = () => {
    if (collapsable) {
      if (!noAnimation) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      }
      // onCollapse receives the new state (not an updater function)
      const next = !collasped;
      setCollapsed(next);
      if (onCollapse) {
        onCollapse(next);
      }
    }
  };

  return (
    <View style={[{marginTop: 10}, style]}>
      <SectionHeader
        title={sectionName}
        icon={icon}
        right={right}
        onPress={collapsable ? onCollapsePress : undefined}
        collapsed={collapsable ? collasped : undefined}
      />
      {!collasped ? (
        <View style={{marginVertical: 5, marginHorizontal: 10}}>
          {children}
        </View>
      ) : null}
    </View>
  );
}
