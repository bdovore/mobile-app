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

import React, {useEffect, useState, useRef} from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';

import {CommonStyles} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';
import {OfflineMessage} from '../components/OfflineMessage';
import {useConnectivity} from '../hooks/useConnectivity';
import {useRetryLater} from '../hooks/useRetryLater';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {CollapsableSection} from '../components/CollapsableSection';
import {LoadingIndicator} from '../components/LoadingIndicator';
import {SegmentedControl} from '../components/SegmentedControl';
import * as APIManager from '../api/APIManager';
import SettingsManager from '../api/SettingsManager';
import * as Helpers from '../api/Helpers';

// Number of entries displayed in the rankings
const RankingSize = 10;

// One hue per chart (validated categorical palette, light and dark steps).
// The orange, aqua and yellow light steps are below 3:1 on white: every bar is
// directly labeled with its name and value, which is the required relief.
const ChartColors = {
  genre: {light: '#257de0', dark: '#338ced'},
  auteur: {light: '#f47230', dark: '#e76624'},
  editeur: {light: '#00b894', dark: '#00a888'},
  note: {light: '#f2a600', dark: '#d28e05'},
};
const chartColor = chart =>
  ChartColors[chart][global.isDarkMode ? 'dark' : 'light'];

// The server values are strings (e.g. "21", "12.0")
const toNumber = value => parseFloat(value) || 0;

// Ranked horizontal bars: full name, bar proportional to the first value, value at the end
function RankingChart({items, color, theme, formatValue = v => String(v)}) {
  if (items.length === 0) {
    return (
      <Text style={[styles.empty, {color: theme.muted}]}>Aucune donnée</Text>
    );
  }
  const max = Math.max(...items.map(item => item.value), 1);
  return (
    <View style={styles.chart}>
      {items.map((item, index) => (
        <View key={index} style={styles.rankRow}>
          <Text style={[styles.rank, {color: theme.muted}]}>{index + 1}</Text>
          <View style={styles.rankContent}>
            <View style={styles.rankLabelRow}>
              <Text
                style={[styles.rankLabel, {color: theme.text}]}
                numberOfLines={1}>
                {item.label}
              </Text>
              <Text style={[styles.rankValue, {color: theme.text}]}>
                {formatValue(item.value)}
              </Text>
            </View>
            <View style={[styles.track, {backgroundColor: theme.chip}]}>
              <View
                style={[
                  styles.bar,
                  {
                    width: `${Math.max(2, (item.value / max) * 100)}%`,
                    backgroundColor: color,
                  },
                ]}
              />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

// Rounded scale (1, 2 or 5 times a power of ten) giving about 4 grid lines,
// with some room above the highest column for its value label
function niceScale(max) {
  const raw = Math.max(max, 1) / 4;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map(f => f * power).find(v => v >= raw);
  return {step, top: Math.ceil((Math.max(max, 1) * 1.12) / step) * step};
}

const ColumnChartHeight = 170;
const ColumnLabelHeight = 84;

// Column chart: y scale with light grid lines, value above each column and
// full names written diagonally below the axis
function ColumnChart({items, color, theme, formatValue = v => String(v)}) {
  if (items.length === 0) {
    return (
      <Text style={[styles.empty, {color: theme.muted}]}>Aucune donnée</Text>
    );
  }
  const {step, top} = niceScale(Math.max(...items.map(item => item.value)));
  const ticks = Array.from(
    {length: Math.round(top / step) + 1},
    (_, i) => i * step,
  );
  return (
    <View style={styles.chart}>
      <View style={{flexDirection: 'row'}}>
        {/* Y axis labels */}
        <View style={[styles.yAxis, {height: ColumnChartHeight}]}>
          {ticks.map(tick => (
            <Text
              key={tick}
              style={[
                styles.yTick,
                {
                  color: theme.muted,
                  bottom: (tick / top) * ColumnChartHeight - 7,
                },
              ]}>
              {tick}
            </Text>
          ))}
        </View>
        <View style={{flex: 1}}>
          {/* Plot: grid lines then columns */}
          <View style={{height: ColumnChartHeight}}>
            {ticks.map(tick => (
              <View
                key={tick}
                style={[
                  styles.gridLine,
                  {
                    bottom: (tick / top) * ColumnChartHeight,
                    backgroundColor: tick == 0 ? theme.muted : theme.separator,
                  },
                ]}
              />
            ))}
            <View style={styles.plotColumns}>
              {items.map((item, index) => (
                <View
                  key={index}
                  style={styles.plotColumn}
                  accessible
                  accessibilityLabel={`${item.label} : ${formatValue(
                    item.value,
                  )}`}>
                  <Text
                    style={[styles.columnValue, {color: theme.text}]}
                    numberOfLines={1}>
                    {formatValue(item.value)}
                  </Text>
                  <View
                    style={[
                      styles.columnBar,
                      {
                        width: '62%',
                        height: (item.value / top) * ColumnChartHeight,
                        backgroundColor: color,
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
          </View>
          {/* X axis labels, written diagonally from the center of each column */}
          <View style={[styles.xLabels, {height: ColumnLabelHeight}]}>
            {items.map((item, index) => (
              <View key={index} style={styles.xLabelCell}>
                <Text
                  numberOfLines={1}
                  style={[styles.xLabel, {color: theme.text}]}>
                  {item.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

// Distribution of the ratings: one column per rating, count above each column
function RatingChart({notes, color, theme}) {
  const max = Math.max(...notes.map(n => n.count), 1);
  const total = notes.reduce((sum, n) => sum + n.count, 0);
  return (
    <View style={styles.chart}>
      {total == 0 ? (
        <Text style={[styles.empty, {color: theme.muted}]}>
          Aucune note pour le moment
        </Text>
      ) : (
        <View style={styles.columns}>
          {notes.map(n => (
            <View
              key={n.note}
              style={styles.column}
              accessible
              accessibilityLabel={`Note ${n.note} : ${n.count}`}>
              <Text style={[styles.columnValue, {color: theme.text}]}>
                {n.count > 0 ? n.count : ' '}
              </Text>
              <View style={styles.columnTrack}>
                <View
                  style={[
                    styles.columnBar,
                    {
                      height: `${
                        n.count > 0 ? Math.max(4, (n.count / max) * 100) : 0
                      }%`,
                      backgroundColor: color,
                    },
                  ]}
                />
              </View>
              <View
                style={[styles.baseline, {backgroundColor: theme.separator}]}
              />
              <Text style={[styles.columnLabel, {color: theme.muted}]}>
                {n.note}
              </Text>
            </View>
          ))}
        </View>
      )}
      {total > 0 ? (
        <Text style={[styles.caption, {color: theme.muted}]}>
          {Helpers.pluralWord(total, 'album')}{' '}
          {Helpers.pluralize(total, 'noté')} · note sur 10
        </Text>
      ) : null}
    </View>
  );
}

function CollectionStatScreen({route, navigation}) {
  const [errortext, setErrortext] = useState('');
  const [dataGenre, setDataGenre] = useState(null);
  const [dataAuteur, setDataAuteur] = useState(null);
  const [dataEditeur, setDataEditeur] = useState(null);
  const [dataNote, setDataNote] = useState(null);

  const [graphMode, setGraphMode] = useState(!!global.statGraphMode);

  const theme = getMenuTheme();

  const onPresentationChanged = index => {
    setGraphMode(index === 1);
    Helpers.setAndSaveGlobal('statGraphMode', index === 1);
  };

  // Stable, calls the current fetchData (the effects below are created once)
  const fetchLatest = useLatestCallback(() => fetchData());

  useEffect(() => {
    fetchLatest();
    // Make sure data is refreshed when login/token changed
    const willFocusSubscription = navigation.addListener('focus', () => {
      fetchLatest();
    });
    return () => {
      willFocusSubscription();
    };
  }, [navigation, fetchLatest]);

  const {isConnected} = useConnectivity();
  const wasConnected = useRef(isConnected);

  // Fetch the data as soon as the connection is back
  useEffect(() => {
    if (isConnected && !wasConnected.current) {
      fetchLatest();
    }
    wasConnected.current = isConnected;
  }, [isConnected, fetchLatest]);

  const retryFetchLater = useRetryLater(() => fetchData());
  const fetchData = () => {
    if (global.isConnected) {
      if (global.verbose) {
        Helpers.showToast(
          false,
          'Téléchargement des informations utilisateur...',
        );
      }
      setErrortext('');
      fetchInfo();
    } else if (!dataGenre || dataGenre.length === 0) {
      if (global.verbose) {
        Helpers.showToast(
          false,
          "Will try to fetch user's info again in 2sec.",
        );
      }
      retryFetchLater();
    }
  };

  const fetchInfo = () => {
    APIManager.fetchCollectionStat('genre', {navigation}, result =>
      setDataGenre(
        toStatList(result).map(item => ({
          label: item.libelle,
          value: toNumber(item.nbtome),
        })),
      ),
    );
    APIManager.fetchCollectionStat('auteur', {navigation}, result =>
      setDataAuteur(
        toStatList(result).map(item => ({
          label: Helpers.reverseAuteurName(item.pseudo ?? ''),
          value: toNumber(item.score),
        })),
      ),
    );
    APIManager.fetchCollectionStat('editeur', {navigation}, result =>
      setDataEditeur(
        toStatList(result).map(item => ({
          label: item.nom,
          value: toNumber(item.nbtome),
        })),
      ),
    );
    APIManager.fetchCollectionStat('note', {navigation}, result =>
      setDataNote(toRatingDistribution(toStatList(result))),
    );
  };

  // On error, the items are not a list (e.g. an empty object)
  const toStatList = result => {
    if (result.error) {
      setErrortext(result.error);
    }
    return Array.isArray(result.items) ? result.items : [];
  };

  // The server returns the actual counts followed by zero entries for every rating
  // (with duplicates): the counts are summed per rating, for all ratings 1 to 10.
  const toRatingDistribution = items => {
    const counts = {};
    items.forEach(item => {
      const note = parseInt(item.note, 10);
      if (note > 0) {
        counts[note] = (counts[note] ?? 0) + toNumber(item.nbnotes);
      }
    });
    return Array.from({length: 10}, (_, i) => ({
      note: i + 1,
      count: counts[i + 1] ?? 0,
    }));
  };

  const ranking = data => data.slice(0, RankingSize);
  const Chart = graphMode ? ColumnChart : RankingChart;
  const formatScore = value =>
    Number.isInteger(value) ? String(value) : value.toFixed(1);

  const renderSection = (title, icon, data, render) => (
    <CollapsableSection sectionName={title} icon={icon} noAnimation={true}>
      {data ? render(data) : <LoadingIndicator />}
    </CollapsableSection>
  );

  return (
    <View style={CommonStyles.screenStyle}>
      {!isConnected ? (
        <OfflineMessage
          title="Statistiques indisponibles hors connexion"
          navigation={navigation}
          onRetry={() => SettingsManager.getConnectionStatus()}
        />
      ) : (
        <ScrollView
          style={[CommonStyles.screenStyle, {margin: 0}]}
          contentContainerStyle={{paddingBottom: 16}}>
          {errortext ? (
            <Text style={[CommonStyles.errorTextStyle, {margin: 10}]}>
              {errortext}
            </Text>
          ) : null}
          <View style={CommonStyles.toolbarStyle}>
            <SegmentedControl
              style={{flex: 1}}
              segments={['Liste', 'Graphe']}
              selectedIndex={graphMode ? 1 : 0}
              onPress={onPresentationChanged}
            />
          </View>
          {renderSection('Genres préférés', 'tag-outline', dataGenre, data => (
            <Chart
              items={ranking(data)}
              color={chartColor('genre')}
              theme={theme}
            />
          ))}
          {renderSection(
            'Auteurs préférés',
            'account-group-outline',
            dataAuteur,
            data => (
              <Chart
                items={ranking(data)}
                color={chartColor('auteur')}
                theme={theme}
                formatValue={formatScore}
              />
            ),
          )}
          {renderSection('Éditeurs', 'domain', dataEditeur, data => (
            <Chart
              items={ranking(data)}
              color={chartColor('editeur')}
              theme={theme}
            />
          ))}
          {renderSection('Mes notes', 'star-outline', dataNote, data => (
            <RatingChart
              notes={data}
              color={chartColor('note')}
              theme={theme}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: {
    paddingVertical: 4,
  },
  empty: {
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 16,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
  },
  rank: {
    width: 22,
    fontSize: 13,
    fontWeight: '700',
  },
  rankContent: {
    flex: 1,
  },
  rankLabelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  rankLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    marginRight: 8,
  },
  rankValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  track: {
    height: 8,
    borderRadius: 4,
    marginTop: 4,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 4,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 150,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
  },
  columnValue: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  columnTrack: {
    flex: 1,
    width: '62%',
    justifyContent: 'flex-end',
  },
  columnBar: {
    width: '100%',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  baseline: {
    alignSelf: 'stretch',
    height: StyleSheet.hairlineWidth * 2,
  },
  columnLabel: {
    fontSize: 12,
    marginTop: 4,
  },
  yAxis: {
    width: 26,
    marginRight: 4,
  },
  yTick: {
    position: 'absolute',
    right: 0,
    fontSize: 11,
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth * 2,
  },
  plotColumns: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  plotColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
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
    width: 110,
    textAlign: 'right',
    fontSize: 11,
    transformOrigin: 'top right',
    transform: [{rotate: '-45deg'}],
  },
  caption: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
  },
});

export default CollectionStatScreen;
