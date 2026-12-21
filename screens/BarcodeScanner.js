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
import CollectionManager from '../api/CollectionManager';
import {getMenuTheme} from '../styles/MenuTheme';
import {Icon} from '../components/Icon';
import * as APIManager from '../api/APIManager';
import * as Helpers from '../api/Helpers';
import Toast from 'react-native-toast-message';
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
  const [autoAddMode, setAutoAddMode] = useState(false);
  const [lastEan, setLastEan] = useState('');
  const isFocused = useIsFocused();
  const isScanning = useRef(false);
  // Recent codes read and not yet confirmed (see confirmRead)
  const recentReads = useRef([]);
  const [loading, setLoading] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  // Albums added during this session, the last one first:
  // [{uid, ean, name, album, wasWished, removing}]
  const [addedAlbums, setAddedAlbums] = useState([]);
  const [showAddedAlbums, setShowAddedAlbums] = useState(false);
  const [showPropositionButton, setShowPropositionButton] = useState(false);
  const [lastScannedEan, setLastScannedEan] = useState('');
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

  const searchAndAddAlbumWithEAN = ean => {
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
        const album = result.items[0];
        let albumName = Helpers.getAlbumName(album);
        albumName +=
          albumName != album.NOM_SERIE ? ' / ' + album.NOM_SERIE : '';
        const albumUID = Helpers.getAlbumUID(album);
        if (
          !CollectionManager.isAlbumInCollection(album) &&
          !addingAlbums.current.has(albumUID)
        ) {
          // The album is reported as added once the server has confirmed it
          // (an error is shown by the CollectionManager otherwise). Until then
          // it is not added again if it is scanned again.
          addingAlbums.current.add(albumUID);
          // Added to the collection, it is removed from the wishlist: it is
          // put back there if the add is undone
          const wasWished = CollectionManager.isAlbumInWishlist(album);
          CollectionManager.addAlbumToCollection(album, addResult => {
            addingAlbums.current.delete(albumUID);
            if (addResult.error) {
              // The same code can be scanned again
              setLastEan(current => (current === ean ? '' : current));
              return;
            }
            Helpers.showToast(
              false,
              'Nouvel album ajouté à la collection',
              albumName,
            );
            setAddedAlbums(albums => [
              {uid: albumUID, ean, name: albumName, album, wasWished},
              ...albums.filter(added => added.uid !== albumUID),
            ]);
          });
        } else {
          Helpers.showToast(
            true,
            'Album déjà présent dans la collection',
            albumName,
          );
        }
      } else {
        // The same code can be scanned again (e.g. after a network error)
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

        if (autoAddMode) {
          handleAutoAdd(ean);
        } else {
          handleManualSearch(ean);
        }
      }
    },
  });

  const handleAutoAdd = ean => {
    if (global.isConnected) {
      searchAndAddAlbumWithEAN(ean);
    } else {
      Helpers.showToast(
        true,
        'Connexion internet désactivée',
        "Rechercher de l'album impossible",
      );
      isScanning.current = false;
    }
  };

  const handleManualSearch = ean => {
    setLoading(true);
    let params = ean.length > 10 ? {EAN: ean} : {ISBN: ean};

    APIManager.fetchAlbum(result => {
      setLoading(false);
      if (result.error == '' && result.items.length > 0) {
        navigation.goBack();
        navigation.push('Album', {item: result.items[0]});
      } else {
        Helpers.showToast(true, 'Aucun album trouvé', '...');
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
    if (added.removing || !Helpers.checkConnection()) {
      return;
    }
    setRemoving(added.uid, true);
    CollectionManager.removeAlbumFromCollection(added.album, result => {
      if (result.error) {
        // The error is shown by the CollectionManager
        setRemoving(added.uid, false);
        return;
      }
      if (added.wasWished) {
        CollectionManager.addAlbumToWishlist(added.album);
      }
      setAddedAlbums(albums => {
        const remaining = albums.filter(other => other.uid !== added.uid);
        if (remaining.length === 0) {
          setShowAddedAlbums(false);
        }
        return remaining;
      });
      // The album can be scanned again to add it
      setLastEan(current => (current === added.ean ? '' : current));
      Helpers.showToast(false, 'Ajout annulé', added.name);
    });
  };

  const onTorchPress = () => {
    setTorchOn(!torchOn);
  };

  const onAutoAddModePress = () => {
    setAutoAddMode(global.isConnected ? !autoAddMode : false);
  };

  const openPropositionForm = async ean => {
    APIManager.addProposition(ean);
  };

  const theme = getMenuTheme();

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

  const nbAddedAlbums = addedAlbums.length;
  // The list of the albums added can be shown from the status pill
  const canShowAddedAlbums = autoAddMode && !loading && nbAddedAlbums > 0;
  const statusTitle = loading
    ? "Recherche de l'album…"
    : autoAddMode
    ? nbAddedAlbums > 0
      ? Helpers.pluralWord(nbAddedAlbums, 'album') +
        ' ' +
        Helpers.pluralize(nbAddedAlbums, 'ajouté')
      : 'Ajout automatique'
    : 'Visez le code-barre';
  const statusSubtitle = loading
    ? null
    : autoAddMode
    ? nbAddedAlbums > 0
      ? 'Dernier : ' + addedAlbums[0].name
      : 'Les albums scannés sont ajoutés à votre collection'
    : "La fiche de l'album s'ouvre automatiquement";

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
                  style={[
                    styles.corner,
                    styles[corner],
                    {borderColor: autoAddMode ? theme.accent : 'white'},
                  ]}
                />
              ),
            )}
            <View
              style={[
                styles.scanLine,
                {
                  backgroundColor: autoAddMode
                    ? theme.accent
                    : 'rgba(255,255,255,0.7)',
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
              name={autoAddMode ? 'playlist-plus' : 'barcode-scan'}
              size={22}
              color={autoAddMode ? '#ff6b6b' : 'white'}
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

      {/* Bottom controls: proposal, mode and torch */}
      <View style={styles.controls}>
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

        <View style={styles.modeSwitch}>
          {[
            {auto: false, label: 'Rechercher', icon: 'magnify'},
            {auto: true, label: 'Ajouter', icon: 'playlist-plus'},
          ].map(mode => {
            const selected = autoAddMode == mode.auto;
            return (
              <TouchableOpacity
                key={mode.label}
                onPress={() => {
                  if (!selected) {
                    onAutoAddModePress();
                  }
                }}
                style={[
                  styles.modeButton,
                  selected && {backgroundColor: theme.accent},
                ]}>
                <Icon name={mode.icon} size={18} color="white" />
                <Text
                  style={[styles.modeText, selected && {fontWeight: '700'}]}>
                  {mode.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.controlSide, {alignItems: 'flex-end'}]}>
          {device.hasTorch ? (
            <TouchableOpacity
              onPress={onTorchPress}
              accessibilityLabel="Lampe"
              style={[
                styles.roundButton,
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

      {/* Placeholder pendant l'initialisation caméra */}
      {!cameraReady && (
        <View style={styles.cameraPlaceholder}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={styles.placeholderText}>
            Initialisation de la caméra…
          </Text>
        </View>
      )}

      <Toast />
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
    flexDirection: 'row',
    alignItems: 'center',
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
    ...StyleSheet.absoluteFillObject,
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
