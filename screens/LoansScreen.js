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

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Linking,
  Pressable,
  SectionList,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import CollectionManager from '../api/CollectionManager';
import * as Helpers from '../api/Helpers';
import {
  formatLoanReminder,
  groupLoansByBorrower,
  loanReminderMailUrl,
  loansSummary,
} from '../api/Loans';
import {openAlbum} from '../components/AlbumInfo';
import {CoverImage} from '../components/CoverImage';
import {Icon} from '../components/Icon';
import {SectionHeader, SectionHeaderButton} from '../components/SectionHeader';
import {useLatestCallback} from '../hooks/useLatestCallback';
import {useReturnToAlbum} from '../hooks/useReturnToAlbum';
import {CommonStyles} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';

const CoverWidth = 48;
const CoverHeight = Math.round((CoverWidth * 244) / 180);

// Groups of the albums lent, from the local collection (copies: an album may
// be removed while the screen is shown)
const loadGroups = () =>
  groupLoansByBorrower(
    [...CollectionManager.getLentAlbums()].map(Helpers.toDict),
  );

// Albums lent, grouped by borrower, with a button to mark each one as
// returned (until the screen is left, it stays in the list to cancel it) and
// one to send a reminder to the borrower. Reached from the Plus menu and the
// dashboard; it works offline, but marking an album as returned needs the
// connection.
function LoansScreen({navigation}) {
  const [groups, setGroups] = useState(loadGroups);
  // Albums returned while the screen is shown: uid => {borrower, email}
  const [returned, setReturned] = useState(() => new Map());

  const refresh = useCallback(() => {
    setGroups(loadGroups());
    setReturned(new Map());
  }, []);

  useEffect(
    () => navigation.addListener('focus', refresh),
    [navigation, refresh],
  );

  // Albums still lent of a group
  const lentAlbums = useCallback(
    group =>
      group.albums.filter(album => !returned.has(Helpers.getAlbumUID(album))),
    [returned],
  );

  const sections = useMemo(
    () => groups.map(group => ({...group, data: group.albums})),
    [groups],
  );
  // Albums shown, in their order: the album sheet goes from one to the other
  const getShownAlbums = useLatestCallback(() =>
    sections.flatMap(group => group.data),
  );
  const sectionListRef = useRef();
  const onScrollToIndexFailed = useReturnToAlbum(
    navigation,
    sectionListRef,
    getShownAlbums,
    {sections},
  );
  const summary = useMemo(
    () =>
      loansSummary(
        groups.map(group => ({...group, albums: lentAlbums(group)})),
      ),
    [groups, lentAlbums],
  );

  const canChange = () =>
    Helpers.checkConnectionToEdit(
      'Le prêt ne peut pas être modifié hors connexion.',
    );

  const setReturnedAlbum = (uid, loan) =>
    setReturned(previous => {
      const next = new Map(previous);
      if (loan) {
        next.set(uid, loan);
      } else {
        next.delete(uid);
      }
      return next;
    });

  const onReturn = (album, group) => {
    if (!canChange()) {
      return;
    }
    const uid = Helpers.getAlbumUID(album);
    const loan = {
      borrower: album.NOM_PRET ?? '',
      email: album.EMAIL_PRET ?? '',
    };
    setReturnedAlbum(uid, loan);
    CollectionManager.setAlbumLendFlag(album, false, result => {
      if (result.error) {
        setReturnedAlbum(uid, null);
      }
    });
  };

  const onCancelReturn = album => {
    if (!canChange()) {
      return;
    }
    const uid = Helpers.getAlbumUID(album);
    const loan = returned.get(uid);
    setReturnedAlbum(uid, null);
    CollectionManager.lendAlbum(album, loan.borrower, loan.email, result => {
      if (result.error) {
        setReturnedAlbum(uid, loan);
      }
    });
  };

  const onReminder = async group => {
    const albums = lentAlbums(group);
    if (albums.length === 0) {
      return;
    }
    const lent = {...group, albums};
    if (group.email) {
      try {
        await Linking.openURL(loanReminderMailUrl(lent));
        return;
      } catch (error) {
        // No email app: shared as a text
      }
    }
    const {subject, text} = formatLoanReminder(lent);
    try {
      await Share.share({title: subject, message: text});
    } catch (error) {
      console.debug(error);
    }
  };

  const theme = getMenuTheme();

  const renderSectionHeader = ({section}) => (
    <SectionHeader
      title={section.borrower || 'Emprunteur non précisé'}
      icon={section.borrower ? 'account-outline' : 'account-question-outline'}
      count={lentAlbums(section).length}
      right={
        section.borrower && lentAlbums(section).length > 0 ? (
          <SectionHeaderButton
            icon={section.email ? 'email-outline' : 'share-variant-outline'}
            onPress={() => onReminder(section)}
            accessibilityLabel={'Envoyer un rappel à ' + section.borrower}
          />
        ) : null
      }
    />
  );

  const renderItem = ({item, section}) => {
    const isReturned = returned.has(Helpers.getAlbumUID(item));
    return (
      <Pressable
        onPress={() => openAlbum(navigation, item, false, getShownAlbums)}
        android_ripple={{color: theme.pressed}}
        style={[styles.row, {borderBottomColor: theme.separator}]}>
        <View style={[styles.album, isReturned && styles.returned]}>
          <CoverImage item={item} category={1} style={styles.cover} noResize />
          <View style={styles.texts}>
            <Text style={[styles.title, {color: theme.text}]} numberOfLines={2}>
              {Helpers.getAlbumName(item)}
            </Text>
            <Text
              style={[styles.serie, {color: theme.muted}]}
              numberOfLines={1}>
              {item.NOM_SERIE}
            </Text>
          </View>
        </View>
        {isReturned ? (
          <Pressable
            onPress={() => onCancelReturn(item)}
            accessibilityRole="button"
            accessibilityLabel={'Annuler le retour de ' + item.TITRE_TOME}
            style={({pressed}) => [
              styles.button,
              {backgroundColor: theme.chip},
              pressed && styles.pressed,
            ]}>
            <Icon name="undo" size={16} color={theme.text} />
            <Text style={[styles.buttonText, {color: theme.text}]}>
              Annuler
            </Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => onReturn(item, section)}
            accessibilityRole="button"
            accessibilityLabel={item.TITRE_TOME + ' rendu'}
            style={({pressed}) => [
              styles.button,
              {backgroundColor: theme.successBg},
              pressed && styles.pressed,
            ]}>
            <Icon name="check" size={16} color={theme.success} />
            <Text style={[styles.buttonText, {color: theme.success}]}>
              Rendu
            </Text>
          </Pressable>
        )}
      </Pressable>
    );
  };

  return (
    <View style={CommonStyles.screenStyle}>
      {groups.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="handshake-outline" size={56} color={theme.muted} />
          <Text style={[styles.emptyTitle, {color: theme.text}]}>
            Aucun album prêté
          </Text>
          <Text style={[styles.emptyText, {color: theme.muted}]}>
            Indiquez un prêt et le nom de l’emprunteur depuis la fiche d’un
            album de votre collection.
          </Text>
        </View>
      ) : (
        <SectionList
          ref={sectionListRef}
          sections={sections}
          onScrollToIndexFailed={onScrollToIndexFailed}
          keyExtractor={item => String(Helpers.getAlbumUID(item))}
          renderSectionHeader={renderSectionHeader}
          renderItem={renderItem}
          stickySectionHeadersEnabled
          ListHeaderComponent={
            <Text style={[styles.summary, {color: theme.muted}]}>
              {summary}
            </Text>
          }
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingBottom: 24,
  },
  summary: {
    fontSize: 13,
    marginHorizontal: 12,
    marginVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  album: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  returned: {
    opacity: 0.45,
  },
  cover: {
    width: CoverWidth,
    height: CoverHeight,
    borderRadius: 4,
  },
  texts: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
  },
  serie: {
    fontSize: 13,
    marginTop: 2,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  buttonText: {
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 5,
  },
  pressed: {
    opacity: 0.6,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginTop: 12,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 6,
  },
});

export default LoansScreen;
