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

import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Keyboard,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useIsFocused} from '@react-navigation/native';
import {Icon} from '../components/Icon';
import {IconButton} from '../components/IconButton';
import {OfflineMessage} from '../components/OfflineMessage';
import {SearchField} from '../components/SearchField';
import {SectionHeader} from '../components/SectionHeader';
import {SegmentedControl} from '../components/SegmentedControl';
import * as API from '../api/APIManager';
import {toDict} from '../api/Helpers';
import CollectionManager from '../api/CollectionManager';
import SettingsManager from '../api/SettingsManager';
import {useConnectivity} from '../hooks/useConnectivity';
import {useCatalogue} from '../api/useCatalogue';
import {CommonStyles} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';

const names = {ser: 'Séries', alb: 'Albums', aut: 'Auteurs'};
const icons = {
  ser: 'bookshelf',
  alb: 'book-open-variant',
  aut: 'account-outline',
};
const details = {
  ser: ['Serie', 'id_serie', 1],
  alb: ['Album', 'id_tome', 2],
  aut: ['Auteur', 'id_auteur', 2],
};
const scopes = ['all', 'ser', 'alb', 'aut'];
const scopeLabels = ['Tout', 'Séries', 'Albums', 'Auteurs'];

// Rounded pill button: neutral, or filled with the accent color ('primary')
function Button({label, icon, onPress, primary, disabled}) {
  const theme = getMenuTheme();
  const color = primary ? 'white' : theme.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{disabled}}
      style={({pressed}) => [
        styles.button,
        {backgroundColor: primary ? theme.accent : theme.chip},
        (pressed || disabled) && {opacity: 0.6},
      ]}>
      {icon ? <Icon name={icon} size={16} color={color} /> : null}
      <Text style={[styles.buttonText, {color}, icon && {marginLeft: 6}]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Cover({row, large}) {
  return (
    <Image
      resizeMode="cover"
      style={large ? styles.largeCover : styles.cover}
      source={{
        uri: API.getAlbumCoverURL({IMG_COUV: row.cover || 'default.png'}),
      }}
    />
  );
}

function SeriePreview({serie, open}) {
  const theme = getMenuTheme();
  const params = useMemo(() => ({scope: 'alb', serie: serie.id}), [serie.id]);
  const {page, busy, error, load} = useCatalogue(params);
  const group = page?.groups.alb;
  return (
    <View style={[styles.preview, {backgroundColor: theme.chip}]}>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        data={group?.rows || []}
        keyExtractor={row => String(row.id)}
        renderItem={({item}) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => open('alb', item)}
            style={styles.tile}>
            <Cover row={item} large />
            <Text
              style={[styles.tileText, {color: theme.text}]}
              numberOfLines={2}>
              {item.number ? (
                <Text style={styles.tileNumber}>
                  {'T' + item.number + ' · '}
                </Text>
              ) : (
                ''
              )}
              {item.label}
            </Text>
          </Pressable>
        )}
        ListFooterComponent={
          group?.more && !busy ? (
            <View style={styles.moreTomes}>
              <Button
                label="Plus de tomes"
                icon="chevron-right"
                onPress={() => load(group.rows.length)}
              />
            </View>
          ) : null
        }
      />
      {busy && (
        <ActivityIndicator color={theme.accent} style={styles.spinner} />
      )}
      <View style={styles.previewActions}>
        {!!error && (
          <Button
            label="Réessayer les tomes"
            icon="refresh"
            onPress={() => load(group?.rows.length || 0)}
          />
        )}
        <Button
          primary
          label="Voir la série"
          icon="bookshelf"
          onPress={() => open('ser', serie)}
        />
      </View>
    </View>
  );
}

function CatalogueList({params, open}) {
  const theme = getMenuTheme();
  const {page, busy, error, load} = useCatalogue(params);
  const [expanded, setExpanded] = useState(null);
  const sections = Object.entries(page?.groups || {})
    .filter(([, group]) => group.rows.length)
    .map(([kind, group]) => ({
      kind,
      data: group.rows,
      more: group.more,
      key: kind,
    }));

  return (
    <SectionList
      sections={sections}
      keyboardShouldPersistTaps="handled"
      stickySectionHeadersEnabled={false}
      keyExtractor={item => String(item.id)}
      extraData={expanded}
      ListHeaderComponent={
        page?.sort === 'trending' && !params.q ? (
          <SectionHeader title="Séries qui font l’actu" icon="fire" />
        ) : page?.approximate ? (
          <View style={styles.notice}>
            <Icon name="information-outline" size={16} color={theme.muted} />
            <Text style={[styles.noticeText, {color: theme.muted}]}>
              Résultats proches de votre recherche
            </Text>
          </View>
        ) : null
      }
      renderSectionHeader={({section}) =>
        params.scope === 'all' ? (
          <SectionHeader
            title={names[section.kind]}
            icon={icons[section.kind]}
            count={section.data.length + (section.more ? '+' : '')}
          />
        ) : null
      }
      renderItem={({item, section: {kind}}) => {
        const isSeries = kind === 'ser';
        const isOpen = isSeries && expanded === item.id;
        return (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={isSeries ? {expanded: isOpen} : {}}
              style={({pressed}) => [
                styles.row,
                {borderBottomColor: theme.separator},
                (pressed || isOpen) && {backgroundColor: theme.chip},
              ]}
              onPress={() => {
                Keyboard.dismiss();
                if (isSeries) {
                  setExpanded(isOpen ? null : item.id);
                } else {
                  open(kind, item);
                }
              }}>
              {kind !== 'aut' ? (
                <Cover row={item} />
              ) : (
                <View
                  style={[styles.avatar, {backgroundColor: theme.activeChip}]}>
                  <Text style={[styles.avatarText, {color: theme.accent}]}>
                    {(item.label || '?').trim().charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={styles.flex}>
                <Text style={[styles.title, {color: theme.text}]}>
                  {item.label || 'Sans titre'}
                </Text>
                {!!item.subtitle && (
                  <Text
                    style={[styles.subtitle, {color: theme.muted}]}
                    numberOfLines={1}>
                    {item.subtitle}
                    {item.number ? ' · T' + item.number : ''}
                  </Text>
                )}
              </View>
              <Icon
                name={
                  isOpen
                    ? 'chevron-up'
                    : isSeries
                    ? 'chevron-down'
                    : 'chevron-right'
                }
                size={22}
                color={isOpen ? theme.accent : theme.muted}
              />
            </Pressable>
            {isOpen && <SeriePreview serie={item} open={open} />}
          </View>
        );
      }}
      renderSectionFooter={({section}) =>
        section.more ? (
          <View style={styles.footerButton}>
            <Button
              disabled={busy}
              label={'Afficher plus · ' + names[section.kind]}
              icon="chevron-down"
              onPress={() => load(section.data.length, section.kind)}
            />
          </View>
        ) : null
      }
      ListEmptyComponent={
        !busy && !error ? (
          <View style={styles.empty}>
            <Icon name="magnify-close" size={40} color={theme.muted} />
            <Text style={[styles.emptyText, {color: theme.muted}]}>
              Aucun résultat.
            </Text>
          </View>
        ) : null
      }
      ListFooterComponent={
        <View style={styles.listFooter}>
          {busy && (
            <ActivityIndicator color={theme.accent} style={styles.spinner} />
          )}
          {!!error && (
            <Text
              accessibilityRole="alert"
              style={[styles.error, {color: theme.accent}]}>
              {error}
            </Text>
          )}
          {!!error && !page && (
            <Button label="Réessayer" icon="refresh" onPress={() => load()} />
          )}
          {!!params.q && !busy && !error && (
            <>
              <Text style={[styles.proposeText, {color: theme.muted}]}>
                Vous ne trouvez pas votre album ?
              </Text>
              <Button
                label="Proposer un ajout"
                icon="book-plus-outline"
                onPress={() => API.addProposition(params.q)}
              />
            </>
          )}
        </View>
      }
    />
  );
}

export default function SearchScreen({navigation}) {
  const [text, setText] = useState('');
  const [scope, setScope] = useState('all');
  const {isConnected: online} = useConnectivity();
  const focused = useIsFocused();
  const opening = useRef(null);
  const query = text.trim();
  // Discovery requires a specific type when there is no search query.
  const browseScope = scope === 'all' ? 'ser' : scope;
  const browse = useMemo(() => ({scope: browseScope}), [browseScope]);
  const search = useMemo(() => ({scope, q: query}), [scope, query]);
  const refresh = () => SettingsManager.getConnectionStatus();
  useEffect(() => {
    if (focused) {
      refresh();
    }
    return () => opening.current?.abort();
  }, [focused]);
  useEffect(() => {
    opening.current?.abort();
  }, [query, browse]);

  async function open(kind, row) {
    opening.current?.abort();
    const controller = new AbortController();
    opening.current = controller;
    const [screen, field, mode] = details[kind];
    try {
      let item = row.edition;
      if (!item) {
        const records = await API.catalogueRequest(
          screen,
          {[field]: row.id, mode},
          controller.signal,
        );
        item = records?.[0];
        if (!item) {
          throw new Error('Cette fiche est indisponible.');
        }
        if (kind === 'alb' && global.db) {
          item = toDict(
            CollectionManager.getFirstAlbumEditionOfSerieInCollection(item),
          );
        }
      }
      if (!controller.signal.aborted) {
        navigation.push(screen, kind === 'aut' ? {author: item} : {item});
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        Alert.alert('Ouverture de la fiche', e.message);
      }
    }
  }

  if (!online) {
    return (
      <OfflineMessage
        title="Recherche indisponible hors connexion"
        navigation={navigation}
        onRetry={refresh}
      />
    );
  }
  return (
    <View style={[styles.flex, CommonStyles.screenStyle]}>
      <View style={styles.toolbar}>
        <SearchField
          value={text}
          onChangeText={setText}
          placeholder="Titre, auteur ou ISBN…"
          accessibilityLabel="Rechercher dans le catalogue"
          maxLength={120}
        />
        <IconButton
          icon="barcode-scan"
          accessibilityLabel="Scanner un code-barres"
          onPress={() => navigation.push('BarcodeScanner')}
        />
      </View>
      {!!query && (
        <View style={styles.typeBar}>
          <SegmentedControl
            segments={scopeLabels}
            selectedIndex={scopes.indexOf(scope)}
            onPress={index => setScope(scopes[index])}
          />
        </View>
      )}
      <View style={[styles.flex, !!query && styles.hidden]}>
        <CatalogueList
          key={JSON.stringify(browse)}
          params={browse}
          open={open}
        />
      </View>
      {!!query && (
        <CatalogueList
          key={JSON.stringify(search)}
          params={search}
          open={open}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  hidden: {display: 'none'},
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  typeBar: {paddingHorizontal: 8, paddingBottom: 6},
  button: {
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    minHeight: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  buttonText: {fontSize: 14, fontWeight: '600'},
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  noticeText: {fontSize: 13, marginLeft: 6},
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cover: {width: 40, height: 54, borderRadius: 4},
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {fontSize: 17, fontWeight: '700'},
  title: {fontSize: 15, fontWeight: '600'},
  subtitle: {fontSize: 13, marginTop: 2},
  preview: {paddingVertical: 10, paddingLeft: 12},
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    paddingRight: 12,
  },
  tile: {width: 96, marginRight: 10},
  largeCover: {width: 96, height: 130, borderRadius: 6},
  tileText: {fontSize: 12, marginTop: 4},
  tileNumber: {fontWeight: '700'},
  moreTomes: {height: 130, justifyContent: 'center', paddingRight: 12},
  footerButton: {paddingVertical: 10},
  empty: {alignItems: 'center', paddingVertical: 40},
  emptyText: {fontSize: 14, marginTop: 8},
  listFooter: {paddingVertical: 16, alignItems: 'center'},
  spinner: {marginVertical: 12},
  error: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  proposeText: {fontSize: 13, marginBottom: 8},
});
