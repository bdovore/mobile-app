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

import React, {useRef, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {SegmentedControl} from './SegmentedControl';
import {Granularities, purchaseHistory} from '../api/PurchaseStats';
import * as Helpers from '../api/Helpers';

// Purchases and gifts: first two slots of the validated categorical palette
// (the light orange is below 3:1 on white: the legend, the totals above the
// columns and the detail of the selected period are the required relief)
const SeriesColors = {
  purchases: {light: '#257de0', dark: '#338ced'},
  gifts: {light: '#f47230', dark: '#e76624'},
};
const seriesColor = series =>
  SeriesColors[series][global.isDarkMode ? 'dark' : 'light'];

const GranularityKeys = Object.keys(Granularities);
const Measures = [
  {key: 'count', label: 'Nombre'},
  {key: 'cost', label: 'Coût'},
];

const ChartHeight = 170;
const LabelHeight = 52;
const MinColumnWidth = 22;
const SegmentGap = 2;
// Room on the left of the plot for the first diagonal label
const LabelOverflow = 24;

// 1 234,50 € (non-breaking spaces)
export function formatPrice(value) {
  const [units, cents] = value.toFixed(2).split('.');
  return (
    units.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + ',' + cents + '\u00a0€'
  );
}

// Short value for the axis and above the columns: 950, 1,7k, 14k
export function formatCompact(value) {
  if (value >= 9950) {
    return Math.round(value / 1000) + 'k';
  }
  if (value >= 1000) {
    return (value / 1000).toFixed(1).replace('.', ',') + 'k';
  }
  return String(Math.round(value));
}

// Rounded scale (1, 2 or 5 times a power of ten) giving about 4 grid lines,
// with some room above the highest column for its value label
function niceScale(max) {
  const raw = Math.max(max, 1) / 4;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map(f => f * power).find(v => v >= raw);
  return {step, top: Math.ceil((Math.max(max, 1) * 1.12) / step) * step};
}

// Detail of a period: albums purchased and received as gifts, with their cost
const detailOf = period => {
  const {purchases, gifts} = period;
  const parts = [
    Helpers.pluralWord(purchases.count, 'achat'),
    gifts.count + (gifts.count > 1 ? ' cadeaux' : ' cadeau'),
  ];
  return parts.join(' · ') + ' — ' + formatPrice(purchases.cost + gifts.cost);
};

// Evolution of the purchases of the collection, per week, month or year:
// stacked columns of the albums purchased and received as gifts, in number
// or cost. Pressing a column shows the detail of its period.
export function PurchaseChart({albums, theme}) {
  const [granularity, setGranularity] = useState('month');
  const [measure, setMeasure] = useState('count');
  const [selected, setSelected] = useState(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const scrollView = useRef(null);

  const periods = purchaseHistory(albums, granularity);
  const value = period => period.purchases[measure] + period.gifts[measure];
  const {step, top} = niceScale(Math.max(0, ...periods.map(value)));
  const ticks = Array.from(
    {length: Math.round(top / step) + 1},
    (_, i) => i * step,
  );
  const height = v => (v / top) * ChartHeight;
  // Last period by default
  const selectedIndex =
    selected !== null && selected < periods.length
      ? selected
      : periods.length - 1;
  const selectedPeriod = periods[selectedIndex];
  // Many years: the plot scrolls horizontally, the most recent ones visible
  const contentWidth = Math.max(
    plotWidth - LabelOverflow,
    periods.length * MinColumnWidth,
  );

  const total = periods.reduce(
    (sum, period) => ({
      count: sum.count + period.purchases.count + period.gifts.count,
      cost: sum.cost + period.purchases.cost + period.gifts.cost,
    }),
    {count: 0, cost: 0},
  );

  const segment = (series, v, isTop) =>
    v > 0 ? (
      <View
        style={[
          styles.segment,
          isTop && styles.segmentTop,
          {
            height: Math.max(height(v), 2),
            backgroundColor: seriesColor(series),
          },
        ]}
      />
    ) : null;

  return (
    <View>
      <SegmentedControl
        segments={GranularityKeys.map(key => Granularities[key].label)}
        selectedIndex={GranularityKeys.indexOf(granularity)}
        onPress={index => {
          setGranularity(GranularityKeys[index]);
          setSelected(null);
        }}
        style={styles.control}
      />
      <SegmentedControl
        segments={Measures.map(m => m.label)}
        selectedIndex={Measures.findIndex(m => m.key === measure)}
        onPress={index => setMeasure(Measures[index].key)}
        style={styles.control}
      />

      <View style={styles.chart}>
        {/* Y axis labels */}
        <View style={[styles.yAxis, {height: ChartHeight}]}>
          {ticks.map(tick => (
            <Text
              key={tick}
              style={[
                styles.yTick,
                {color: theme.muted, bottom: height(tick) - 7},
              ]}>
              {measure === 'cost' ? formatCompact(tick) : tick}
            </Text>
          ))}
        </View>
        <View
          style={styles.plotArea}
          onLayout={event => setPlotWidth(event.nativeEvent.layout.width)}>
          <ScrollView
            ref={scrollView}
            horizontal
            showsHorizontalScrollIndicator={false}
            onContentSizeChange={() =>
              scrollView.current?.scrollToEnd({animated: false})
            }>
            {/* Drawn once the width is known (else it would start scrolled) */}
            {plotWidth > 0 ? (
              <View
                style={{
                  width: contentWidth + LabelOverflow,
                  paddingLeft: LabelOverflow,
                }}>
                <View style={{height: ChartHeight}}>
                  {ticks.map(tick => (
                    <View
                      key={tick}
                      style={[
                        styles.gridLine,
                        {
                          left: -LabelOverflow,
                          bottom: height(tick),
                          backgroundColor:
                            tick === 0 ? theme.muted : theme.separator,
                        },
                      ]}
                    />
                  ))}
                  <View style={styles.columns}>
                    {periods.map((period, index) => {
                      const purchases = period.purchases[measure];
                      const gifts = period.gifts[measure];
                      return (
                        <Pressable
                          key={period.key}
                          onPress={() => setSelected(index)}
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: index === selectedIndex,
                          }}
                          accessibilityLabel={
                            period.longLabel + ' : ' + detailOf(period)
                          }
                          style={[
                            styles.column,
                            index === selectedIndex && {
                              backgroundColor: theme.chip,
                            },
                          ]}>
                          {purchases + gifts > 0 ? (
                            <Text
                              style={[styles.columnValue, {color: theme.text}]}
                              numberOfLines={1}>
                              {measure === 'cost'
                                ? formatCompact(purchases + gifts)
                                : purchases + gifts}
                            </Text>
                          ) : null}
                          {segment('gifts', gifts, true)}
                          {gifts > 0 && purchases > 0 ? (
                            <View style={{height: SegmentGap}} />
                          ) : null}
                          {segment('purchases', purchases, gifts === 0)}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                {/* X axis labels, written diagonally from the center of each column */}
                <View style={[styles.xLabels, {height: LabelHeight}]}>
                  {periods.map((period, index) => (
                    <View key={period.key} style={styles.xLabelCell}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.xLabel,
                          {color: theme.text},
                          index === selectedIndex && styles.xLabelSelected,
                        ]}>
                        {period.label}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>

      {/* Legend */}
      <View style={styles.legend}>
        {[
          ['purchases', 'Achats'],
          ['gifts', 'Cadeaux'],
        ].map(([series, label]) => (
          <View key={series} style={styles.legendItem}>
            <View
              style={[styles.swatch, {backgroundColor: seriesColor(series)}]}
            />
            <Text style={[styles.legendText, {color: theme.text}]}>
              {label}
            </Text>
          </View>
        ))}
      </View>

      {selectedPeriod ? (
        <View style={[styles.detail, {backgroundColor: theme.chip}]}>
          <Text style={[styles.detailTitle, {color: theme.text}]}>
            {selectedPeriod.longLabel.charAt(0).toUpperCase() +
              selectedPeriod.longLabel.slice(1)}
          </Text>
          <Text style={[styles.detailText, {color: theme.text}]}>
            {detailOf(selectedPeriod)}
          </Text>
        </View>
      ) : null}

      <Text style={[styles.caption, {color: theme.muted}]}>
        {'Sur la période : ' +
          Helpers.pluralWord(total.count, 'album') +
          ' · ' +
          formatPrice(total.cost)}
        {'\n'}
        Coût : prix saisi, ou prix constaté à défaut
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  control: {
    marginBottom: 8,
  },
  chart: {
    flexDirection: 'row',
    paddingTop: 8,
  },
  yAxis: {
    width: 30,
    marginRight: 4,
  },
  yTick: {
    position: 'absolute',
    right: 0,
    fontSize: 11,
  },
  plotArea: {
    flex: 1,
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth * 2,
  },
  columns: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  column: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  columnValue: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 3,
  },
  segment: {
    width: '62%',
  },
  segmentTop: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  xLabels: {
    flexDirection: 'row',
  },
  xLabelCell: {
    flex: 1,
  },
  xLabel: {
    position: 'absolute',
    top: 6,
    right: '50%',
    width: 80,
    textAlign: 'right',
    fontSize: 11,
    transformOrigin: 'top right',
    transform: [{rotate: '-45deg'}],
  },
  xLabelSelected: {
    fontWeight: '700',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
    marginRight: 6,
  },
  legendText: {
    fontSize: 13,
  },
  detail: {
    marginTop: 10,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  detailTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  detailText: {
    fontSize: 13,
    marginTop: 2,
  },
  caption: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
  },
});
