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

import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {Icon} from '../components/Icon';
import {MenuCard, MenuSheet} from '../components/MenuSheet';
import {windowHeight} from '../styles/CommonStyles';
import {getMenuTheme} from '../styles/MenuTheme';
import {RatingStars} from '../components/RatingStars';
import * as APIManager from '../api/APIManager';
import CollectionManager from '../api/CollectionManager';
import * as Helpers from '../api/Helpers';
import {useLatestCallback} from '../hooks/useLatestCallback';

function MakeComment(album, comment, rate) {
  return {
    COMMENT: comment,
    DTE_POST: Helpers.getNowDateString(),
    ID_SERIE: album.ID_SERIE,
    ID_TOME: album.ID_TOME,
    IMG_COUV: album.IMG_COUV,
    NOM_SERIE: album.NOM_SERIE ?? '',
    NOTE: rate,
    NUM_TOME: album.NUM_TOME,
    TITRE_TOME: album.TITRE_TOME ?? '',
    user_id: '???',
    username: global.login,
  };
}

// Message of an error given by the server request (a boolean for an HTTP error)
function errorMessage(error) {
  if (!error) {
    return '';
  }
  return error === true
    ? "Le serveur n'a pas pu traiter la demande. Réessayez plus tard."
    : String(error);
}

function UserCommentPanel({album, comments, isVisible, visibleSetter}) {
  const theme = getMenuTheme();

  const [comment, setComment] = useState('');
  const [errortext, setErrortext] = useState('');
  const [hasExistingRating, setHasExistingRating] = useState(false);
  const [loading, setLoading] = useState(null); // null, 'save' ou 'delete'
  const [rate, setRate] = useState(5);

  const tome =
    (album.NUM_TOME > 0 ? 'T' + album.NUM_TOME + ' - ' : '') + album.TITRE_TOME;

  // Fills the form with the current rating of the user, each time the panel
  // is shown (stable, uses the current album and comments)
  const initForm = useLatestCallback(() => {
    let userComment = '';
    let userRate = 5;
    let hasExisting = false;
    // Use the cached user rating for albums in collection,
    // otherwise look for it in the album comments
    const userRating = CollectionManager.getUserRating(album);
    if (userRating && userRating.note > 0) {
      userComment = userRating.comment ?? '';
      userRate = userRating.note;
      hasExisting = true;
    } else {
      comments.forEach(entry => {
        if (entry.username == global.login) {
          userComment = entry.COMMENT;
          userRate = entry.NOTE;
          hasExisting = true;
        }
      });
    }
    setComment(userComment ?? '');
    setRate(userRate / 2);
    setHasExistingRating(hasExisting);
    setErrortext('');
  });

  useEffect(() => {
    initForm();
  }, [isVisible, initForm]);

  // Note sent to the server: an integer from 1 to 10 (half stars). A note of
  // 0 would remove the rating.
  const serverNote = Math.min(10, Math.max(1, Math.round(rate * 2)));

  const onSaveComment = () => {
    setLoading('save');
    setErrortext('');
    APIManager.sendAlbumComment(
      album.ID_TOME,
      onCommentSaved,
      serverNote,
      comment,
    )
      .then(() => {})
      .catch(() => {});
  };

  const onCommentSaved = result => {
    setErrortext(errorMessage(result.error));
    setLoading(null);
    if (!result.error) {
      CollectionManager.setUserRating(album, serverNote, comment);
      // Add the updated or new comment into the local/temporary copy of album comments
      const existingComment = comments.find(
        item => item.username == global.login,
      );
      if (existingComment) {
        existingComment.COMMENT = comment;
        existingComment.NOTE = serverNote;
        existingComment.DTE_POST = Helpers.getNowDateString();
      } else {
        comments.unshift(MakeComment(album, comment, serverNote));
      }
      visibleSetter(false);
    }
  };

  const onDeleteComment = () => {
    setLoading('delete');
    setErrortext('');
    APIManager.sendAlbumComment(album.ID_TOME, onDeleteCommentSaved, 0, '')
      .then(() => {})
      .catch(() => {});
  };

  const onDeleteCommentSaved = result => {
    setErrortext(errorMessage(result.error));
    setLoading(null);
    if (!result.error) {
      CollectionManager.setUserRating(album, 0, '');
      // Remove the user comment from the local/temporary copy of album comments
      const existingCommentIndex = comments.findIndex(
        item => item.username == global.login,
      );
      if (existingCommentIndex >= 0) {
        comments.splice(existingCommentIndex, 1);
      }
      visibleSetter(false);
    }
  };

  return (
    <MenuSheet
      isVisible={isVisible}
      visibleSetter={visibleSetter}
      title={hasExistingRating ? 'Modifier mon avis' : 'Donner mon avis'}
      subtitle={tome}
      style={Platform.OS === 'ios' ? {minHeight: windowHeight * 0.95} : null}>
      <MenuCard style={styles.card}>
        <Text style={[styles.label, {color: theme.muted}]}>VOTRE NOTE</Text>
        <View style={styles.rating}>
          <RatingStars
            note={rate}
            editable={true}
            callback={setRate}
            showRate
            tintColor={theme.card}
            imageSize={28}
          />
        </View>
      </MenuCard>

      <MenuCard style={styles.card}>
        <Text style={[styles.label, {color: theme.muted}]}>
          VOTRE COMMENTAIRE
        </Text>
        <TextInput
          multiline={true}
          placeholder={"Qu'avez-vous pensé de cet album ?"}
          placeholderTextColor={theme.muted}
          numberOfLines={10}
          editable
          textContentType="none"
          autoCapitalize="sentences"
          style={[
            styles.input,
            {color: theme.text, backgroundColor: theme.chip},
          ]}
          onChangeText={setComment}
          value={comment}
          autoFocus={true}
        />
      </MenuCard>

      {errortext ? (
        <View style={styles.error}>
          <Icon name="alert-circle-outline" size={18} color={theme.accent} />
          <Text style={[styles.errorText, {color: theme.accent}]}>
            {errortext}
          </Text>
        </View>
      ) : null}

      <Pressable
        onPress={onSaveComment}
        disabled={!!loading}
        style={({pressed}) => [
          styles.button,
          {backgroundColor: theme.accent},
          (pressed || loading) && {opacity: 0.7},
        ]}>
        {loading === 'save' ? (
          <ActivityIndicator color="white" />
        ) : (
          <>
            <Icon name="check" size={20} color="white" />
            <Text style={[styles.buttonText, {color: 'white'}]}>
              Enregistrer
            </Text>
          </>
        )}
      </Pressable>

      {hasExistingRating ? (
        <Pressable
          onPress={onDeleteComment}
          disabled={!!loading}
          style={({pressed}) => [
            styles.button,
            {backgroundColor: theme.chip},
            (pressed || loading) && {opacity: 0.7},
          ]}>
          {loading === 'delete' ? (
            <ActivityIndicator color={theme.accent} />
          ) : (
            <>
              <Icon name="delete-outline" size={20} color={theme.accent} />
              <Text style={[styles.buttonText, {color: theme.accent}]}>
                Supprimer mon avis
              </Text>
            </>
          )}
        </Pressable>
      ) : null}
    </MenuSheet>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 12,
    marginTop: 12,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  rating: {
    alignItems: 'center',
    marginTop: 8,
  },
  input: {
    height: 160,
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginHorizontal: 4,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    marginLeft: 6,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: 14,
    marginTop: 12,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 8,
  },
});

export default UserCommentPanel;
