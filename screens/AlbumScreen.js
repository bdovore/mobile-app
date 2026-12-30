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

import React, {useCallback, useState, useEffect, useRef} from 'react';
import {
  FlatList,
  Image,
  Keyboard,
  LayoutAnimation,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';

import {AchatSponsorIcon} from '../components/AchatSponsorIcon';
import {
  getBrowsedItems,
  openAlbum,
  setLastItem,
} from '../components/BrowsedLists';
import {AlbumMarkers} from '../components/AlbumMarkers';
import {OptionSheet} from '../components/MenuSheet';
import {CollapsableSection} from '../components/CollapsableSection';
import {OfflineBanner} from '../components/OfflineBanner';
import {
  CopyDetailsToggle,
  getCopySummary,
} from '../components/CopyDetailsToggle';
import {PriceField, PriceFieldMessages} from '../components/PriceField';
import {AttributeInput} from '../components/AttributeInput';
import {BROWSE_FETCH_DELAY, SwipePager} from '../components/SwipePager';
import {SaveStatusIcon} from '../components/SaveStatusIcon';
import {
  CommonStyles,
  FullAlbumImageHeight,
  FullAlbumImageWidth,
} from '../styles/CommonStyles';
import {StatusButton} from '../components/StatusButton';
import {CoverImage} from '../components/CoverImage';
import {Icon} from '../components/Icon';
import {getMenuTheme} from '../styles/MenuTheme';
import * as APIManager from '../api/APIManager';
import * as AuthManager from '../api/AuthManager';
import * as Helpers from '../api/Helpers';
import {openAuthor} from '../api/OpenScreens';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {useSaveStatus} from '../hooks/useSaveStatus';
import CollectionManager from '../api/CollectionManager';
import SettingsManager from '../api/SettingsManager';
import CommentsPanel from '../panels/CommentsPanel';
import UserCommentPanel from '../panels/UserCommentPanel';

// Icons of the author role badges of the "Infos Album" section
const AUTHOR_ROLE_ICONS = {
  scenario: 'notebook-edit-outline',
  dessin: 'draw',
  couleurs: 'palette-outline',
};

// Beyond, the title is written smaller beside the cover
const LongTitleLength = 45;

// Messages under the attributes of the album in the collection not saved
const SaveErrorMessages = {
  borrower: "L'emprunteur n'a pas pu être enregistré",
  purchaseDate: "La date d'achat n'a pas pu être enregistrée",
  comment: 'Mémo non enregistré : il sera renvoyé à la prochaine modification',
};

// Tile of the "Infos Album" section: icon, value in bold and caption below
function DetailTile({icon, caption, children, theme, accent = false}) {
  const color = accent ? theme.accent : theme.text;
  return (
    <View
      style={[
        styles.tile,
        {backgroundColor: accent ? theme.activeBg : theme.chip},
      ]}>
      <Icon name={icon} size={18} color={accent ? theme.accent : theme.muted} />
      <View style={styles.tileText}>
        <Text style={[styles.tileValue, {color}]} numberOfLines={2}>
          {children}
        </Text>
        <Text
          style={[
            styles.tileCaption,
            {color: accent ? theme.accent : theme.muted},
          ]}
          numberOfLines={1}>
          {caption}
        </Text>
      </View>
    </View>
  );
}

// Sheet of an album. Opened from a list (see openAlbum), the previous and next
// albums are reached with a swipe: the album is changed in the same screen, so
// that the back button leaves the sheet.
function AlbumScreen({route, navigation}) {
  const {item, listId, listIndex, dontShowSerieScreen} = route.params;
  const albums = getBrowsedItems(listId);
  // The album opened, in the edition chosen
  const [opened] = useState({item, listIndex});
  if (!albums[listIndex]) {
    return (
      <AlbumSheet
        getItem={() => item}
        dontShowSerieScreen={dontShowSerieScreen}
        navigation={navigation}
      />
    );
  }
  const getItem = index => {
    if (index === opened.listIndex) {
      return opened.item;
    }
    // A serie lists one edition of each album: the one owned is shown
    return Helpers.toDict(
      dontShowSerieScreen
        ? CollectionManager.getFirstAlbumEditionOfSerieInCollection(
            albums[index],
          )
        : albums[index],
    );
  };
  return (
    <SwipePager
      index={listIndex}
      count={albums.length}
      pageKey={index => String(Helpers.getAlbumUID(albums[index]))}
      onChange={index => {
        navigation.setParams({item: getItem(index), listIndex: index});
        // The list stays where it is when the album opened is shown again
        setLastItem(listId, index === opened.listIndex ? null : albums[index]);
      }}
      renderPage={(index, change) => (
        <AlbumSheet
          getItem={() => getItem(index)}
          dontShowSerieScreen={dontShowSerieScreen}
          navigation={navigation}
          active={index === listIndex}
          fetchDelay={index === opened.listIndex ? 0 : BROWSE_FETCH_DELAY}
          browseActions={[
            index > 0 && {name: 'previous', label: 'Album précédent'},
            index < albums.length - 1 && {name: 'next', label: 'Album suivant'},
          ].filter(Boolean)}
          onBrowse={change}
        />
      )}
    />
  );
}

// 'getItem' gives the first album shown: another edition can be chosen.
// 'active' is false for a sheet prepared beside the one shown: it asks nothing
// to the server. The screen readers cannot swipe: they are proposed the
// 'browseActions' on the cover, which call 'onBrowse' with -1 or 1.
function AlbumSheet({
  getItem,
  dontShowSerieScreen,
  navigation,
  active = true,
  fetchDelay = 0,
  browseActions,
  onBrowse,
}) {
  const [album, setAlbum] = useState(getItem);
  const [albumEditionsData, setAlbumEditionsData] = useState([]);
  const [borrower, setBorrower] = useState('');
  const [borrowerEmail, setBorrowerEmail] = useState('');
  const [comment, setComment] = useState('');
  const [comments, setComments] = useState([]);
  const [purchaseDate, setPurchaseDate] = useState('');
  const [price, setPrice] = useState('');
  const [editionIndex, setEditionIndex] = useState(0);
  const [editionsLoaded, setEditionsLoaded] = useState(false);
  const [isAlbumInCollection, setIsAlbumInCollection] = useState(() =>
    CollectionManager.isAlbumInCollection(album),
  );
  const [showComment, setShowComment] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [showEditionsChooser, setShowEditionsChooser] = useState(false);
  const [showUserComment, setShowUserComment] = useState(false);
  const [similAlbums, setSimilAlbums] = useState([]);
  const theme = getMenuTheme();
  const [showMore, setShowMore] = useState(false);
  const [, setIsExcluded] = useState(false);
  const [isBorrowed, setIsBorrowed] = useState(false);
  const [showBorrowerInfos, setShowBorrowerInfos] = useState(false);
  // Saving state of the attributes typed (borrower, email, price, memo)
  const [saveStatus, setSaveStatus] = useSaveStatus();
  // Text fields typed in and not saved yet: a refresh (e.g. after a marker
  // change) must not replace what is being typed by the saved value
  const editedFields = useRef(new Set());
  const onEdited = field => editedFields.current.add(field);
  const isEdited = field => editedFields.current.has(field);

  const {width: windowWidth} = useWindowDimensions();
  const coverWidth = Math.min(FullAlbumImageWidth, windowWidth * 0.44);
  const coverStyle = {
    width: coverWidth,
    height: coverWidth * (FullAlbumImageHeight / FullAlbumImageWidth),
    marginLeft: 0,
    marginRight: 0,
  };

  // Stable, calls the current functions (the effect below runs once per album)
  const loadAlbum = useLatestCallback(() => {
    setIsAlbumInCollection(CollectionManager.isAlbumInCollection(album));

    // Another edition: its own values are shown
    editedFields.current.clear();
    onRefresh();
  });

  const fetchAlbumData = useLatestCallback(() => {
    getAlbumEditions();
    getAlbumIsExclude();
  });

  useEffect(() => {
    loadAlbum();
  }, [album, loadAlbum]);

  useEffect(() => {
    if (!active) {
      return;
    }
    if (!fetchDelay) {
      fetchAlbumData();
      return;
    }
    const timer = setTimeout(fetchAlbumData, fetchDelay);
    return () => clearTimeout(timer);
  }, [album, active, fetchAlbumData, fetchDelay]);

  // Saves the fields typed in and not saved yet. The keyboard may be closed
  // (Android back key) without leaving the field: onEndEditing is not called
  const saveEditedFields = useLatestCallback(() => {
    if (isEdited('borrower')) {
      onSaveBorrower();
    }
    if (isEdited('borrowerEmail')) {
      onSaveBorrowerEmail();
    }
    if (isEdited('comment')) {
      onSaveComment();
    }
    if (isEdited('price')) {
      onSavePrice();
    }
  });

  useEffect(() => {
    if (!active) {
      return;
    }
    const subscription = Keyboard.addListener(
      'keyboardDidHide',
      saveEditedFields,
    );
    return () => {
      subscription.remove();
      // Leaving the screen, or the album, with the keyboard open
      saveEditedFields();
    };
  }, [active, saveEditedFields]);

  const getAlbumEditions = () => {
    if (!editionsLoaded && global.isConnected) {
      setEditionsLoaded(true);
      setSimilAlbums([]);
      if (global.verbose) {
        Helpers.showToast(false, "Téléchargement de l'album...");
      }
      CollectionManager.fetchAlbumEditions(album, onAlbumEditionsFetched);
      APIManager.fetchSimilAlbums(album.ID_TOME, onSimilFetched);
      APIManager.fetchAlbumComments(album.ID_TOME, onCommentsFetched, 1);
    }
    if (!global.isConnected) {
      onAlbumEditionsFetched({
        items: CollectionManager.getAlbumEditionsInCollection(
          album.ID_TOME,
          album.ID_SERIE,
        ),
        error: '',
      });
    }
  };

  const getAlbumIsExclude = () => {
    if (album.IS_EXCLU == undefined && global.isConnected) {
      APIManager.fetchExcludeStatusOfSerieAlbums(album.ID_SERIE, result => {
        if (!result.error) {
          CollectionManager.applySerieExclusions(
            {ID_SERIE: album.ID_SERIE},
            [album],
            result.items,
          );
          // Renders the marker again: it reads the flag
          setIsExcluded(CollectionManager.isAlbumExcluded(album));
        }
      });
    }
  };

  const onAlbumEditionsFetched = result => {
    setAlbumEditionsData(result.items);

    // Initialize the edition index with the current album edition
    for (let i = 0; i < result.items.length; i++) {
      if (result.items[i].ID_EDITION == album.ID_EDITION) {
        setEditionIndex(i);
        break;
      }
    }
  };

  const onSimilFetched = result => {
    setSimilAlbums(result.items);
  };

  const filteredComments = () => {
    // strip empty comments
    return comments.filter(entry => entry.NOTE != null && entry.COMMENT);
  };

  const onCommentsFetched = result => {
    setComments(result.items);
  };

  const onShowEditionsChooser = () => {
    setShowEditionsChooser(albumEditionsData.length > 1);
  };

  const onChooseEdition = index => {
    setShowEditionsChooser(false);
    setEditionIndex(index);
    setAlbum(Helpers.toDict(albumEditionsData[index]));
  };

  const onShowSerieScreen = () => {
    if (global.isConnected) {
      APIManager.fetchSerie(album.ID_SERIE, result => {
        Helpers.openFetchedItem(navigation, 'Serie', result);
      });
    } else {
      const serie = CollectionManager.getSerieInCollection(album.ID_SERIE);
      if (serie) {
        navigation.push('Serie', {item: Helpers.toDict(serie)});
      }
    }
  };

  const onPressAuteur = auteur => openAuthor(navigation, auteur);

  const onSaveBorrower = () => {
    editedFields.current.delete('borrower');
    const colAlb = CollectionManager.getAlbumInCollection(album) ?? album;
    if (borrower != colAlb.NOM_PRET) {
      // Not saved: the field shows the saved value again
      const prevBorrower = colAlb.NOM_PRET;
      if (!Helpers.checkConnection()) {
        setBorrower(prevBorrower);
        setSaveStatus('borrower', 'error');
        return;
      }
      setSaveStatus('borrower', 'saving');
      CollectionManager.setAlbumBorrower(album, borrower, result => {
        if (result.error) {
          setBorrower(prevBorrower);
        }
        setSaveStatus('borrower', result.error ? 'error' : 'saved');
      });
    }
  };

  const onSaveBorrowerEmail = () => {
    editedFields.current.delete('borrowerEmail');
    const colAlb = CollectionManager.getAlbumInCollection(album) ?? album;
    if (borrowerEmail != colAlb.EMAIL_PRET) {
      const prevEmail = colAlb.EMAIL_PRET;
      if (!Helpers.checkConnection()) {
        setBorrowerEmail(prevEmail);
        setSaveStatus('borrowerEmail', 'error');
        return;
      }
      setSaveStatus('borrowerEmail', 'saving');
      CollectionManager.setAlbumBorrowerEmail(album, borrowerEmail, result => {
        if (result.error) {
          setBorrowerEmail(prevEmail);
        }
        setSaveStatus('borrowerEmail', result.error ? 'error' : 'saved');
      });
    }
  };

  const onSaveComment = () => {
    editedFields.current.delete('comment');
    const colAlb = CollectionManager.getAlbumInCollection(album) ?? album;
    // Not saved, the comment typed is kept (it may be long): it is sent again
    // at the next end of editing
    if (comment != colAlb.comment) {
      if (!Helpers.checkConnection()) {
        // Kept, and not replaced by a refresh meanwhile
        onEdited('comment');
        setSaveStatus('comment', 'error');
        return;
      }
      setSaveStatus('comment', 'saving');
      CollectionManager.setAlbumComment(album, comment, result => {
        if (result.error) {
          onEdited('comment');
        }
        setSaveStatus('comment', result.error ? 'error' : 'saved');
      });
    }
  };

  // date: Date object selected in the calendar
  const onSavePurchaseDate = date => {
    const colAlb = CollectionManager.getAlbumInCollection(album) ?? album;
    const prevDate = colAlb.DATE_ACHAT
      ? colAlb.DATE_ACHAT.substring(0, 10)
      : '';
    const isoDate = Helpers.dateToISO(date);
    if (isoDate != prevDate) {
      if (!Helpers.checkConnection()) {
        setSaveStatus('purchaseDate', 'error');
        return;
      }
      setPurchaseDate(isoDate);
      setSaveStatus('purchaseDate', 'saving');
      CollectionManager.setAlbumPurchaseDate(album, isoDate, result => {
        if (result.error) {
          setPurchaseDate(prevDate);
        }
        setSaveStatus('purchaseDate', result.error ? 'error' : 'saved');
      });
    }
  };

  const onPurchaseDateChange = (event, date) => {
    if (date) {
      onSavePurchaseDate(date);
    }
  };

  // Android: open the native calendar dialog
  const onShowPurchaseDatePicker = () => {
    DateTimePickerAndroid.open({
      value: Helpers.isoToDate(purchaseDate),
      mode: 'date',
      maximumDate: new Date(),
      // The years first: an old album would need to go back month by month
      startOnYearSelection: true,
      onValueChange: onPurchaseDateChange,
    });
  };

  const onSavePrice = () => {
    editedFields.current.delete('price');
    const colAlb = CollectionManager.getAlbumInCollection(album) ?? album;
    const prevPrice =
      Helpers.parsePrice(Helpers.priceToString(colAlb.cote)) ?? '';
    const newPrice = Helpers.parsePrice(price);
    if (newPrice == null) {
      // Keeps the text typed to let the user fix it (a refresh does not replace it)
      editedFields.current.add('price');
      setSaveStatus('price', 'invalid');
      return;
    }
    setPrice(Helpers.priceToString(newPrice));
    if (newPrice != prevPrice) {
      if (!Helpers.checkConnection()) {
        setPrice(Helpers.priceToString(colAlb.cote));
        setSaveStatus('price', 'error');
        return;
      }
      setSaveStatus('price', 'saving');
      CollectionManager.setAlbumPrice(album, newPrice, result => {
        if (result.error) {
          setPrice(Helpers.priceToString(colAlb.cote));
          setSaveStatus('price', 'error');
        } else {
          setSaveStatus('price', 'saved');
        }
      });
    }
  };

  const getUserRating = () => {
    // Use the cached user rating for albums in collection
    const userRating = CollectionManager.getUserRating(album);
    if (userRating) {
      return userRating.note > 0 ? userRating.note : null;
    }
    // Otherwise, look for it in the album comments
    let rate = -1;
    comments.forEach(entry => {
      if (entry.username == global.login) {
        rate = entry.NOTE;
      }
    });
    return rate > 0 ? rate : null;
  };

  // Message under a field which could not be saved
  const renderSaveError = message =>
    message ? (
      <Text
        testID="save-error"
        accessibilityLiveRegion="polite"
        style={[styles.saveError, {color: theme.accent}]}>
        {message}
      </Text>
    ) : null;

  const keyExtractor = useCallback(
    (item, index) => Helpers.getAlbumUID(item),
    [],
  );

  const renderSimil = useCallback(
    ({item, index}) => (
      <TouchableOpacity
        key={index}
        onPress={() => openAlbum(navigation, item, false, () => similAlbums)}
        title={item.TITRE_TOME}>
        <View style={{flexDirection: 'column', width: 110}}>
          <CoverImage item={item} category={1} />
          <Text
            numberOfLines={1}
            textBreakStrategy="balanced"
            style={{
              width: 110,
              fontSize: 12,
              paddingLeft: 4,
              paddingRight: 4,
              color: theme.text,
            }}>
            {item.TITRE_TOME}
          </Text>
        </View>
      </TouchableOpacity>
    ),
    [navigation, similAlbums, theme.text],
  );

  const renderAuthorRows = () => {
    const groups = Helpers.getAlbumAuthorsByRole(album);
    if (groups.length === 0) {
      return null;
    }
    return (
      <View>
        {groups.map(({label, roles, authors}) => (
          <View key={label} style={styles.authorRow}>
            <Text style={[styles.authorNames, {color: theme.text}]}>
              {authors.map((auteur, index) => (
                <Text key={index}>
                  {index > 0 ? ', ' : ''}
                  {Helpers.isPlaceholderAuthor(auteur.name) ? (
                    <Text style={{color: theme.muted, fontStyle: 'italic'}}>
                      {auteur.name}
                    </Text>
                  ) : (
                    <Text onPress={() => onPressAuteur(auteur)}>
                      {Helpers.reverseAuteurName(auteur.name)}
                    </Text>
                  )}
                </Text>
              ))}
            </Text>
            <View style={styles.authorRole}>
              {roles.map(role => (
                <Icon
                  key={role}
                  name={AUTHOR_ROLE_ICONS[role]}
                  size={13}
                  color={theme.accent}
                />
              ))}
              <Text style={[styles.authorRoleText, {color: theme.muted}]}>
                {label}
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  };

  const renderDetails = () => {
    const parution = Helpers.getDateParutionAlbum(album);
    const parutionIso = album.DTE_PARUTION ?? album.DATE_PARUTION_EDITION;
    const isUpcoming =
      !!parutionIso &&
      parutionIso > Helpers.getNowDateString().substring(0, 10);
    const ean = album.EAN_EDITION
      ? 'EAN ' + album.EAN_EDITION
      : album.ISBN_EDITION
      ? 'ISBN ' + album.ISBN_EDITION
      : null;
    const hasCollection =
      album.NOM_COLLECTION && album.NOM_COLLECTION !== '<N/A>';
    return (
      <View style={styles.details}>
        <View style={styles.tiles}>
          {album.NOM_EDITION ? (
            <DetailTile icon="domain" caption="Édition" theme={theme}>
              {album.NOM_EDITION}
            </DetailTile>
          ) : null}
          {parution ? (
            <DetailTile
              icon={isUpcoming ? 'calendar-clock' : 'calendar-blank-outline'}
              caption={isUpcoming ? 'À paraître' : 'Parution'}
              theme={theme}
              accent={isUpcoming}>
              {parution}
            </DetailTile>
          ) : null}
          {parseFloat(album.PRIX_BDNET) > 0 ? (
            <DetailTile
              icon="tag-outline"
              caption="Prix constaté"
              theme={theme}>
              {Helpers.priceToString(album.PRIX_BDNET)} €
            </DetailTile>
          ) : null}
          {album.DATE_AJOUT ? (
            <DetailTile
              icon="calendar-plus"
              caption="Dans ma collection"
              theme={theme}>
              {Helpers.dateToString(album.DATE_AJOUT)}
            </DetailTile>
          ) : null}
        </View>

        {hasCollection || album.COMMENT_EDITION ? (
          <View style={styles.tags}>
            {hasCollection ? (
              <Text
                style={[
                  styles.tag,
                  {backgroundColor: theme.chip, color: theme.text},
                ]}>
                Collection {album.NOM_COLLECTION}
              </Text>
            ) : null}
            {album.COMMENT_EDITION ? (
              <Text
                style={[
                  styles.tag,
                  {backgroundColor: theme.chip, color: theme.text},
                ]}>
                {album.COMMENT_EDITION}
              </Text>
            ) : null}
          </View>
        ) : null}

        {ean || global.showBDovoreIds ? (
          <Text selectable style={[styles.identifiers, {color: theme.muted}]}>
            {[
              ean,
              global.showBDovoreIds
                ? 'ID-BDovore ' +
                  album.ID_TOME +
                  ' · série ' +
                  album.ID_SERIE +
                  ' · édition ' +
                  album.ID_EDITION
                : null,
            ]
              .filter(Boolean)
              .join('   ·   ')}
          </Text>
        ) : null}
      </View>
    );
  };

  const onShowAlbumImage = () => {
    navigation.push('Image', {
      source: APIManager.getAlbumCoverURL(album),
      copyright: Helpers.getAlbumCopyright(album),
    });
  };

  const onShowComments = () => {
    if (filteredComments().length > 0) {
      setShowComments(true);
    }
  };

  const openContribution = async body => {
    if (!global.isConnected) {
      return;
    }
    try {
      const url = await AuthManager.openWeb(body);
      await Linking.openURL(url);
    } catch (error) {
      Helpers.showToast(true, error.message);
    }
  };

  const onSubmitChanges = () =>
    openContribution({type: 'correction', id_edition: album.ID_EDITION});
  const onSubmitNewEdition = () =>
    openContribution({type: 'edition', id_tome: album.ID_TOME});

  // The blurred cover background needs the cover to be downloadable
  const canShowCoverBackground =
    global.isConnected &&
    !(global.imageOnWifi && !SettingsManager.isWifiConnected());

  const getTomeLabel = () => {
    const serie = CollectionManager.getSerieInCollection(album.ID_SERIE);
    const nbTomes = serie && serie.NB_TOME ? serie.NB_TOME : 0;
    return 'Tome ' + album.NUM_TOME + (nbTomes ? ' / ' + nbTomes : '');
  };

  // Déplie/replie les infos de l'exemplaire (date d'achat, prix, mémo, prêt)
  const onToggleCopyDetails = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (showMore) {
      setShowBorrowerInfos(false);
      setShowComment(false);
    }
    setShowMore(!showMore);
  };

  const onRefresh = () => {
    const isInCollec = CollectionManager.isAlbumInCollection(album);
    setIsAlbumInCollection(isInCollec);

    if (!isInCollec) {
      setShowMore(false);
      setShowBorrowerInfos(false);
      setShowComment(false);
    } else {
      // Refresh album parameters when album flags are changed in the markers component
      const colAlb = CollectionManager.getAlbumInCollection(album) ?? album;
      setIsBorrowed(colAlb.FLG_PRET === 'O');
      if (!isEdited('borrower')) {
        setBorrower(colAlb.NOM_PRET);
      }
      if (!isEdited('borrowerEmail')) {
        setBorrowerEmail(colAlb.EMAIL_PRET);
      }
      if (!isEdited('comment')) {
        setComment(colAlb.comment);
      }
      setPurchaseDate(
        colAlb.DATE_ACHAT ? colAlb.DATE_ACHAT.substring(0, 10) : '',
      );
      if (!isEdited('price')) {
        setPrice(Helpers.priceToString(colAlb.cote));
      }
    }
  };

  const userRating = getUserRating();

  // Many albums are only named after their serie, already written above: the
  // volume is their title
  const albumTitle = Helpers.getAlbumTitle(album);
  const isVolumeTitle = album.NUM_TOME > 0 && albumTitle === album.NOM_SERIE;
  const title = isVolumeTitle ? getTomeLabel() : albumTitle;
  // A one shot is named as its serie: written once, as the title
  const serieLabel =
    title !== album.NOM_SERIE
      ? album.NOM_SERIE
      : dontShowSerieScreen
      ? null
      : 'Voir la série';
  return (
    <View style={CommonStyles.screenStyle}>
      {/* Changes to the collection are not possible offline */}
      <OfflineBanner navigation={navigation} />
      {/* Scrolls the focused field (price, loan...) above the virtual keyboard,
          also on Android 15+ where the window is no longer resized for it */}
      <KeyboardAwareScrollView
        style={{margin: 0}}
        bottomOffset={24}
        keyboardShouldPersistTaps="handled">
        {/* Header, over a blurred copy of the cover */}
        <View style={styles.hero}>
          {canShowCoverBackground ? (
            <Image
              source={{uri: APIManager.getAlbumCoverURL(album)}}
              blurRadius={25}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: theme.screen,
                opacity: canShowCoverBackground ? 0.72 : 1,
              },
            ]}
          />
          {/* Cover, with the main information beside */}
          <View style={styles.heroCard}>
            <TouchableOpacity
              onPress={onShowAlbumImage}
              accessibilityRole="imagebutton"
              accessibilityLabel="Agrandir la couverture"
              accessibilityActions={browseActions}
              onAccessibilityAction={({nativeEvent}) =>
                onBrowse?.(nativeEvent.actionName === 'next' ? 1 : -1)
              }
              style={styles.heroCover}>
              <CoverImage item={album} category={1} style={coverStyle} />
            </TouchableOpacity>
            <View testID="hero-infos" style={styles.heroInfos}>
              {album.NOM_SERIE && serieLabel ? (
                <TouchableOpacity
                  testID="hero-serie"
                  disabled={!!dontShowSerieScreen}
                  onPress={onShowSerieScreen}
                  accessibilityRole={dontShowSerieScreen ? 'text' : 'link'}
                  hitSlop={8}
                  style={styles.serieRow}>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.serieName,
                      {color: dontShowSerieScreen ? theme.text : theme.link},
                    ]}>
                    {serieLabel}
                  </Text>
                  {dontShowSerieScreen ? null : (
                    <Icon name="chevron-right" size={20} color={theme.link} />
                  )}
                </TouchableOpacity>
              ) : null}
              <Text
                testID="hero-title"
                style={[
                  styles.heroTitle,
                  title.length > LongTitleLength && styles.heroLongTitle,
                  {color: theme.text},
                ]}>
                {title}
              </Text>
              {album.NUM_TOME > 0 && !isVolumeTitle ? (
                <Text style={[styles.heroText, {color: theme.text}]}>
                  {getTomeLabel()}
                </Text>
              ) : null}
              {album.MOYENNE_NOTE_TOME || filteredComments().length > 0 ? (
                <View style={styles.heroRating}>
                  {album.MOYENNE_NOTE_TOME ? (
                    <View style={styles.heroRatingItem}>
                      <Icon
                        name="star"
                        size={18}
                        color={CommonStyles.ratingStarColor.color}
                      />
                      <Text style={[styles.heroValue, {color: theme.text}]}>
                        {(parseFloat(album.MOYENNE_NOTE_TOME) / 2).toFixed(1)}
                      </Text>
                      {album.NB_NOTE_TOME > 0 ? (
                        <Text style={{color: theme.text}}>
                          ({album.NB_NOTE_TOME})
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                  {filteredComments().length > 0 ? (
                    <TouchableOpacity
                      testID="hero-comments"
                      onPress={onShowComments}
                      accessibilityRole="button"
                      hitSlop={{top: 12, bottom: 12, left: 6, right: 12}}
                      style={styles.heroRatingItem}>
                      <Icon
                        name="BDovoreIcons/comments"
                        size={16}
                        color={theme.link}
                      />
                      <Text style={[styles.heroValue, {color: theme.link}]}>
                        {filteredComments().length} avis
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </View>
          </View>

          {/* Status of the album, and own rating once in the collection */}
          <View style={styles.heroButtons}>
            <AlbumMarkers
              part="status"
              style={styles.heroStatus}
              item={album}
              reduceMode={false}
              showExclude={
                CollectionManager.getNbOfUserAlbumsInSerie(album.ID_SERIE) > 0
              }
              refreshCallback={onRefresh}
            />
            {isAlbumInCollection && global.isConnected ? (
              <StatusButton
                testID="user-rating"
                icon={userRating != null ? 'star' : 'star-plus-outline'}
                iconColor={theme.link}
                text={
                  userRating != null
                    ? 'Ma note : ' + (userRating / 2).toFixed(1)
                    : 'Noter'
                }
                onPress={() => setShowUserComment(true)}
              />
            ) : null}
          </View>
        </View>

        {isAlbumInCollection ? (
          <CollapsableSection sectionName="Collection" icon="bookshelf">
            <View
              flexDirection="row"
              style={{
                justifyContent: 'space-between',
                alignItems: 'center',
                flex: 1,
              }}>
              <AlbumMarkers
                style={{flex: 0, width: '100%', marginBottom: -10}}
                part="copy"
                item={album}
                reduceMode={false}
                refreshCallback={onRefresh}
              />
            </View>
            <CopyDetailsToggle
              expanded={showMore}
              onPress={onToggleCopyDetails}
              summary={getCopySummary({
                price,
                purchaseDate,
                comment,
                isBorrowed,
              })}
            />
            {showMore ? <View style={{marginTop: 5}} /> : null}
            {showMore &&
            isBorrowed &&
            (borrower || borrowerEmail || showBorrowerInfos) ? (
              <View style={styles.attributeRow}>
                <Text style={CommonStyles.defaultText}>Emprunteur :</Text>
                <AttributeInput
                  multiline={false}
                  status={saveStatus('borrower')}
                  placeholder="Nom"
                  numberOfLines={1}
                  editable
                  autoComplete="name"
                  textContentType="none"
                  autoCapitalize="sentences"
                  style={styles.attributeInput}
                  onChangeText={name => {
                    onEdited('borrower');
                    setBorrower(name);
                    setShowBorrowerInfos(true);
                  }}
                  onEndEditing={onSaveBorrower}
                  onSubmitEditing={onSaveBorrower}
                  value={borrower}
                  autoFocus={false}
                />
                <AttributeInput
                  multiline={false}
                  status={saveStatus('borrowerEmail')}
                  placeholder="Email / Tel"
                  numberOfLines={1}
                  editable
                  autoComplete="email"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoCapitalize="none"
                  style={styles.attributeInput}
                  onChangeText={email => {
                    onEdited('borrowerEmail');
                    setBorrowerEmail(email);
                    setShowBorrowerInfos(true);
                  }}
                  onEndEditing={onSaveBorrowerEmail}
                  onSubmitEditing={onSaveBorrowerEmail}
                  value={borrowerEmail}
                  autoFocus={false}
                />
              </View>
            ) : null}
            {showMore &&
            isBorrowed &&
            !borrower &&
            !borrowerEmail &&
            !showBorrowerInfos ? (
              <Text
                style={[CommonStyles.linkText, {marginTop: 10}]}
                onPress={() => setShowBorrowerInfos(true)}>
                Ajouter les infos emprunteur
              </Text>
            ) : null}
            {showMore && isBorrowed
              ? renderSaveError(
                  saveStatus('borrower') === 'error' ||
                    saveStatus('borrowerEmail') === 'error'
                    ? SaveErrorMessages.borrower
                    : null,
                )
              : null}
            {showMore ? (
              // Purchase date and price, on two lines when the screen is narrow
              <View style={styles.purchaseRow}>
                <View style={styles.purchaseGroup}>
                  <Text style={CommonStyles.defaultText}>Acheté le :</Text>
                  {Platform.OS === 'ios' ? (
                    <DateTimePicker
                      value={Helpers.isoToDate(purchaseDate)}
                      mode="date"
                      display="compact"
                      locale="fr-FR"
                      maximumDate={new Date()}
                      themeVariant={global.isDarkMode ? 'dark' : 'light'}
                      onValueChange={onPurchaseDateChange}
                      style={{marginLeft: 5}}
                    />
                  ) : (
                    <TouchableOpacity
                      onPress={onShowPurchaseDatePicker}
                      title="Date d'achat"
                      accessibilityRole="button"
                      accessibilityLabel={
                        purchaseDate
                          ? `Date d'achat : ${Helpers.convertDate(
                              purchaseDate,
                            )}`
                          : "Date d'achat"
                      }
                      style={[
                        styles.dateField,
                        {
                          backgroundColor: theme.field,
                          borderColor:
                            saveStatus('purchaseDate') === 'error'
                              ? theme.accent
                              : 'transparent',
                        },
                      ]}>
                      <Text
                        style={[
                          styles.dateText,
                          {color: purchaseDate ? theme.text : theme.muted},
                        ]}>
                        {purchaseDate
                          ? Helpers.convertDate(purchaseDate)
                          : 'JJ/MM/AAAA'}
                      </Text>
                      {/* The calendar gives way to the saving status */}
                      <SaveStatusIcon
                        testID="purchase-date-status"
                        status={saveStatus('purchaseDate')}
                        style={styles.dateStatus}
                        idle={
                          <Icon name="calendar" size={18} color={theme.muted} />
                        }
                      />
                    </TouchableOpacity>
                  )}
                  {Platform.OS === 'ios' ? (
                    <SaveStatusIcon
                      testID="purchase-date-status"
                      status={saveStatus('purchaseDate')}
                      style={styles.dateStatus}
                      idle={<View />}
                    />
                  ) : null}
                </View>
                <View style={styles.purchaseGroup}>
                  <Text style={CommonStyles.defaultText}>Prix/cote :</Text>
                  <PriceField
                    value={price}
                    status={saveStatus('price')}
                    onChangeText={text => {
                      onEdited('price');
                      setPrice(text);
                      if (
                        saveStatus('price') === 'invalid' ||
                        saveStatus('price') === 'error'
                      ) {
                        setSaveStatus('price', null);
                      }
                    }}
                    onSave={onSavePrice}
                  />
                </View>
              </View>
            ) : null}
            {showMore && saveStatus('purchaseDate') === 'error'
              ? renderSaveError(SaveErrorMessages.purchaseDate)
              : null}
            {showMore
              ? renderSaveError(PriceFieldMessages[saveStatus('price')])
              : null}
            {showMore && (comment || showComment) ? (
              <View style={[styles.attributeRow, styles.memoRow]}>
                <Text style={[CommonStyles.defaultText, styles.memoLabel]}>
                  Mémo :
                </Text>
                <AttributeInput
                  multiline={true}
                  status={saveStatus('comment')}
                  placeholder="Entrez vos remarques ici"
                  editable
                  textContentType="none"
                  autoCapitalize="sentences"
                  style={styles.attributeInput}
                  onChangeText={text => {
                    onEdited('comment');
                    setComment(text ?? '');
                    setShowComment(true);
                  }}
                  onEndEditing={onSaveComment}
                  returnKeyType="done"
                  //onSubmitEditing={onSaveComment}
                  value={comment}
                  autoFocus={false}
                />
              </View>
            ) : null}
            {showMore && !comment && !showComment ? (
              <TouchableOpacity
                onPress={() => setShowComment(true)}
                accessibilityRole="button"
                style={[
                  styles.actionButton,
                  styles.memoButton,
                  {backgroundColor: theme.chip},
                ]}>
                <Icon name="note-plus-outline" size={16} color={theme.accent} />
                <Text style={[styles.actionText, {color: theme.accent}]}>
                  Ajouter un mémo privé
                </Text>
              </TouchableOpacity>
            ) : null}
            {showMore && saveStatus('comment') === 'error'
              ? renderSaveError(SaveErrorMessages.comment)
              : null}
          </CollapsableSection>
        ) : null}

        <CollapsableSection
          sectionName="Infos Album"
          icon="information-outline">
          {/* Authors (one line per role), with the genre and the editions beside */}
          <View style={styles.authorsRow}>
            <View style={styles.authorsColumn}>{renderAuthorRows()}</View>
            <View style={styles.tagsColumn}>
              {album.NOM_GENRE ? (
                <Text
                  style={[
                    styles.tag,
                    {backgroundColor: theme.chip, color: theme.text},
                  ]}>
                  {album.NOM_GENRE}
                </Text>
              ) : null}
              {Helpers.isAlbumBW(album) ? (
                <Text
                  style={[
                    styles.tag,
                    {backgroundColor: theme.chip, color: theme.text},
                  ]}>
                  N&B
                </Text>
              ) : null}
              {albumEditionsData.length > 1 ? (
                <TouchableOpacity
                  onPress={onShowEditionsChooser}
                  style={[
                    styles.chipButton,
                    {backgroundColor: theme.activeBg},
                  ]}>
                  <Icon name="layers-outline" size={14} color={theme.accent} />
                  <Text style={[styles.chipButtonText, {color: theme.accent}]}>
                    {albumEditionsData.length} éditions
                  </Text>
                  <Icon name="chevron-down" size={16} color={theme.accent} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Edition details */}
          {renderDetails()}

          {/* Contribution actions */}
          <View style={styles.actions}>
            <TouchableOpacity
              onPress={onSubmitChanges}
              title="Proposer une correction"
              style={[styles.actionButton, {backgroundColor: theme.chip}]}>
              <Icon
                name="comment-edit-outline"
                size={16}
                color={theme.accent}
              />
              <Text style={[styles.actionText, {color: theme.accent}]}>
                Corriger
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onSubmitNewEdition}
              title="Proposer une nouvelle édition"
              style={[styles.actionButton, {backgroundColor: theme.chip}]}>
              <Icon
                name="comment-plus-outline"
                size={16}
                color={theme.accent}
              />
              <Text style={[styles.actionText, {color: theme.accent}]}>
                Nouvelle édition
              </Text>
            </TouchableOpacity>
          </View>
        </CollapsableSection>

        {album.HISTOIRE_TOME ? (
          <CollapsableSection sectionName="Synopsis" icon="text-box-outline">
            <Text style={[CommonStyles.defaultText, {textAlign: 'justify'}]}>
              {Helpers.removeHTMLTags(album.HISTOIRE_TOME)}
            </Text>
          </CollapsableSection>
        ) : null}

        {!global.hideSponsoredLinks && global.isConnected ? (
          <CollapsableSection
            sectionName="Acheter en ligne"
            icon="cart-outline">
            <AchatSponsorIcon album={album} />
          </CollapsableSection>
        ) : null}

        {similAlbums.length > 0 ? (
          <CollapsableSection
            sectionName="À voir aussi"
            icon="lightbulb-on-outline">
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              legacyImplementation={false}
              data={similAlbums}
              renderItem={renderSimil}
              keyExtractor={keyExtractor}
              style={{height: 170}}
            />
          </CollapsableSection>
        ) : null}

        {/* Editions chooser */}
        <OptionSheet
          isVisible={showEditionsChooser}
          visibleSetter={setShowEditionsChooser}
          title="Éditions"
          options={albumEditionsData.map((item, index) => ({
            key: index,
            label: item.NOM_EDITION,
            subtitle:
              [Helpers.getDateParutionAlbum(item), item.COMMENT_EDITION]
                .filter(Boolean)
                .join(' · ') || null,
          }))}
          selectedKey={editionIndex}
          onSelect={onChooseEdition}
        />
      </KeyboardAwareScrollView>

      {/* Comments */}
      <CommentsPanel
        comments={filteredComments()}
        isVisible={showComments}
        visibleSetter={setShowComments}
      />

      {/* Comments */}
      <UserCommentPanel
        album={album}
        isVisible={showUserComment}
        visibleSetter={setShowUserComment}
        comments={comments}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 12,
    gap: 12,
    overflow: 'hidden',
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroCover: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  heroInfos: {
    flex: 1,
    gap: 5,
  },
  heroTitle: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '700',
  },
  heroLongTitle: {
    fontSize: 17,
    lineHeight: 22,
  },
  heroText: {
    fontSize: 14,
    lineHeight: 19,
  },
  heroRating: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 14,
    rowGap: 4,
  },
  heroRatingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  heroButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  heroStatus: {
    flexShrink: 1,
  },
  serieRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  serieName: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '700',
  },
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
  authorsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  authorsColumn: {
    flex: 1,
  },
  tagsColumn: {
    maxWidth: '50%',
    alignItems: 'flex-end',
    gap: 6,
    marginTop: 4,
  },
  authorRow: {
    paddingVertical: 4,
  },
  authorNames: {
    fontSize: 15,
    fontWeight: '600',
  },
  authorRole: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 1,
  },
  authorRoleText: {
    fontSize: 12,
    marginLeft: 4,
  },
  details: {
    marginTop: 12,
  },
  purchaseRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 10,
    rowGap: 8,
    marginTop: 10,
  },
  purchaseGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // As the price beside (see PriceField)
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    marginLeft: 8,
    paddingLeft: 8,
    paddingRight: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  dateText: {fontSize: 15},
  dateStatus: {
    width: 20,
    marginLeft: 2,
  },
  attributeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  memoRow: {
    alignItems: 'flex-start',
  },
  memoLabel: {
    marginTop: 8,
  },
  attributeInput: {
    flex: 1,
    marginLeft: 8,
  },
  saveError: {
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tileText: {
    flex: 1,
    marginLeft: 8,
  },
  tileValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  tileCaption: {
    fontSize: 11,
    marginTop: 1,
  },
  chipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipButtonText: {
    fontSize: 12,
    fontWeight: '700',
    marginHorizontal: 4,
  },
  identifiers: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 10,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 12,
    marginBottom: 4,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  memoButton: {alignSelf: 'center', marginTop: 10},
  actionText: {
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 6,
  },
});

export default AlbumScreen;
