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
import {Alert, View} from 'react-native';
import Toast from 'react-native-toast-message';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {CommonStyles} from '../styles/CommonStyles';

export function toDict(item) {
  if (!item) {
    return item;
  }
  let object = {};
  let keys = Object.getOwnPropertyDescriptors(item);
  if (typeof item.objectSchema === 'function') {
    keys = item.objectSchema().properties;
  }
  for (const key in keys) {
    if (key !== '_id') {
      object[key] = item[key];
    }
  }
  return object;
}

export function isValid(item) {
  if (!item) {
    return false;
  }
  return typeof item.isValid === 'function' ? item.isValid() : true;
}

// Replaces the characters of a string at the given index (the String
// prototype is not extended)
function replaceAt(text, index, replacement) {
  return (
    text.substring(0, index) +
    replacement +
    text.substring(index + replacement.length)
  );
}

export function lowerCaseNoAccentuatedChars(str) {
  // The titles are optional in the database
  return (str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function renderSeparator(style = null) {
  return <View style={[CommonStyles.separatorStyle, style]} />;
}

export function plural(nb) {
  return nb > 1 ? 's' : '';
}

export function pluralize(nb, word) {
  return word
    .split(' ')
    .map(w => w + plural(nb))
    .join(' ');
  //return word + plural(nb);
}

export function pluralWord(nb, word) {
  return nb + ' ' + pluralize(nb, word);
}

export function setAndSaveGlobal(name, value) {
  global[name] = value;
  // Set while the saved settings are loading: the new value must not be
  // overwritten by the stored one (see SettingsManager)
  if (global.settingsLoaded === false) {
    global.globalsSetWhileLoading?.add(name);
  }
  if (value === null || value === undefined) {
    AsyncStorage.removeItem(name).catch(error => {});
    return;
  }
  if (typeof value === 'boolean') {
    AsyncStorage.setItem(name, value ? '1' : '0').catch(error => {});
  } else {
    AsyncStorage.setItem(name, String(value)).catch(error => {});
  }
}

// Public identifier of a user, used in the links to the public pages of
// the collection and the wishlist (computed from the user id when the
// server did not provide it)
export function getPublicUserId(userId) {
  return userId ? userId * 1209 + 951 : null;
}

export function getLoggedUserid() {
  return (
    global.currentUser?.public_id ?? getPublicUserId(global.collectionOwnerId)
  );
}

export function checkConnection() {
  if (!global.isConnected) {
    return false;
  }
  if (global.localTimestamp != global.serverTimestamp) {
    Alert.alert(
      'Collection désynchronisée',
      "Veuillez synchroniser votre collection dans la section 'Ma collection' avant de la modifier.",
    );
    return false;
  }
  return true;
}

// Like checkConnection, and tells why the change is not possible when the app
// is offline (the desynchronized collection already shows an alert)
export function checkConnectionToEdit(
  message = 'La collection ne peut pas être modifiée hors connexion.',
) {
  if (checkConnection()) {
    return true;
  }
  if (!global.isConnected) {
    showToast(true, 'Connexion nécessaire', message, 2500);
  }
  return false;
}

// Called once the local collection is in sync with the server, as it was at
// 'timestamp'
export function saveTimestamp(timestamp = global.serverTimestamp) {
  setAndSaveGlobal('localTimestamp', timestamp);
  setAndSaveGlobal('lastSyncDate', new Date().toISOString());
}

// Returns the timestamp of a 'YYYY-MM-DD[ HH:MM:SS]' date field, or NaN if
// missing/invalid. With several fields, the first one filled is used.
function getDateFieldTime(item, field) {
  const fields = Array.isArray(field) ? field : [field];
  const value = item ? fields.map(f => item[f]).find(v => v) : null;
  if (!value || typeof value !== 'string') {
    return NaN;
  }
  return new Date(
    value.length > 10 ? replaceAt(value, 10, 'T') : value,
  ).getTime();
}

// Sorts by descending date (ascending if reversed); items without a valid date
// are put at the end
export function sortByDate(data, field = 'DATE_AJOUT', reversed = false) {
  data.sort(function (item1, item2) {
    const time1 = getDateFieldTime(item1, field);
    const time2 = getDateFieldTime(item2, field);
    const valid1 = !isNaN(time1);
    const valid2 = !isNaN(time2);
    if (!valid1 || !valid2) {
      return (valid1 ? 0 : 1) - (valid2 ? 0 : 1);
    }
    return reversed ? time1 - time2 : time2 - time1;
  });
  return data;
}

// Sorts by descending rating (ascending if reversed); items without rating are
// put at the end. Ratings may be numbers or strings (ex: average '3.8').
export function sortByUserRating(data, field = 'USER_NOTE', reversed = false) {
  data.sort(function (item1, item2) {
    const rating1 = (item1 && parseFloat(item1[field])) || 0;
    const rating2 = (item2 && parseFloat(item2[field])) || 0;
    if (!rating1 || !rating2) {
      return (rating1 ? 0 : 1) - (rating2 ? 0 : 1);
    }
    return reversed ? rating1 - rating2 : rating2 - rating1;
  });
  return data;
}

// Returns a copy of the albums sorted by serie (Z to A if reversed), then by
// volume number and title within a serie (always in ascending order)
export function sliceSortAlbumsBySerie(data, reversed = false) {
  const volume = album => {
    const num = parseFloat(album.NUM_TOME);
    return isNaN(num) ? Infinity : num;
  };
  // Read the fields once, not at each comparison
  const entries = Array.from(data ?? [])
    .filter(isValid)
    .map(album => ({
      album,
      serie: album.NOM_SERIE,
      serieKey: titleSortKey(album.NOM_SERIE),
      volume: volume(album),
      title: album.TITRE_TOME,
    }));
  entries.sort((entry1, entry2) => {
    const order = compareTitleKeys(
      entry1.serieKey,
      entry2.serieKey,
      entry1.serie,
      entry2.serie,
    );
    if (order !== 0) {
      return reversed ? -order : order;
    }
    if (entry1.volume !== entry2.volume) {
      return entry1.volume < entry2.volume ? -1 : 1;
    }
    return compareNames(entry1.title, entry2.title);
  });
  return entries.map(entry => entry.album);
}

// Sorts the albums by title, then by series and volume for the same titles.
// The albums without title go to the end, whatever the order.
export function sliceSortAlbumsByTitle(data, reversed = false) {
  const valid = Array.from(data ?? []).filter(isValid);
  const bySerie = sliceSortAlbumsBySerie(valid);
  const rank = new Map(bySerie.map((album, index) => [album, index]));
  const entries = bySerie.map(album => {
    const title = (album.TITRE_TOME ?? '').trim();
    return {album, title, key: titleSortKey(title)};
  });
  entries.sort((entry1, entry2) => {
    if (!entry1.title || !entry2.title) {
      if (entry1.title || entry2.title) {
        return entry1.title ? -1 : 1;
      }
    } else {
      const order = compareTitleKeys(
        entry1.key,
        entry2.key,
        entry1.title,
        entry2.title,
      );
      if (order !== 0) {
        return reversed ? -order : order;
      }
    }
    return rank.get(entry1.album) - rank.get(entry2.album);
  });
  return entries.map(entry => entry.album);
}

// Albums deleted from the database meanwhile (e.g. removed from the wishlist
// from a list row) are skipped: reading their fields would throw.
export function filterAlbumsWithSearchKeywords(albums, keywords = '') {
  if (keywords === '' || !albums) {
    return albums;
  }
  const kw = lowerCaseNoAccentuatedChars(keywords);
  return albums.filter(
    album =>
      isValid(album) &&
      (lowerCaseNoAccentuatedChars(album.TITRE_TOME).includes(kw) ||
        lowerCaseNoAccentuatedChars(album.NOM_SERIE).includes(kw)),
  );
}

export function filterSeriesWithSearchKeywords(series, keywords = '') {
  if (keywords === '' || !series) {
    return series;
  }
  const kw = lowerCaseNoAccentuatedChars(keywords);
  return series.filter(
    serie =>
      isValid(serie) &&
      lowerCaseNoAccentuatedChars(serie.NOM_SERIE).includes(kw),
  );
}

// Current date and time, in local time, as given by the server
// ('YYYY-MM-DD HH:MM:SS')
export function getNowDateString() {
  const now = new Date(Date.now());
  const pad = value => String(value).padStart(2, '0');
  return (
    now.getFullYear() +
    '-' +
    pad(now.getMonth() + 1) +
    '-' +
    pad(now.getDate()) +
    ' ' +
    pad(now.getHours()) +
    ':' +
    pad(now.getMinutes()) +
    ':' +
    pad(now.getSeconds())
  );
}

export function sliceSortByDate(data, field = 'DATE_AJOUT', reversed = false) {
  return sortByDate(data.slice(), field, reversed);
}

export function sliceSortByUserRating(
  data,
  field = 'USER_NOTE',
  reversed = false,
) {
  return sortByUserRating(data.slice(), field, reversed);
}

export function sortByAscendingValue(data, field = 'NUM_TOME') {
  data.sort(function (item1, item2) {
    return item1[field] - item2[field];
  });
  return data;
}

// Compares names regardless of case and accents, numbers in natural order
// ('Tome 2' before 'Tome 10'). The collator is created once: much faster than
// localeCompare with options on large collections.
let nameCollator = null;
export function compareNames(name1, name2) {
  if (!nameCollator) {
    nameCollator =
      typeof Intl !== 'undefined' && Intl.Collator
        ? new Intl.Collator('fr', {sensitivity: 'base', numeric: true})
        : {
            compare: (a, b) => {
              const s1 = lowerCaseNoAccentuatedChars(a);
              const s2 = lowerCaseNoAccentuatedChars(b);
              return s1 < s2 ? -1 : s1 > s2 ? 1 : 0;
            },
          };
  }
  return nameCollator.compare(name1 ?? '', name2 ?? '');
}

// Leading signs ignored by the sort ('(As) comics', '« Les… »'…)
const LEADING_SIGNS = /^[\s"'«»“”‘’„(\[{¿¡.,;:…–—-]+/;
// Leading articles ignored by the sort, as on the website (see
// sql_nom_sans_article): 'Les Tuniques bleues' is sorted at T, 'L'Incal' at I
const LEADING_ARTICLE =
  /^(?:(?:le|la|les|un|une|des|du|au|aux|the)\s+|[ld]['’]\s*)/i;

// Sort key of a title or of a name of serie: without its leading signs and
// article (when something remains)
export function titleSortKey(title) {
  const text = String(title ?? '').trim();
  const withoutSigns = text.replace(LEADING_SIGNS, '') || text;
  return withoutSigns.replace(LEADING_ARTICLE, '') || withoutSigns;
}

// Compares two sort keys of titles (see titleSortKey), then the full titles
// for the same keys ('Le pirate' and 'Pirate' always in the same order)
export function compareTitleKeys(key1, key2, title1, title2) {
  return compareNames(key1, key2) || compareNames(title1, title2);
}

// Compares titles regardless of their leading article (see titleSortKey)
export function compareTitles(title1, title2) {
  return compareTitleKeys(
    titleSortKey(title1),
    titleSortKey(title2),
    title1,
    title2,
  );
}

// Sort criteria of the series of the collection: album field of the criterion
// and whether its most recent value is used (instead of the most frequent one)
export const SerieSortCriteria = {
  0: null, // Title
  1: {field: 'scpseudo'}, // Scenarist
  2: {field: 'depseudo'}, // Artist
  3: {field: 'NOM_EDITEUR'}, // Publisher
  4: {field: 'DATE_AJOUT', mostRecent: true}, // Last addition in the collection
  5: {field: 'nb_album', fromSerie: true, numeric: true}, // Missing albums (series to complete)
};

// Value of a field for each serie (ID_SERIE => value) among the given albums:
// the most recent one (dates), or else the most frequent one. Empty values and
// placeholders (ex: '<n&b>') are skipped; ties are broken alphabetically.
export function getSeriesAlbumValues(albums, field, mostRecent = false) {
  const counts = new Map(); // ID_SERIE => Map(value => count)
  const values = new Map();
  for (const album of albums ?? []) {
    if (!isValid(album)) {
      continue;
    }
    const value = album[field];
    if (!value || typeof value !== 'string' || /<.*>/.test(value)) {
      continue;
    }
    const idSerie = parseInt(album.ID_SERIE, 10);
    if (mostRecent) {
      const current = values.get(idSerie);
      // Dates are 'YYYY-MM-DD HH:MM:SS' strings: they compare as strings
      if (current === undefined || value > current) {
        values.set(idSerie, value);
      }
    } else {
      let serieCounts = counts.get(idSerie);
      if (!serieCounts) {
        serieCounts = new Map();
        counts.set(idSerie, serieCounts);
      }
      serieCounts.set(value, (serieCounts.get(value) ?? 0) + 1);
    }
  }
  counts.forEach((serieCounts, idSerie) => {
    let best = null;
    let bestCount = 0;
    serieCounts.forEach((count, value) => {
      if (
        count > bestCount ||
        (count === bestCount && compareNames(value, best) < 0)
      ) {
        best = value;
        bestCount = count;
      }
    });
    values.set(idSerie, best);
  });
  return values;
}

// Values of the sort criterion of the series (ID_SERIE => value), taken from
// the albums of the collection, or from the series themselves for a criterion
// of the series (ex: number of missing albums). Null when sorted by title (see
// SerieSortCriteria).
export function getSerieSortValues(albums, mode = 0, series = null) {
  const criterion = SerieSortCriteria[parseInt(mode, 10)] ?? null;
  if (!criterion) {
    return null;
  }
  if (criterion.fromSerie) {
    const values = new Map();
    for (const serie of series ?? []) {
      const value = isValid(serie) ? parseFloat(serie[criterion.field]) : NaN;
      if (!isNaN(value)) {
        values.set(parseInt(serie.ID_SERIE, 10), value);
      }
    }
    return values;
  }
  return getSeriesAlbumValues(albums, criterion.field, criterion.mostRecent);
}

// Value of the sort criterion of a serie as displayed in the lists ('' if none,
// or for a criterion of the serie: it is already displayed)
export function getSerieSortLabel(values, serie, mode = 0) {
  const criterion = SerieSortCriteria[parseInt(mode, 10)] ?? null;
  if (criterion?.fromSerie) {
    return '';
  }
  const value =
    values && criterion && serie
      ? values.get(parseInt(serie.ID_SERIE, 10))
      : '';
  if (!value) {
    return '';
  }
  return criterion.mostRecent ? dateToString(value) : value;
}

// Returns a sorted copy of the series according to the sort mode, the values
// of its criterion being given by getSerieSortValues. Names are in ascending
// order, dates and numbers in descending order (most recent / greatest first),
// unless reversed.
// Series without value are always put at the end, and series with the same
// value are sorted by title.
export function sliceSortSeries(
  series,
  mode = 0,
  values = null,
  reversed = false,
) {
  const criterion = SerieSortCriteria[parseInt(mode, 10)] ?? null;
  const direction = reversed ? -1 : 1;
  // Read the names and values once, not at each comparison
  const entries = Array.from(series ?? [])
    .filter(isValid)
    .map(serie => ({
      serie,
      name: serie.NOM_SERIE,
      key: titleSortKey(serie.NOM_SERIE),
      value:
        criterion && values
          ? values.get(parseInt(serie.ID_SERIE, 10))
          : undefined,
    }));
  const byTitle = (entry1, entry2) =>
    compareTitleKeys(entry1.key, entry2.key, entry1.name, entry2.name);
  if (!criterion || !values) {
    return entries
      .sort((entry1, entry2) => direction * byTitle(entry1, entry2))
      .map(entry => entry.serie);
  }
  entries.sort((entry1, entry2) => {
    const valid1 = entry1.value !== undefined;
    const valid2 = entry2.value !== undefined;
    if (!valid1 || !valid2) {
      if (valid1 !== valid2) {
        return valid1 ? -1 : 1;
      }
    } else if (entry1.value !== entry2.value) {
      if (criterion.mostRecent || criterion.numeric) {
        return direction * (entry1.value > entry2.value ? -1 : 1);
      }
      const order = compareNames(entry1.value, entry2.value);
      if (order !== 0) {
        return direction * order;
      }
    }
    return byTitle(entry1, entry2);
  });
  return entries.map(entry => entry.serie);
}

export function stripNewsByOrigin(data, origine) {
  return data.filter(item => item.ORIGINE == origine);
}

export function getAlbumUID(album) {
  // 009633-062007: ID_TOME*1000000 + ID_EDITION
  return album
    ? parseInt(album.ID_TOME, 10) * 1000000 + parseInt(album.ID_EDITION, 10)
    : 0;
}

export function removeHTMLTags(text) {
  if (text) {
    text = text.replace(/<!-(.*)-->/g, '');
    text = text.replace(/<br>/gi, '\n');
    text = text.replace(/<\/p>/gi, '\n');
    text = text.replace(/<a.*href="(.*?)".*>(.*?)<\/a>/gi, '$2');
    text = text.replace(/<(?:.|\s)*?>/g, '');
    text = text.replace(/&nbsp;/g, ' ');
    text = text.replace(/&amp;/g, '&');
    text = text.replace(/&quot;/g, '"');
    text = text.replace(/&lt;/g, '<');
    text = text.replace(/&gt;/g, '>');
    text = text.replace(/&.*?;/gi, ' '); // catch any other "&...;" special chars
    text = text.replace(/[\s]*$/, ''); // remove trailing carriage returns
    text = text.replace(/^[\s]*/, ''); // remove leading carriage returns
    text = text.replace(/\n /, '\n');
    text = text.replace(/\n\s\n*/g, '\n'); // remove multiple returns occurences
    text = text.replace(/so[uo]rce:/, 'Source :'); // remove trailing carriage returns
    text = text.replace(/ +/gi, ' '); // remove multiple spaces occurences
    text = text.replace(/\n /gi, '\n'); // remove space after carriage return
  }
  return text;
}

export function getAuthors(albums) {
  let albs = albums;
  if (!Array.isArray(albums)) {
    albs = new Array(albums);
  }
  let dessinateurs = [];
  let scenaristes = [];
  let coloristes = [];
  albs.forEach(album => {
    dessinateurs.push({name: album.depseudo, id: album.ID_DESSIN, hits: 1});
    scenaristes.push({name: album.scpseudo, id: album.ID_SCENAR, hits: 1});
    coloristes.push({name: album.copseudo, id: album.ID_COLOR, hits: 1});
  });

  let auteursArray = dessinateurs.concat(scenaristes).concat(coloristes);
  // Sort author by number of contributions in the serie
  auteursArray.filter((item, pos, self) => {
    item.hits = self.filter(it => it.id == item.id).length;
  });
  auteursArray = auteursArray.filter(
    (item, pos, self) => self.findIndex(it => it.id == item.id) == pos,
  );
  auteursArray = auteursArray.sort((a, b) => b.hits - a.hits);

  // Remove useless entries
  auteursArray = auteursArray.filter(
    item => item.name != null && !item.name.match(/<.*>/),
  );
  // Remove duplicated entries
  auteursArray = auteursArray.filter(
    (item, pos, self) => self.findIndex(it => it.id == item.id) == pos,
  );

  return auteursArray;
}

// Authors of an album grouped by role. Roles sharing exactly the same authors
// are merged (ex: 'Scénario & dessin'). Unknown authors ('Indéterminé') are
// skipped, so that the role is not displayed at all.
// Returns [{ label, authors: [{ name, id }] }]
export function getAlbumAuthorsByRole(album) {
  const roles = [
    [
      'scenario',
      'Scénario',
      [
        ['scpseudo', 'ID_SCENAR'],
        ['scapseudo', 'ID_SCENAR_ALT'],
      ],
    ],
    [
      'dessin',
      'Dessin',
      [
        ['depseudo', 'ID_DESSIN'],
        ['deapseudo', 'ID_DESSIN_ALT'],
      ],
    ],
    [
      'couleurs',
      'Couleurs',
      [
        ['copseudo', 'ID_COLOR'],
        ['coapseudo', 'ID_COLOR_ALT'],
      ],
    ],
  ];
  const groups = [];
  roles.forEach(([role, label, fields]) => {
    const authors = fields
      .map(([name, id]) => ({name: album[name], id: album[id]}))
      .filter(
        a =>
          a.name &&
          !a.name.match(/<.*>/) &&
          a.name !== 'Aucun' &&
          !a.name.startsWith('Indéterminé'),
      )
      .filter((a, pos, self) => self.findIndex(it => it.name == a.name) == pos);
    if (authors.length === 0) {
      return;
    }
    const key = authors.map(a => a.name).join('|');
    const group = groups.find(g => g.key == key);
    if (group) {
      group.labels.push(label.toLowerCase());
      group.roles.push(role);
    } else {
      groups.push({key, labels: [label], roles: [role], authors});
    }
  });
  // 'Scénario', 'Scénario & dessin', 'Scénario, dessin & couleurs'
  const joinLabels = labels =>
    labels.length > 1
      ? labels.slice(0, -1).join(', ') + ' & ' + labels[labels.length - 1]
      : labels[0];
  return groups.map(({labels, roles: groupRoles, authors}) => ({
    label: joinLabels(labels),
    roles: groupRoles,
    authors,
  }));
}

// Placeholder author names that must not be displayed as links
export function isPlaceholderAuthor(name) {
  return !name || name === 'Collectif' || name.startsWith('Indéterminé');
}

export function noteToString(rate) {
  if (rate <= 1.0) {
    return 'Très mauvais';
  }
  if (rate <= 2.0) {
    return 'Mauvais';
  }
  if (rate <= 3.0) {
    return 'Moyen';
  }
  if (rate <= 4.0) {
    return 'Très bon';
  }
  if (rate <= 5.0) {
    return 'Excellent';
  }
}

// Open the screen of the first item fetched from the server, or tell that it
// is unavailable (e.g. a serie deleted meanwhile): the screens cannot be
// opened without their item.
export function openFetchedItem(
  navigation,
  screen,
  result,
  param = 'item',
  otherParams = {},
) {
  const item = result?.items?.[0];
  if (!result?.error && item) {
    navigation.push(screen, {[param]: item, ...otherParams});
    return true;
  }
  showToast(true, 'Cette fiche est indisponible.', result?.error || '');
  return false;
}

export function reverseAuteurName(name) {
  const names = (name ?? '').split(', ');
  return names.length >= 2 ? names[1] + ' ' + names[0] : names[0];
}

export function capitalize(str) {
  return str ? str[0].toUpperCase() + str.substring(1).toLowerCase() : str;
}

export function capitalizedWords(str) {
  return str
    ? str
        .split(' ')
        .map(word => capitalize(word))
        .join(' ')
    : str;
}

export function isAlbumBW(album) {
  return album.copseudo === '<n&b>';
}

export function convertDate(date) {
  //return new Date(date).toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }); // not supported on react
  return date.split('-').reverse().join('/');
}

export function getAlbumName(album) {
  let title = album.TITRE_TOME ?? '';
  let tome = album.NUM_TOME;
  if (tome > 0) {
    title = title.replace(/(.*), Tome (\d)+/, '$1');
    title = 'T' + album.NUM_TOME + (title ? ' - ' + title : '');
  }
  return title;
}

// Title alone, for a sheet giving the serie and the volume beside
export function getAlbumTitle(album) {
  const title = (album.TITRE_TOME ?? '').trim();
  return (
    (album.NUM_TOME > 0 ? title.replace(/(.*), Tome \d+/, '$1') : title) ||
    getAlbumName(album) ||
    album.NOM_SERIE ||
    ''
  );
}

export function getAlbumCopyright(album) {
  return album.NOM_EDITEUR + ' / ' + reverseAuteurName(album.depseudo);
}

export function getDateParutionAlbum(album) {
  return formatParutionDate(album.DTE_PARUTION || album.DATE_PARUTION_EDITION);
}

// Publication date 'YYYY-MM-DD' as displayed, without the day or the month
// when they are probably unknown ('' if none)
export function formatParutionDate(isoDate) {
  let date = isoDate ? convertDate(isoDate) : '';
  if (date.startsWith('01/01/')) {
    // if date is on January 1st, it should means we don't have exact date, skip day and month
    date = date.substring(6);
  }
  if (date.startsWith('01/')) {
    // if day is 01, it might mean we don't have the exact day, so skip it to be safe
    date = date.substring(3);
  }
  return date;
}

export function dateToString(date) {
  return convertDate(date.substring(0, 10));
}

// Convert a 'AAAA-MM-JJ[...]' string to a local Date object (today if invalid)
export function isoToDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m
    ? new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10))
    : new Date();
}

// Convert a local Date object to a 'AAAA-MM-JJ' string
export function dateToISO(date) {
  return (
    date.getFullYear() +
    '-' +
    String(date.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(date.getDate()).padStart(2, '0')
  );
}

// Convert a price stored by the server ('12.50') to a display string ('12,50'). Empty if no price.
export function priceToString(price) {
  const value = parseFloat(price);
  if (!price || isNaN(value) || value <= 0) {
    return '';
  }
  return value.toFixed(2).replace('.', ',');
}

// Convert a user entered price ('12,5 €') to the server format ('12.50').
// Returns '' for an empty price and null if the input is invalid.
export function parsePrice(text) {
  const str = (text ?? '').replace(/[\s€]/g, '').replace(',', '.');
  if (str === '') {
    return '';
  }
  if (!/^\d+(\.\d{0,2})?$/.test(str)) {
    return null;
  }
  const value = parseFloat(str);
  return value > 0 ? value.toFixed(2) : '';
}

export function showToast(
  isError,
  text1,
  text2 = '',
  visibilityTime = 1000,
  position = 'bottom',
) {
  // The toast only displays a string (an Error object would be dropped)
  if (text2 instanceof Error) {
    text2 = text2.message;
  } else if (text2 != null && typeof text2 !== 'string') {
    text2 = String(text2);
  }
  Toast.show({
    visibilityTime,
    autoHide: true,
    position,
    type: isError ? 'error' : 'success',
    text1,
    text2,
  });
}

export function safeScrollToOffset(flatList, options) {
  if (flatList && flatList.current && flatList.current.scrollToOffset) {
    flatList.current.scrollToOffset(options);
  }
}
