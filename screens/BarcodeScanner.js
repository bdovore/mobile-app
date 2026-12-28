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

import React, {useCallback, useEffect, useState, useRef} from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCodeScanner,
} from 'react-native-vision-camera';
import {useIsFocused} from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CollectionManager from '../api/CollectionManager';
import {getMenuTheme} from '../styles/MenuTheme';
import {Icon} from '../components/Icon';
import {GridColors} from '../components/GridMarkers';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import {
  addPendingScan,
  getPendingScans,
  loadPendingScans,
  removePendingScan,
  scheduleProcessing,
  subscribeToPendingScans,
} from '../api/PendingScans';
import {useConnectivity} from '../hooks/useConnectivity';
import {AppToast} from '../components/UndoToast';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';

const options = {
  enableVibrateFallback: true,
  ignoreAndroidSystemSettings: false,
};

// Seuls les EAN identifient un album.
const EAN_CODE_TYPES = ['ean-13', 'ean-8'];

// Sur Android, le décodeur de codes 1D de ML Kit (Google Play Services) plante en natif
// (SIGABRT « Check failed: recognition_options.HasBarcodeFormat(CODE_128) ») quand il
// détecte dans l'image un code 1D d'un format non demandé, par exemple l'étiquette CODE_128
// d'une bibliothèque. On demande donc tous les formats 1D et on ne garde que les EAN.
const SCANNED_CODE_TYPES = [
  ...EAN_CODE_TYPES,
  'upc-a',
  'upc-e',
  'code-128',
  'code-39',
  'code-93',
  'codabar',
  'itf',
];

// Modes of the scanner: open the album sheet, or add the albums scanned to
// the collection or to the wishlist (e.g. in a shop). The last one is kept.
export const SCANNER_MODES = [
  {key: 'search', label: 'Rechercher', icon: 'magnify'},
  {key: 'collection', label: "J'ai", icon: 'check'},
  {key: 'wishlist', label: 'Je veux', icon: 'heart-outline'},
];
export const SCANNER_MODE_KEY = 'barcodeScannerMode';

// Color of the adding modes: the ones of the markers of the albums
const modeColor = mode =>
  mode === 'collection'
    ? GridColors.own
    : mode === 'wishlist'
    ? GridColors.wish
    : 'white';

// A code is used once read REQUIRED_READS times among the last RECENT_READS
// reads, all within CONFIRMATION_DELAY ms. The camera misreads often a blurred
// or slanted barcode, and a misreading may be the valid code of another album,
// even read twice in a row: a majority of the recent reads avoids it.
export const REQUIRED_READS = 4;
export const RECENT_READS = 6;
export const CONFIRMATION_DELAY = 2000;

// Given the recent reads ([{code, time}], oldest first), tells if the code
// read now is confirmed, and gives the reads to keep for the next one
export function confirmRead(reads, code, now) {
  const recent = [...(reads ?? []), {code, time: now}]
    .slice(-RECENT_READS)
    .filter(read => now - read.time <= CONFIRMATION_DELAY);
  if (recent.filter(read => read.code === code).length >= REQUIRED_READS) {
    return {confirmed: true, reads: []};
  }
  return {confirmed: false, reads: recent};
}

function BarcodeScanner({route, navigation}) {
  const [mode, setMode] = useState('search');
  const [lastEan, setLastEan] = useState('');
  const isFocused = useIsFocused();
  const isScanning = useRef(false);
  // The scanner is shown, whatever the render calling it: false once left
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = isFocused;
    return () => {
      isShown.current = false;
    };
  }, [isFocused]);
  // Recent codes read and not yet confirmed (see confirmRead)
  const recentReads = useRef([]);
  const [loading, setLoading] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  // Albums added during this session, the last one first:
  // [{uid, ean, name, album, target, wasWished, removing}], target being
  // 'collection' or 'wishlist'. The codes scanned without connection are
  // listed too, with 'pendingId' (and no album) until they are processed.
  const [addedAlbums, setAddedAlbums] = useState([]);
  const [showAddedAlbums, setShowAddedAlbums] = useState(false);
  // Album scanned in an adding mode and already owned: its copy in the
  // collection, shown with its details until the next scan
  const [ownedAlbum, setOwnedAlbum] = useState(null);
  const [showPropositionButton, setShowPropositionButton] = useState(false);
  const [lastScannedEan, setLastScannedEan] = useState('');
  const {isConnected} = useConnectivity();
  const [hasPermission, setHasPermission] = useState(null);
  // The camera access was asked and refused: the system no longer shows its
  // dialog (always on iOS), the access must be given in the settings
  const [permissionRefused, setPermissionRefused] = useState(false);

  // FIX 1 - Écran noir : délai d'activation + état "caméra prête"
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  // UIDs of the albums being added (waiting for the server answer)
  const addingAlbums = useRef(new Set());

  const device = useCameraDevice('back');

  // The mode used last time
  useEffect(() => {
    AsyncStorage.getItem(SCANNER_MODE_KEY)
      .then(saved => {
        if (SCANNER_MODES.some(m => m.key === saved)) {
          setMode(saved);
        }
      })
      .catch(() => {});
  }, []);

  // Stable: only uses the camera API and state setters
  const syncCameraPermission = useCallback(async (requestIfNeeded = false) => {
    let status = await Promise.resolve(Camera.getCameraPermissionStatus());
    if (status !== 'granted' && requestIfNeeded) {
      status = await Promise.resolve(Camera.requestCameraPermission());
      setPermissionRefused(status !== 'granted');
    }
    const granted = status === 'granted';
    setHasPermission(granted);
    return granted;
  }, []);

  // ──────────────────────────────────────────────
  // FIX 2 - Permission : re-check à chaque focus
  // Remplace l'ancien useEffect([], []) qui ne checkait qu'au mount.
  // Sur Android 16 (Pixel 6+), les one-time permissions sont révoquées
  // silencieusement quand l'app perd le foreground. Il faut donc
  // re-vérifier à chaque retour sur cet écran.
  // ──────────────────────────────────────────────
  useEffect(() => {
    if (!isFocused) {
      return;
    }

    const checkPermission = async () => {
      await syncCameraPermission(true);
    };

    checkPermission();
  }, [isFocused, syncCameraPermission]);

  // ──────────────────────────────────────────────
  // FIX 2 bis - Re-check permission au retour foreground
  // Couvre le cas lock/unlock et switch app sur Android 16.
  // ──────────────────────────────────────────────
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active' && isFocused) {
        syncCameraPermission(false);
      }
    });
    return () => subscription.remove();
  }, [isFocused, syncCameraPermission]);

  // ──────────────────────────────────────────────
  // FIX 1 - Activation caméra avec délai
  // Sur certains Android (LineageOS, Pixel récents), le HAL caméra
  // met 100-400ms à s'initialiser. Sans ce délai, le composant
  // Camera est monté mais le flux vidéo n'est pas encore prêt
  // → écran noir.
  // ──────────────────────────────────────────────
  useEffect(() => {
    if (isFocused && hasPermission) {
      const timer = setTimeout(() => setCameraActive(true), 200);
      return () => clearTimeout(timer);
    } else {
      setCameraActive(false);
      setCameraReady(false);
    }
  }, [isFocused, hasPermission]);

  // Reset du verrou de scan au focus
  useEffect(() => {
    const sub = navigation.addListener('focus', () => {
      isScanning.current = false;
    });
    return sub;
  }, [navigation]);

  const albumNameOf = album => {
    const albumName = Helpers.getAlbumName(album);
    return (
      albumName + (albumName != album.NOM_SERIE ? ' / ' + album.NOM_SERIE : '')
    );
  };

  // Adds the album to the collection or to the wishlist (target). It is
  // reported as added once the server has confirmed it (an error is shown by
  // the CollectionManager otherwise). Until then it is not added again if it
  // is scanned again.
  // Row of the list of the session for a code waiting for the connection
  const pendingRow = scan => ({
    uid: 'pending-' + scan.id,
    pendingId: scan.id,
    ean: scan.ean,
    name: 'Code ' + scan.ean,
    target: scan.target,
  });

  // The codes still waiting (scanned before, even in a previous session) are
  // listed, and replaced by their album once processed
  useEffect(() => {
    loadPendingScans().then(() =>
      setAddedAlbums(albums => [
        ...albums,
        ...getPendingScans()
          .reverse()
          .filter(scan => !albums.some(row => row.pendingId === scan.id))
          .map(pendingRow),
      ]),
    );
    return subscribeToPendingScans(event => {
      if (event.type !== 'processed') {
        return;
      }
      const {scan, status, album, wasWished} = event;
      setAddedAlbums(albums =>
        status === 'added'
          ? albums.map(row =>
              row.pendingId === scan.id
                ? {
                    uid: Helpers.getAlbumUID(album),
                    ean: scan.ean,
                    name: albumNameOf(album),
                    album,
                    target: scan.target,
                    wasWished,
                  }
                : row,
            )
          : albums.filter(row => row.pendingId !== scan.id),
      );
    });
  }, []);

  // Back in the scanner with the connection: the codes waiting are processed
  useEffect(() => {
    if (isConnected) {
      scheduleProcessing(1000);
    }
  }, [isConnected]);

  const addAlbum = (album, ean, target) => {
    const albumName = albumNameOf(album);
    const albumUID = Helpers.getAlbumUID(album);
    if (addingAlbums.current.has(albumUID)) {
      return;
    }
    const owned = CollectionManager.getAlbumInCollection(album);
    setOwnedAlbum(
      owned ? {album: Helpers.toDict(owned), name: albumName} : null,
    );
    if (owned) {
      ReactNativeHapticFeedback.trigger('notificationWarning', options);
      return;
    }
    if (target === 'wishlist' && CollectionManager.isAlbumInWishlist(album)) {
      Helpers.showToast(false, 'Album déjà dans votre wishlist', albumName);
      return;
    }
    // Another edition of this album may be owned: worth knowing in a shop
    const otherEditionOwned =
      target === 'wishlist' &&
      CollectionManager.getAlbumEditionsInCollection(
        album.ID_TOME,
        album.ID_SERIE,
      ).length > 0;
    // Added to the collection, it is removed from the wishlist: it is put
    // back there if the add is undone
    const wasWished =
      target === 'collection' && CollectionManager.isAlbumInWishlist(album);
    const onAdded = addResult => {
      addingAlbums.current.delete(albumUID);
      if (addResult.error) {
        // The same code can be scanned again
        setLastEan(current => (current === ean ? '' : current));
        return;
      }
      if (target === 'wishlist') {
        Helpers.showToast(
          false,
          otherEditionOwned
            ? 'Ajouté à la wishlist (vous avez une autre édition)'
            : 'Nouvel album ajouté à la wishlist',
          albumName,
        );
      } else {
        Helpers.showToast(
          false,
          'Nouvel album ajouté à la collection',
          albumName,
        );
      }
      setAddedAlbums(albums => [
        {uid: albumUID, ean, name: albumName, album, target, wasWished},
        ...albums.filter(added => added.uid !== albumUID),
      ]);
    };
    addingAlbums.current.add(albumUID);
    if (target === 'wishlist') {
      CollectionManager.addAlbumToWishlist(album, onAdded);
    } else {
      CollectionManager.addAlbumToCollection(album, onAdded);
    }
  };

  // The search failed, which does not mean that the album does not exist
  const showSearchError = error => {
    Helpers.showToast(true, 'Recherche impossible', String(error), 5000);
    ReactNativeHapticFeedback.trigger('notificationError', options);
  };

  const searchAndAddAlbumWithEAN = (ean, target) => {
    if (lastEan === ean) {
      setTimeout(() => {
        isScanning.current = false;
      }, 2000);
      return;
    }

    setLastEan(ean);
    setLoading(true);
    let params = ean.length > 10 ? {EAN: ean} : {ISBN: ean};
    APIManager.fetchAlbum(result => {
      if (result.error == '' && result.items.length > 0) {
        addAlbum(result.items[0], ean, target);
      } else if (
        result.error === APIManager.NETWORK_ERROR ||
        (result.error && !global.isConnected)
      ) {
        // The connection was lost: the code is added later
        setLastEan('');
        addLater(ean, target);
      } else if (result.error) {
        // The album may exist: the same code can be scanned again
        setLastEan('');
        showSearchError(result.error);
      } else {
        setLastEan('');
        Helpers.showToast(
          true,
          'Aucun album trouvé avec ce code',
          "Essayez la recherche textuelle avec le nom de la série ou de l'album",
          5000,
        );
        ReactNativeHapticFeedback.trigger('notificationError', options);
        setShowPropositionButton(true);
        setLastScannedEan(ean);
      }
      setTimeout(() => {
        isScanning.current = false;
      }, 2000);

      setLoading(false);
    }, params);
  };

  const codeScanner = useCodeScanner({
    codeTypes: SCANNED_CODE_TYPES,
    onCodeScanned: codes => {
      if (codes.length > 0 && !isScanning.current) {
        const ean = codes.find(code =>
          EAN_CODE_TYPES.includes(code.type),
        )?.value;
        if (!ean) {
          return;
        }
        const {confirmed, reads} = confirmRead(
          recentReads.current,
          ean,
          Date.now(),
        );
        recentReads.current = reads;
        if (!confirmed) {
          return;
        }

        ReactNativeHapticFeedback.trigger('impactLight', options);
        isScanning.current = true;

        if (mode !== 'search') {
          handleAutoAdd(ean, mode);
        } else {
          handleManualSearch(ean);
        }
      }
    },
  });

  const handleAutoAdd = (ean, target) => {
    if (global.isConnected) {
      searchAndAddAlbumWithEAN(ean, target);
    } else {
      addLater(ean, target);
    }
  };

  // Without connection, the code is saved: its album is added once the
  // connection is back (see PendingScans)
  const addLater = (ean, target) => {
    setTimeout(() => {
      isScanning.current = false;
    }, 2000);
    if (lastEan === ean) {
      return;
    }
    setLastEan(ean);
    setOwnedAlbum(null);
    const scan = addPendingScan(ean, target);
    if (!scan) {
      Helpers.showToast(false, 'Code déjà en attente', ean);
      return;
    }
    ReactNativeHapticFeedback.trigger('notificationSuccess', options);
    Helpers.showToast(
      false,
      'Hors connexion : code enregistré',
      target === 'wishlist'
        ? "L'album sera ajouté à votre wishlist au retour du réseau"
        : "L'album sera ajouté à votre collection au retour du réseau",
      3000,
    );
    setAddedAlbums(albums => [pendingRow(scan), ...albums]);
  };

  const handleManualSearch = ean => {
    setLoading(true);
    let params = ean.length > 10 ? {EAN: ean} : {ISBN: ean};

    APIManager.fetchAlbum(result => {
      setLoading(false);
      if (!isShown.current) {
        // The scanner was left meanwhile: the screen now shown must neither
        // be closed nor covered by the album
        return;
      }
      if (result.error == '' && result.items.length > 0) {
        navigation.goBack();
        navigation.push('Album', {item: result.items[0]});
      } else {
        if (result.error) {
          showSearchError(result.error);
        } else {
          Helpers.showToast(
            true,
            'Aucun album trouvé avec ce code',
            "Essayez la recherche textuelle avec le nom de la série ou de l'album",
            5000,
          );
          ReactNativeHapticFeedback.trigger('notificationError', options);
        }
        setTimeout(() => {
          isScanning.current = false;
        }, 2000);
      }
    }, params);
  };

  const setRemoving = (uid, removing) =>
    setAddedAlbums(albums =>
      albums.map(added => (added.uid === uid ? {...added, removing} : added)),
    );

  // Undoes the add of an album of the session: removes it from the collection
  // (and puts it back in the wishlist if it was there)
  const onUndoAdd = added => {
    if (added.pendingId) {
      // Not added yet: the code is forgotten
      removePendingScan(added.pendingId);
      removeRow(added);
      Helpers.showToast(false, 'Ajout annulé', added.name);
      return;
    }
    if (added.removing || !Helpers.checkConnection()) {
      return;
    }
    setRemoving(added.uid, true);
    const remove =
      added.target === 'wishlist'
        ? CollectionManager.removeAlbumFromWishlist
        : CollectionManager.removeAlbumFromCollection;
    remove.call(CollectionManager, added.album, result => {
      if (result.error) {
        // The error is shown by the CollectionManager
        setRemoving(added.uid, false);
        return;
      }
      if (added.wasWished) {
        CollectionManager.addAlbumToWishlist(added.album);
      }
      removeRow(added);
      Helpers.showToast(false, 'Ajout annulé', added.name);
    });
  };

  // Removes an album (or a code waiting) from the list of the session
  const removeRow = added => {
    setAddedAlbums(albums => {
      const remaining = albums.filter(other => other.uid !== added.uid);
      if (remaining.length === 0) {
        setShowAddedAlbums(false);
      }
      return remaining;
    });
    // The album can be scanned again to add it
    setLastEan(current => (current === added.ean ? '' : current));
  };

  const onTorchPress = () => {
    setTorchOn(!torchOn);
  };

  const onModePress = newMode => {
    setMode(newMode);
    setOwnedAlbum(null);
    // An album already scanned can be added in the new mode
    setLastEan('');
    AsyncStorage.setItem(SCANNER_MODE_KEY, newMode).catch(() => {});
  };

  const openPropositionForm = async ean => {
    APIManager.addProposition(ean);
  };

  const theme = getMenuTheme();

  // Details of the copy of an album already owned: is it read, lent, when
  // was it bought
  const ownedDetails = owned => {
    const details = [
      owned.FLG_LU === 'O'
        ? {icon: 'book-check-outline', text: 'Lu'}
        : {icon: 'book-outline', text: 'Non lu'},
    ];
    if (owned.FLG_PRET === 'O') {
      details.push({
        icon: 'handshake',
        text: owned.NOM_PRET ? 'Prêté à ' + owned.NOM_PRET : 'Prêté',
      });
    }
    if (owned.FLG_NUM === 'O') {
      details.push({icon: 'devices', text: 'Numérique'});
    }
    const date = [owned.DATE_ACHAT, owned.DATE_AJOUT].find(
      d => /^\d{4}-\d{2}-\d{2}/.test(d ?? '') && !d.startsWith('0000'),
    );
    if (date) {
      details.push({
        icon: 'calendar',
        text:
          (date === owned.DATE_ACHAT ? 'Acheté le ' : 'Ajouté le ') +
          Helpers.dateToString(date),
      });
    }
    return details;
  };

  const renderOwnedAlbum = () => {
    const owned = ownedAlbum.album;
    // Some memos were saved as the text 'null'
    const memo = owned.comment?.trim();
    const hasMemo = memo && memo !== 'null';
    return (
      <View style={styles.ownedCard} accessibilityLiveRegion="polite">
        <View style={styles.ownedHeader}>
          <Icon name="check-circle" size={22} color={GridColors.own} />
          <View style={styles.ownedTitles}>
            <Text style={styles.ownedTitle}>Vous avez déjà cet album</Text>
            <Text style={styles.ownedName} numberOfLines={2}>
              {ownedAlbum.name}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setOwnedAlbum(null)}
            hitSlop={10}
            accessibilityLabel="Fermer">
            <Icon name="close" size={20} color="rgba(255,255,255,0.7)" />
          </TouchableOpacity>
        </View>
        <View style={styles.ownedDetails}>
          {ownedDetails(owned).map(detail => (
            <View key={detail.text} style={styles.ownedDetail}>
              <Icon name={detail.icon} size={14} color="white" />
              <Text style={styles.ownedDetailText}>{detail.text}</Text>
            </View>
          ))}
        </View>
        {hasMemo ? (
          <Text style={styles.ownedMemo} numberOfLines={2}>
            {memo}
          </Text>
        ) : null}
        <TouchableOpacity
          onPress={() => navigation.push('Album', {item: owned})}
          style={[styles.ownedButton, {backgroundColor: theme.accent}]}
          accessibilityRole="button">
          <Icon name="book-open-variant" size={18} color="white" />
          <Text style={styles.ownedButtonText}>Voir la fiche</Text>
        </TouchableOpacity>
      </View>
    );
  };

  // Message centré sur fond uni (permission, caméra absente)
  const renderMessage = (icon, title, subtitle, action) => (
    <View style={[styles.message, {backgroundColor: theme.screen}]}>
      <View style={[styles.messageIcon, {backgroundColor: theme.activeBg}]}>
        <Icon name={icon} size={36} color={theme.accent} />
      </View>
      <Text style={[styles.messageTitle, {color: theme.text}]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.messageSubtitle, {color: theme.muted}]}>
          {subtitle}
        </Text>
      ) : null}
      {action}
    </View>
  );

  // ── Vérification de la permission en cours ──
  if (hasPermission === null) {
    return (
      <View style={[styles.message, {backgroundColor: theme.screen}]}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  // ── Écran "pas de permission" ──
  if (!hasPermission) {
    return renderMessage(
      'camera-off-outline',
      'Accès à la caméra requis',
      'La caméra est utilisée pour lire le code-barre des albums.',
      permissionRefused ? (
        <TouchableOpacity
          style={[styles.primaryButton, {backgroundColor: theme.accent}]}
          onPress={() => Linking.openSettings()}>
          <Icon name="cog-outline" size={18} color="white" />
          <Text style={styles.primaryButtonText}>Ouvrir les réglages</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={[styles.primaryButton, {backgroundColor: theme.accent}]}
          onPress={() => syncCameraPermission(true)}>
          <Icon name="camera-outline" size={18} color="white" />
          <Text style={styles.primaryButtonText}>Autoriser la caméra</Text>
        </TouchableOpacity>
      ),
    );
  }

  // ── Pas de device caméra trouvé ──
  if (device == null) {
    return (
      <View style={[styles.message, {backgroundColor: theme.screen}]}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  const addMode = mode !== 'search';
  const color = modeColor(mode);
  const nbAddedAlbums = addedAlbums.length;
  const nbPending = addedAlbums.filter(a => a.pendingId).length;
  const nbOwned = addedAlbums.filter(
    a => !a.pendingId && a.target === 'collection',
  ).length;
  const nbWished = nbAddedAlbums - nbPending - nbOwned;
  // The list of the albums added can be shown from the status pill
  const canShowAddedAlbums = addMode && !loading && nbAddedAlbums > 0;
  const addedSummary = [
    nbOwned && !nbWished
      ? Helpers.pluralWord(nbOwned, 'album') +
        ' ' +
        Helpers.pluralize(nbOwned, 'ajouté')
      : nbWished && !nbOwned
      ? Helpers.pluralWord(nbWished, 'album') + ' en wishlist'
      : nbOwned
      ? nbOwned + ' en collection · ' + nbWished + ' en wishlist'
      : null,
    nbPending
      ? nbOwned || nbWished
        ? nbPending + ' en attente'
        : Helpers.pluralWord(nbPending, 'code') + ' en attente'
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const statusTitle = loading
    ? "Recherche de l'album…"
    : !addMode
    ? 'Visez le code-barre'
    : nbAddedAlbums > 0
    ? addedSummary
    : mode === 'wishlist'
    ? 'Ajout à la wishlist'
    : 'Ajout à la collection';
  const statusSubtitle = loading
    ? null
    : !addMode
    ? "La fiche de l'album s'ouvre automatiquement"
    : !isConnected
    ? 'Hors connexion : les albums seront ajoutés au retour du réseau'
    : nbAddedAlbums > 0
    ? 'Dernier : ' + addedAlbums[0].name
    : mode === 'wishlist'
    ? 'Les albums scannés sont ajoutés à votre wishlist'
    : 'Les albums scannés sont ajoutés à votre collection';

  return (
    <View style={styles.container}>
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={cameraActive}
        codeScanner={codeScanner}
        // Devices without a flash (some tablets, emulators) refuse any torch mode
        torch={device.hasTorch ? (torchOn ? 'on' : 'off') : undefined}
        onInitialized={() => setCameraReady(true)}
        // onInitialized is not called again when the camera only restarts
        // (back on the screen): the stream start shows the camera again
        onStarted={() => setCameraReady(true)}
        onError={error => console.warn('Camera error:', error)}
      />

      {/* Viewfinder: darkened surroundings and a frame with highlighted corners */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.shade} />
        <View style={styles.viewfinderRow}>
          <View style={styles.shade} />
          <View style={styles.viewfinder}>
            {['topLeft', 'topRight', 'bottomLeft', 'bottomRight'].map(
              corner => (
                <View
                  key={corner}
                  style={[styles.corner, styles[corner], {borderColor: color}]}
                />
              ),
            )}
            <View
              style={[
                styles.scanLine,
                {
                  backgroundColor: addMode ? color : 'rgba(255,255,255,0.7)',
                },
              ]}
            />
          </View>
          <View style={styles.shade} />
        </View>
        <View style={styles.shade} />
      </View>

      {/* Status pill, shows the albums added in the adding mode */}
      <View style={styles.statusContainer} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.status}
          disabled={!canShowAddedAlbums}
          onPress={() => setShowAddedAlbums(!showAddedAlbums)}
          accessibilityRole={canShowAddedAlbums ? 'button' : undefined}
          accessibilityLabel={
            canShowAddedAlbums
              ? statusTitle +
                (showAddedAlbums ? ', masquer' : ', afficher') +
                ' la liste'
              : undefined
          }
          accessibilityState={
            canShowAddedAlbums ? {expanded: showAddedAlbums} : undefined
          }>
          {loading ? (
            <ActivityIndicator size="small" color="white" />
          ) : (
            <Icon
              name={
                addMode
                  ? SCANNER_MODES.find(m => m.key === mode).icon
                  : 'barcode-scan'
              }
              size={22}
              color={color}
            />
          )}
          <View style={styles.statusText}>
            <Text style={styles.statusTitle} numberOfLines={1}>
              {statusTitle}
            </Text>
            {statusSubtitle ? (
              <Text style={styles.statusSubtitle} numberOfLines={2}>
                {statusSubtitle}
              </Text>
            ) : null}
          </View>
          {canShowAddedAlbums ? (
            <Icon
              name={showAddedAlbums ? 'chevron-up' : 'chevron-down'}
              size={22}
              color="white"
              style={styles.statusChevron}
            />
          ) : null}
        </TouchableOpacity>
        {canShowAddedAlbums && showAddedAlbums ? (
          <View style={styles.addedList}>
            <ScrollView>
              {addedAlbums.map(added => (
                <View key={added.uid} style={styles.addedRow}>
                  <Icon
                    name={
                      added.pendingId
                        ? 'clock-outline'
                        : added.target === 'wishlist'
                        ? 'heart'
                        : 'check'
                    }
                    size={16}
                    color={modeColor(added.target)}
                    style={styles.addedIcon}
                    accessibilityLabel={
                      (added.pendingId ? 'En attente pour la ' : 'En ') +
                      (added.target === 'wishlist' ? 'wishlist' : 'collection')
                    }
                  />
                  <Text style={styles.addedName} numberOfLines={2}>
                    {added.name}
                  </Text>
                  {added.removing ? (
                    <ActivityIndicator
                      size="small"
                      color="white"
                      style={styles.undoButton}
                    />
                  ) : (
                    <TouchableOpacity
                      onPress={() => onUndoAdd(added)}
                      style={styles.undoButton}
                      accessibilityRole="button"
                      accessibilityLabel={"Annuler l'ajout de " + added.name}>
                      <Icon name="undo-variant" size={18} color="white" />
                      <Text style={styles.undoText}>Annuler</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </View>

      {/* Bottom controls: album already owned, proposal and torch, then the modes */}
      <View style={styles.controls}>
        {ownedAlbum ? renderOwnedAlbum() : null}
        <View style={styles.controlRow}>
          <View style={styles.controlSide}>
            {showPropositionButton ? (
              <TouchableOpacity
                onPress={() => openPropositionForm(lastScannedEan)}
                style={styles.roundButton}
                accessibilityLabel="Proposer cet album">
                <Icon name="book-plus-outline" size={24} color="white" />
                <Text style={styles.roundButtonText}>Proposer</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={styles.controlSide}>
            {device.hasTorch ? (
              <TouchableOpacity
                onPress={onTorchPress}
                accessibilityLabel="Lampe"
                style={[
                  styles.roundButton,
                  styles.torchButton,
                  torchOn && {backgroundColor: 'rgba(255, 196, 0, 0.9)'},
                ]}>
                <Icon
                  name={torchOn ? 'flashlight' : 'flashlight-off'}
                  size={24}
                  color={torchOn ? 'black' : 'white'}
                />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View style={styles.modeSwitch} accessibilityRole="radiogroup">
          {SCANNER_MODES.map(item => {
            const selected = mode === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                onPress={() => {
                  if (!selected) {
                    onModePress(item.key);
                  }
                }}
                accessibilityRole="radio"
                accessibilityState={{checked: selected}}
                style={[
                  styles.modeButton,
                  selected && {backgroundColor: theme.accent},
                ]}>
                <Icon name={item.icon} size={18} color="white" />
                <Text
                  style={[styles.modeText, selected && {fontWeight: '700'}]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Placeholder pendant l'initialisation caméra */}
      {!cameraReady && (
        <View style={styles.cameraPlaceholder}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={styles.placeholderText}>
            Initialisation de la caméra…
          </Text>
        </View>
      )}

      <AppToast />
    </View>
  );
}

const ViewfinderHeight = 170;
const CornerSize = 28;
const Shade = 'rgba(0, 0, 0, 0.55)';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black',
  },
  shade: {
    flex: 1,
    backgroundColor: Shade,
  },
  viewfinderRow: {
    flexDirection: 'row',
    height: ViewfinderHeight,
  },
  viewfinder: {
    width: '80%',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    width: CornerSize,
    height: CornerSize,
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 14,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 14,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 14,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 14,
  },
  scanLine: {
    height: 2,
    marginHorizontal: 16,
    borderRadius: 1,
  },
  statusContainer: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  statusText: {
    flexShrink: 1,
    marginLeft: 10,
  },
  statusChevron: {
    marginLeft: 6,
  },
  addedList: {
    alignSelf: 'stretch',
    maxHeight: 220,
    marginTop: 8,
    borderRadius: 14,
    paddingVertical: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  addedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addedIcon: {
    marginRight: 8,
  },
  addedName: {
    flex: 1,
    color: 'white',
    fontSize: 13,
  },
  undoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 10,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  undoText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  statusTitle: {
    color: 'white',
    fontSize: 15,
    fontWeight: '700',
  },
  statusSubtitle: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 12,
    marginTop: 1,
  },
  controls: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  ownedCard: {
    alignSelf: 'stretch',
    marginBottom: 12,
    borderRadius: 14,
    padding: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  ownedHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  ownedTitles: {
    flex: 1,
    marginHorizontal: 10,
  },
  ownedTitle: {
    color: 'white',
    fontSize: 15,
    fontWeight: '700',
  },
  ownedName: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    marginTop: 2,
  },
  ownedDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
  },
  ownedDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
    marginTop: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  ownedDetailText: {
    color: 'white',
    fontSize: 12,
    marginLeft: 4,
  },
  ownedMemo: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    fontStyle: 'italic',
    marginTop: 8,
  },
  ownedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginTop: 10,
  },
  ownedButtonText: {
    color: 'white',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 6,
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    alignSelf: 'stretch',
    marginBottom: 12,
  },
  controlSide: {
    flex: 1,
  },
  roundButton: {
    alignSelf: 'flex-start',
    minWidth: 52,
    height: 52,
    borderRadius: 26,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  torchButton: {
    alignSelf: 'flex-end',
  },
  roundButtonText: {
    color: 'white',
    fontSize: 10,
    fontWeight: '600',
  },
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: 24,
    padding: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  modeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  modeText: {
    color: 'white',
    fontSize: 13,
    fontWeight: '500',
    marginLeft: 5,
  },
  message: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  messageIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
    textAlign: 'center',
  },
  messageSubtitle: {
    fontSize: 14,
    marginTop: 6,
    textAlign: 'center',
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginTop: 20,
  },
  primaryButtonText: {
    color: 'white',
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 8,
  },
  // Placeholder pendant l'init caméra
  cameraPlaceholder: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'black',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  placeholderText: {
    color: 'white',
    marginTop: 10,
    fontSize: 14,
  },
});

export default BarcodeScanner;
