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
import {RecentSearches} from '../components/RecentSearches';
import {SearchField} from '../components/SearchField';
import {SectionHeader} from '../components/SectionHeader';
import {SegmentedControl} from '../components/SegmentedControl';
import * as API from '../api/APIManager';
import CollectionManager from '../api/CollectionManager';
import {addRecentItem, addRecentSearch} from '../api/RecentSearches';
import SettingsManager from '../api/SettingsManager';
import {useConnectivity} from '../hooks/useConnectivity';
import {useCatalogue} from '../api/useCatalogue';
import {CommonStyles} from '../styles/CommonStyles';
import {CoverImage} from '../components/CoverImage';
import {CollectionGenreImages} from '../components/CollectionGenreBadge';
import * as Helpers from '../api/Helpers';
import {getMenuTheme, getProgressColor} from '../styles/MenuTheme';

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

// Collection genres of the results (the 'rayon' of the catalogue)
const genres = Object.entries(CollectionManager.CollectionGenres).map(
  ([key, [label]]) => ({key, label, rayon: key === '0' ? '' : label}),
);
const scopes = ['all', 'ser', 'alb', 'aut'];
const scopeLabels = ['Tout', 'Séries', 'Albums', 'Auteurs'];

// Choice of the collection genre of the results: one chip per genre, with
// its head as in the collection chooser
function GenreBar({selected, onSelect}) {
  const theme = getMenuTheme();
  return (
    <View style={styles.genreBar} accessibilityRole="radiogroup">
      {genres.map(({key, label}) => {
        const active = key === selected;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            accessibilityRole="radio"
            accessibilityState={{selected: active}}
            accessibilityLabel={'Collection : ' + label}
            style={({pressed}) => [
              styles.genreChip,
              {backgroundColor: active ? theme.activeBg : theme.chip},
              pressed && {opacity: 0.6},
            ]}>
            <Image
              source={CollectionGenreImages[key]}
              style={styles.genreHead}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.genreText,
                {color: active ? theme.accent : theme.text},
                active && styles.genreTextActive,
              ]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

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

// State of a result in the collection stored on the device: the album is
// owned, or the number of albums owned in the serie (with its total when the
// serie is in the collection)
function collectionState(kind, row) {
  if (kind === 'alb' && row.ID_SERIE) {
    return {
      owned:
        CollectionManager.getAlbumEditionsInCollection(row.id, row.ID_SERIE)
          .length > 0,
    };
  }
  if (kind === 'ser') {
    const serie = CollectionManager.getSerieInCollection(row.id);
    return {
      nbUserAlbums: CollectionManager.getNbOfUserAlbumsInSerie(row.id),
      nbAlbums: serie?.NB_ALBUM > 0 ? serie.NB_ALBUM : 0,
    };
  }
  return {};
}

// Owned albums of a serie, as in the collection list
function SerieProgress({nbUserAlbums, nbAlbums}) {
  const theme = getMenuTheme();
  const isComplete = nbAlbums > 0 && nbUserAlbums >= nbAlbums;
  const color = isComplete ? theme.success : theme.text;
  const progress = nbAlbums > 0 ? Math.min(1, nbUserAlbums / nbAlbums) : 0;
  return (
    <View style={styles.progress}>
      <View style={styles.progressLabel}>
        <Icon
          name="bookshelf"
          size={14}
          color={isComplete ? theme.success : theme.muted}
        />
        <Text style={[styles.progressText, {color: theme.muted}]}>
          <Text style={[styles.progressCount, {color}]}>
            {nbAlbums > 0 ? nbUserAlbums + ' / ' + nbAlbums : nbUserAlbums}
          </Text>{' '}
          {Helpers.pluralize(nbAlbums || nbUserAlbums, 'album')} dans ma
          collection
        </Text>
      </View>
      {nbAlbums > 0 ? (
        <View style={[styles.progressTrack, {backgroundColor: theme.chip}]}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.max(progress * 100, 3)}%`,
                backgroundColor: getProgressColor(progress),
              },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

// Result row, presented as the items of the collection: large cover, title,
// serie, tags, then the state of the result in the collection
function ResultRow({kind, item, isOpen, onPress}) {
  const theme = getMenuTheme();
  const isSeries = kind === 'ser';
  const chevron = (
    <Icon
      name={isOpen ? 'chevron-up' : isSeries ? 'chevron-down' : 'chevron-right'}
      size={22}
      color={isOpen ? theme.accent : theme.muted}
      style={styles.chevron}
    />
  );
  const rowStyle = ({pressed}) => [
    styles.row,
    (pressed || isOpen) && {backgroundColor: theme.chip},
  ];

  if (kind === 'aut') {
    return (
      <Pressable
        accessibilityRole="button"
        style={state => [rowStyle(state), styles.authorRow]}
        onPress={onPress}>
        <View style={[styles.avatar, {backgroundColor: theme.activeChip}]}>
          <Text style={[styles.avatarText, {color: theme.accent}]}>
            {(item.label || '?').trim().charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text
          style={[styles.title, styles.flex, {color: theme.text}]}
          numberOfLines={2}>
          {item.label || 'Sans titre'}
        </Text>
        {chevron}
      </Pressable>
    );
  }

  const {owned, nbUserAlbums, nbAlbums} = collectionState(kind, item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={isSeries ? {expanded: isOpen} : {}}
      style={rowStyle}
      onPress={onPress}>
      <CoverImage
        item={{IMG_COUV: item.cover || 'default.png'}}
        category={1}
        style={styles.resultCover}
      />
      <View style={styles.content}>
        <Text
          style={[styles.title, {color: theme.text}]}
          numberOfLines={2}
          textBreakStrategy="balanced">
          {item.label || 'Sans titre'}
        </Text>
        {!isSeries && item.subtitle ? (
          <Text
            style={[styles.subtitle, {color: theme.muted}]}
            numberOfLines={1}>
            {item.subtitle}
          </Text>
        ) : null}
        <View style={styles.tags}>
          {!isSeries && item.number > 0 ? (
            <Text
              style={[
                styles.tag,
                {backgroundColor: theme.chip, color: theme.text},
              ]}>
              Tome {item.number}
            </Text>
          ) : null}
          {isSeries && item.subtitle ? (
            <Text
              style={[
                styles.tag,
                {backgroundColor: theme.chip, color: theme.text},
              ]}
              numberOfLines={1}>
              {item.subtitle}
            </Text>
          ) : null}
          {owned ? (
            <View style={[styles.pill, {backgroundColor: theme.successBg}]}>
              <Icon name="check" size={14} color={theme.success} />
              <Text style={[styles.pillText, {color: theme.success}]}>
                Dans ma collection
              </Text>
            </View>
          ) : null}
        </View>
        {nbUserAlbums > 0 ? (
          <SerieProgress nbUserAlbums={nbUserAlbums} nbAlbums={nbAlbums} />
        ) : null}
      </View>
      {chevron}
    </Pressable>
  );
}

// 'onWiden' searches again in all the collection genres (shown when the
// search is filtered on one of them, params.rayon), 'onUse' is called when a
// result is pressed, 'header' is shown above the results
function CatalogueList({params, open, onWiden, onUse, header}) {
  const theme = getMenuTheme();
  const {page, busy, error, load} = useCatalogue(params);
  const [expanded, setExpanded] = useState(null);
  // The list is kept while the search is typed (no flicker): a new search
  // shows its results from the top, with no series expanded
  const list = useRef(null);
  useEffect(() => {
    setExpanded(null);
    list.current
      ?.getScrollResponder?.()
      ?.scrollTo?.({x: 0, y: 0, animated: false});
  }, [params]);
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
      ref={list}
      sections={sections}
      keyboardShouldPersistTaps="handled"
      stickySectionHeadersEnabled={false}
      keyExtractor={item => String(item.id)}
      extraData={expanded}
      ListHeaderComponent={
        <>
          {header}
          {params.rayon && params.q && sections.length ? (
            <View style={[styles.filterNotice, {backgroundColor: theme.chip}]}>
              <Icon name="filter-variant" size={16} color={theme.muted} />
              <Text
                style={[styles.noticeText, styles.flex, {color: theme.muted}]}>
                Filtré sur{' '}
                <Text style={[styles.noticeStrong, {color: theme.text}]}>
                  {params.rayon}
                </Text>
              </Text>
              <Pressable
                onPress={onWiden}
                hitSlop={8}
                accessibilityRole="button">
                <Text style={[styles.noticeAction, {color: theme.accent}]}>
                  Élargir à tous les rayons
                </Text>
              </Pressable>
            </View>
          ) : page?.sort === 'trending' && !params.q ? (
            <SectionHeader title="Séries qui font l’actu" icon="fire" />
          ) : !params.q && sections.length ? (
            // Separates the list from the recent searches
            <SectionHeader
              title={names[params.scope]}
              icon={icons[params.scope]}
            />
          ) : page?.approximate ? (
            <View style={styles.notice}>
              <Icon name="information-outline" size={16} color={theme.muted} />
              <Text style={[styles.noticeText, {color: theme.muted}]}>
                Résultats proches de votre recherche
              </Text>
            </View>
          ) : null}
        </>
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
      ItemSeparatorComponent={Helpers.renderSeparator}
      renderItem={({item, section: {kind}}) => {
        const isSeries = kind === 'ser';
        const isOpen = isSeries && expanded === item.id;
        return (
          <View>
            <ResultRow
              kind={kind}
              item={item}
              isOpen={isOpen}
              onPress={() => {
                Keyboard.dismiss();
                onUse?.();
                if (isSeries) {
                  setExpanded(isOpen ? null : item.id);
                } else {
                  open(kind, item);
                }
              }}
            />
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
        !busy && !error && params.rayon && page?.hasUnfilteredMatches ? (
          // Results exist in the other collection genres
          <View style={styles.empty}>
            <Icon name="magnify-close" size={40} color={theme.muted} />
            <Text style={[styles.emptyText, {color: theme.muted}]}>
              Aucun résultat dans {params.rayon}.
            </Text>
            <View style={styles.emptyAction}>
              <Button
                primary
                label="Rechercher dans tous les rayons"
                icon="magnify"
                onPress={onWiden}
              />
            </View>
          </View>
        ) : !busy && !error ? (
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
  const [genre, setGenre] = useState('0');
  const {isConnected: online} = useConnectivity();
  const focused = useIsFocused();
  const theme = getMenuTheme();
  const opening = useRef(null);
  const query = text.trim();
  // Discovery requires a specific type when there is no search query.
  const browseScope = scope === 'all' ? 'ser' : scope;
  const browse = useMemo(() => ({scope: browseScope}), [browseScope]);
  const rayon = genres.find(g => g.key === genre)?.rayon;
  const search = useMemo(
    () => (rayon ? {scope, q: query, rayon} : {scope, q: query}),
    [scope, query, rayon],
  );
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
          item = Helpers.toDict(
            CollectionManager.getFirstAlbumEditionOfSerieInCollection(item),
          );
        }
      }
      if (!controller.signal.aborted) {
        addRecentItem(kind, row);
        navigation.push(screen, kind === 'aut' ? {author: item} : {item});
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        Alert.alert('Ouverture de la fiche', e.message);
      }
    }
  }

  // The search is typed letter by letter: it is only kept once it is submitted
  // or one of its results is used
  const rememberSearch = () => addRecentSearch(query);

  // A search done again is not limited by the filters of the previous one
  const searchAgain = recentSearch => {
    Keyboard.dismiss();
    setScope('all');
    setGenre('0');
    setText(recentSearch);
    addRecentSearch(recentSearch);
  };

  if (!online) {
    return (
      <OfflineMessage
        title="Recherche indisponible hors connexion"
        navigation={navigation}
        onRetry={refresh}>
        {/* The codes scanned in the adding modes are added later */}
        <Pressable
          onPress={() => navigation.push('BarcodeScanner')}
          accessibilityRole="button"
          style={({pressed}) => [
            styles.offlineScan,
            pressed && styles.pressed,
          ]}>
          <Icon name="barcode-scan" size={18} color={theme.accent} />
          <Text style={[styles.offlineScanText, {color: theme.accent}]}>
            Scanner des codes-barres
          </Text>
        </Pressable>
        <Text style={[styles.offlineScanHint, {color: theme.muted}]}>
          Les albums scannés en mode J'ai ou Je veux seront ajoutés au retour du
          réseau
        </Text>
      </OfflineMessage>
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
          onSubmitEditing={rememberSearch}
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
          <GenreBar selected={genre} onSelect={setGenre} />
        </View>
      )}
      <View style={[styles.flex, !!query && styles.hidden]}>
        <CatalogueList
          key={JSON.stringify(browse)}
          params={browse}
          open={open}
          header={<RecentSearches onSearch={searchAgain} onOpen={open} />}
        />
      </View>
      {!!query && (
        <CatalogueList
          params={search}
          open={open}
          onWiden={() => setGenre('0')}
          onUse={rememberSearch}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  offlineScan: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  offlineScanText: {fontSize: 15, fontWeight: '600', marginLeft: 8},
  offlineScanHint: {fontSize: 13, textAlign: 'center', marginTop: -12},
  pressed: {opacity: 0.6},
  hidden: {display: 'none'},
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  typeBar: {paddingHorizontal: 8, paddingBottom: 6},
  genreBar: {flexDirection: 'row', gap: 6, marginTop: 6},
  genreChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 6,
  },
  genreHead: {width: 22, height: 22, marginRight: 4},
  genreText: {fontSize: 13, fontWeight: '500', flexShrink: 1},
  genreTextActive: {fontWeight: '700'},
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
  noticeStrong: {fontWeight: '700'},
  noticeAction: {fontSize: 13, fontWeight: '600', marginLeft: 8},
  filterNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 8,
    marginVertical: 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 10,
  },
  emptyAction: {marginTop: 16},
  // Same layout as the items of the collection (AlbumItem, SerieItem), with
  // a smaller cover so that more results are visible at once
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
  },
  resultCover: {
    width: 64,
    height: 87,
    marginLeft: 0,
    marginRight: 0,
    marginVertical: 6,
    borderRadius: 4,
  },
  authorRow: {
    minHeight: 64,
    gap: 12,
    paddingLeft: 12,
    paddingVertical: 8,
  },
  content: {
    flex: 1,
    overflow: 'hidden',
    marginLeft: 12,
    marginVertical: 6,
  },
  chevron: {marginHorizontal: 8},
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 6,
  },
  tag: {
    fontSize: 12,
    fontWeight: '500',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pillText: {fontSize: 12, fontWeight: '600', marginLeft: 4},
  progress: {marginTop: 8},
  progressLabel: {flexDirection: 'row', alignItems: 'center'},
  progressText: {fontSize: 12, marginLeft: 5, flexShrink: 1},
  progressCount: {fontSize: 13, fontWeight: '700'},
  progressTrack: {
    height: 5,
    borderRadius: 3,
    marginTop: 5,
    overflow: 'hidden',
  },
  progressFill: {height: '100%', borderRadius: 3},
  cover: {width: 40, height: 54, borderRadius: 4},
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {fontSize: 17, fontWeight: '700'},
  title: {fontSize: 16, fontWeight: '600'},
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
