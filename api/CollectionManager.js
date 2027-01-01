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

import * as APIManager from '../api/APIManager';
import * as AuthManager from '../api/AuthManager';
import {getCopyDetailParams, parseCopyDetail} from '../api/CopyDetails';
import * as Helpers from '../api/Helpers';
import {
  deleteLocalDatabase,
  deleteRealmDatabase,
  openLocalDatabase,
} from '../api/LocalDatabase';

const AlbumSchema = {
  _id: 'int',
  DATE_ACHAT: 'string?',
  DATE_AJOUT: 'string?',
  DTE_PARUTION: 'string?',
  EAN_EDITION: 'string?',
  EMAIL_PRET: 'string?',
  ETAGERE: 'string?',
  ETAT: 'int?',
  FLG_A_VENDRE: 'string?',
  FLG_ACHAT: 'string?',
  FLG_CADEAU: 'string?',
  FLG_DEDICACE: 'string?',
  FLG_FINI: 'string?',
  FLG_INT_TOME: 'string?',
  FLG_LU: 'string?',
  FLG_NUM: 'string?',
  FLG_PRET: 'string?',
  FLG_TETE: 'string?',
  FLG_TIRAGE_LIMITE: 'string?',
  FLG_TYPE_TOME: 'string?',
  HISTOIRE_TOME: 'string?',
  ID_COLLECTION: 'int?',
  ID_COLOR: 'int?',
  ID_COLOR_ALT: 'int?',
  ID_DESSIN: 'int?',
  ID_DESSIN_ALT: 'int?',
  ID_EDITEUR: 'int?',
  ID_EDITION: 'int',
  ID_GENRE: 'int?',
  ID_SCENAR: 'int?',
  ID_SCENAR_ALT: 'int?',
  ID_SERIE: 'int',
  ID_TOME: 'int',
  IMG_COUV: 'string?',
  ISBN_EDITION: 'string?',
  MOYENNE_NOTE_TOME: 'string?',
  USER_NOTE: 'int?',
  USER_COMMENT: 'string?',
  NB_NOTE_TOME: 'int?',
  NB_TIRAGE: 'int?',
  NBR_USER_ID_TOME: 'int?',
  NOM_COLLECTION: 'string?',
  NOM_EDITEUR: 'string?',
  NOM_EDITION: 'string?',
  NOM_GENRE: 'string?',
  NOM_PRET: 'string?',
  NOM_SERIE: 'string?',
  NUM_EXEMPLAIRE: 'string?',
  NUM_TOME: 'string?',
  ORIGINE: 'string?',
  PRIX_BDNET: 'string?',
  TITRE_TOME: 'string?',
  USER_ID: 'string?',
  VENDEUR: 'string?',
  annee_achat: 'string?',
  coapseudo: 'string?',
  comment: 'string?',
  copseudo: 'string?',
  cote: 'string?',
  deapseudo: 'string?',
  depseudo: 'string?',
  mois_achat: 'string?',
  scapseudo: 'string?',
  scpseudo: 'string?',
  IS_EXCLU: 'int?',
};

const SerieSchema = {
  ID_SERIE: 'int',
  FLG_FINI_SERIE: 'string?',
  HISTOIRE_SERIE: 'string?',
  ID_GENRE: 'int?',
  IMG_COUV_SERIE: 'string?',
  IS_EXCLU: 'int?',
  LIB_FLG_FINI_SERIE: 'string?',
  NB_ALBUM: 'int?',
  NB_NOTE_SERIE: 'int?',
  NB_TOME: 'int?',
  NB_TOME_FINAL: 'int?',
  NB_USER_ALBUM: 'int?',
  NOM_GENRE: 'string?',
  NOM_SERIE: 'string?',
  NOTE_SERIE: 'string?',
  ORIGINE: 'string?',
  TRI_SERIE: 'string?',
};

function createEntry(schema, item) {
  let album = {};
  for (const [key, value] of Object.entries(item)) {
    try {
      if (value != null && key in schema) {
        const keytype = schema[key] ?? '';
        if (keytype.startsWith('int')) {
          if (value == true) {
            album[key] = 1;
          } else if (value == false) {
            album[key] = 0;
          } else {
            album[key] = isNaN(parseInt(value, 10)) ? 0 : parseInt(value, 10);
          }
        } else if (keytype.startsWith('float')) {
          album[key] = parseFloat(value);
        } else if (keytype.startsWith('string')) {
          album[key] = value !== 'null' ? value : null;
        } else {
        }
      } else {
      }
    } catch (error) {
      console.debug(error);
    }
  }
  if (album.ID_EDITION && album.ID_TOME) {
    album._id = Helpers.getAlbumUID(item);
  }
  return album;
}

// Same as createEntry but all the optional fields missing in the item are
// explicitly set to null, so that updating an existing entry clears them.
function createFullEntry(schema, item) {
  const entry = createEntry(schema, item);
  for (const [key, type] of Object.entries(schema)) {
    if (!(key in entry) && type.endsWith('?')) {
      entry[key] = null;
    }
  }
  return entry;
}

// Primary keys of the tables synchronized with the server
const SyncedTables = {
  Series: 'ID_SERIE',
  Albums: '_id',
  Wishes: '_id',
};

// Tables of the local database (see LocalDatabase)
export const DatabaseSchemas = [
  {name: 'Albums', properties: AlbumSchema},
  {name: 'Series', properties: SerieSchema},
  {name: 'Wishes', properties: AlbumSchema},
].map(schema => ({...schema, primaryKey: SyncedTables[schema.name]}));

// Result of a sync step when the connection is lost during the sync: it is an
// error, so that the sync stops and the local timestamp is not updated (the
// collection would otherwise be considered up to date while incomplete)
const ConnectionLostResult = Object.freeze({
  items: [],
  done: true,
  error: 'Connexion perdue pendant la synchronisation de la collection.',
});

// Values of the personal attributes of an album that is not owned
const ResetAlbumValues = {
  comment: '',
  cote: '',
  DATE_ACHAT: '',
  EMAIL_PRET: '',
  NOM_PRET: '',
  FLG_ACHAT: 'N',
  FLG_CADEAU: 'N',
  FLG_DEDICACE: 'N',
  FLG_LU: 'N',
  FLG_NUM: 'N',
  FLG_PRET: 'N',
  FLG_TETE: 'N',
  ETAGERE: null,
  ETAT: null,
  VENDEUR: null,
  FLG_A_VENDRE: 'N',
  FLG_TIRAGE_LIMITE: 'N',
  NUM_EXEMPLAIRE: null,
  NB_TIRAGE: null,
};

class CCollectionManager {
  CollectionGenres = {
    0: ['Tout', '', ' albums', ' séries'],
    1: ['BD', ' BD', ' BD', ' séries BD'],
    2: ['Mangas', ' manga', ' mangas', ' séries mangas'],
    3: ['Comics', ' comic', ' comics', ' séries'],
  };

  constructor() {
    global.db = null;

    this.release();
    this.initialize();

    // Requests changing an album, by edition (see updateAlbumEdition)
    this.editionUpdates = new Map();

    global.excludeAlbums = {};
    // Whether the series are ignored, by id: for the ones that are not in the
    // local collection
    this.excludedSeries = new Map();
  }

  release() {
    if (global.db) {
      global.db.close();
      global.db = null;
    }
  }

  initialize() {
    console.debug('init collection manager');
    this.initializeSettings();
    this.initializeDatabase();
  }

  initializeSettings() {
    global.collectionManquantsUpdated = false;
  }

  // Delete the database file (schema and data): the collection will be
  // downloaded again
  resetDatabase() {
    console.debug('/!\\ Database reset /!\\');
    if (global.verbose) {
      Helpers.showToast(false, 'Réinitialisation de la base de données');
    }
    try {
      deleteLocalDatabase();
    } catch (error) {
      // Opened once again anyway
      console.debug(error);
    }
  }

  // Resolves once the database is open (immediately if it already is)
  whenDatabaseReady() {
    return global.db ? Promise.resolve(global.db) : this.databaseReady;
  }

  clearDatabase() {
    global.db.write(() => {
      global.db.deleteAll();
    });
    // The excluded albums and series are the ones of the previous account
    global.excludeAlbums = {};
    this.excludedSeries.clear();

    Helpers.setAndSaveGlobal('collectionFetched', false);
  }

  // Remembers the albums and series changed by the app from now on: the pages
  // of the sync may have been prepared by the server before these changes, and
  // must not undo them. The changes already waiting for the server count too.
  trackLocalChanges() {
    global.db.trackChanges();
    this.find('Albums', album =>
      this.editionUpdates.has(String(album.ID_EDITION)),
    ).forEach(album => global.db.markChanged('Albums', album._id));
  }

  // Open the database. If it cannot be opened (e.g. corrupted file), it is
  // deleted and opened once again: never more, a failing open must not loop.
  initializeDatabase() {
    this.release();
    const open = () => openLocalDatabase(DatabaseSchemas);
    this.databaseReady = open()
      .catch(error => {
        console.debug(error);
        this.resetDatabase();
        return open();
      })
      .then(database => {
        global.db = database;
        if (database.isNew) {
          this.onDatabaseCreated();
        }
        console.debug('Database initialized');
        return database;
      });
    this.databaseReady.catch(error => {
      console.error('Unable to open the database', error);
      Helpers.showToast(
        true,
        "Impossible d'ouvrir la base de données locale.",
        String(error?.message ?? error),
      );
    });
    return this.databaseReady;
  }

  // The new database is empty (first start, file deleted, or update from a
  // version using Realm) whereas the settings may tell that the collection is
  // in sync: it must be downloaded, and not changed before that.
  onDatabaseCreated() {
    Helpers.setAndSaveGlobal('collectionFetched', false);
    Helpers.setAndSaveGlobal('localTimestamp', null);
    deleteRealmDatabase();
  }

  // Entries of a table accepted by 'filter' (all by default), none while the
  // database is not open yet
  find(table, filter = null) {
    return global.db ? global.db.objects(table, filter) : [];
  }

  findByOrigine(table, origine) {
    if (!(origine > 0)) {
      return this.find(table);
    }
    const name = this.CollectionGenres[origine][0];
    const lowerCaseName = name.toLowerCase();
    return this.find(
      table,
      item =>
        item.ORIGINE === name ||
        (item.NOM_GENRE ?? '').toLowerCase().includes(lowerCaseName),
    );
  }

  getAlbums(origine = 0) {
    return this.findByOrigine('Albums', origine);
  }

  // Albums lent (see Loans)
  getLentAlbums() {
    return this.find('Albums', album => album.FLG_PRET === 'O');
  }

  getAlbumsInSerie(id_serie) {
    const id = parseInt(id_serie, 10);
    return this.find('Albums', album => album.ID_SERIE === id);
  }

  // Editions of a tome, in the collection (or in the wishlist)
  getEditionsInSerie(id_serie, id_tome, table = 'Albums') {
    const idSerie = parseInt(id_serie, 10);
    const idTome = parseInt(id_tome, 10);
    return this.find(
      table,
      album => album.ID_SERIE === idSerie && album.ID_TOME === idTome,
    );
  }

  getSeries(origine = 0) {
    return this.findByOrigine('Series', origine);
  }

  getWishes(origine = 0) {
    return this.findByOrigine('Wishes', origine);
  }

  numberOfSeries(origine = 0) {
    return this.getSeries(origine).length;
  }

  numberOfAlbums(origine = 0) {
    return this.getAlbums(origine).length;
  }

  numberOfWishAlbums(origine = 0) {
    return this.getWishes(origine).length;
  }

  isCollectionEmpty(origine = 0) {
    return this.numberOfAlbums(origine) === 0;
  }

  // Fetch all the collection in a row (series, albums then wishlist).
  // The local database is not cleared beforehand: fetched entries are inserted
  // or updated, and local entries that no longer exist on the server are only
  // removed once their table has been completely and successfully fetched.
  // If a step fails, the sync stops and the local collection is kept; the local
  // timestamp is then not updated so the sync will be done again later.
  // The changes made by the app during the sync are kept (trackLocalChanges).
  fetchCollection(navigation, callback) {
    // A new sync supersedes the previous one: the late results of the previous
    // sync are ignored, so that two syncs never write the same tables at once.
    const syncId = (this.syncId = (this.syncId ?? 0) + 1);
    const isCurrent = () => syncId === this.syncId;
    const steps = [
      cb => this.fetchSeries(navigation, cb, isCurrent),
      cb => this.fetchAlbums(navigation, cb, isCurrent),
      cb => this.fetchWishlist(navigation, cb, isCurrent),
    ];

    // Once a step has failed, late results (e.g. from a request that was still
    // pending) are ignored: the sync has already been reported as aborted.
    let aborted = false;
    // If the server collection is changed elsewhere during the sync (e.g. from
    // the website), what was fetched may be older: the local timestamp is then
    // the one of the beginning, so that the collection is synchronized again
    let startTimestamp;
    let changedElsewhere = false;
    let unsubscribe = () => {};
    const start = () => {
      startTimestamp = global.serverTimestamp;
      this.stopSyncWatch?.();
      unsubscribe = AuthManager.addCollectionChangeListener(() => {
        changedElsewhere = true;
      });
      this.stopSyncWatch = unsubscribe;
      this.trackLocalChanges();
      runStep(0);
    };
    const stop = () => {
      unsubscribe();
      global.db?.stopTrackingChanges();
    };
    const runStep = index => {
      steps[index](result => {
        if (aborted || !isCurrent()) {
          return;
        }
        if (callback) {
          callback(result, index);
        }
        if (!result.done) {
          return;
        }
        if (result.error) {
          aborted = true;
          stop();
          console.debug('Collection sync aborted: ' + result.error);
          return;
        }

        if (index + 1 < steps.length) {
          runStep(index + 1);
        } else {
          stop();
          Helpers.saveTimestamp(
            changedElsewhere ? startTimestamp : global.serverTimestamp,
          );
          Helpers.setAndSaveGlobal('collectionFetched', true);
        }
      });
    };

    // The database is opened asynchronously at startup
    if (global.db) {
      start();
      return;
    }
    this.whenDatabaseReady().then(
      () => {
        if (isCurrent()) {
          start();
        }
      },
      error => {
        if (isCurrent() && callback) {
          callback(
            {items: [], done: true, error: String(error?.message ?? error)},
            0,
          );
        }
      },
    );
  }

  // Insert or update the fetched entries in a local table. Once the whole table
  // has been fetched without error, and all its entries (totalItems) received,
  // remove the local entries that were not fetched (i.e. that no longer exist
  // on the server). 'keys' collects the primary keys fetched by the current
  // sync of the table. The entries changed by the app since the beginning of
  // the sync are left as they are: the server may have sent an older state.
  syncTable(table, schema, result, keys) {
    const pk = SyncedTables[table];
    global.db.write(
      () => {
        result.items.forEach(item => {
          try {
            const entry = createFullEntry(schema, item);
            if (!global.db.hasChanged(table, entry[pk])) {
              global.db.put(table, entry);
            }
            keys.add(entry[pk]);
          } catch (error) {}
        });

        // The server pages are sorted by serie name only, which is not a total
        // order: a page may repeat an album of the previous page and never send
        // another one. The local entries are then kept, as an entry not
        // received may still be in the collection.
        const missing = result.totalItems - keys.size;
        if (result.done && !result.error && missing > 0) {
          console.debug(
            missing + ' entries of ' + table + ' not received: none removed',
          );
        } else if (result.done && !result.error) {
          const obsolete = global.db
            .objects(table)
            .filter(
              obj =>
                !keys.has(obj[pk]) && !global.db.hasChanged(table, obj[pk]),
            );
          if (obsolete.length > 0) {
            console.debug(
              obsolete.length + ' obsolete entries removed from ' + table,
            );
            global.db.delete(obsolete);
          }
        }
      },
      {tracked: false},
    );
  }

  // Fetch a whole table of the collection and synchronize it with the local
  // database. The results of a superseded sync (isCurrent() false) are ignored.
  fetchTable(table, schema, fetcher, callback, isCurrent) {
    const keys = new Set();
    fetcher(result => {
      if (!isCurrent()) {
        return;
      }
      console.debug(result.items.length + ' entries of ' + table + ' fetched');
      try {
        this.syncTable(table, schema, result, keys);
      } catch (error) {
        // The sync stops (and the screen stops loading) instead of waiting forever
        console.debug(error);
        callback({
          ...result,
          done: true,
          error: "Erreur lors de l'enregistrement de la collection.",
        });
        return;
      }
      callback(result);
    })
      .then()
      .catch(error => console.debug(error));
  }

  // Fetch all the series within the collection
  fetchSeries(navigation, callback, isCurrent = () => true) {
    if (global.isConnected) {
      this.fetchTable(
        'Series',
        SerieSchema,
        cb =>
          APIManager.fetchCollectionData(
            'Userserie',
            {navigation: navigation},
            cb,
          ),
        callback,
        isCurrent,
      );
    } else {
      callback(ConnectionLostResult);
    }
  }

  // Fetch all the albums within the collection
  fetchAlbums(navigation, callback, isCurrent = () => true) {
    if (global.isConnected) {
      this.fetchTable(
        'Albums',
        AlbumSchema,
        cb =>
          APIManager.fetchCollectionData(
            'Useralbum',
            {navigation: navigation},
            cb,
            {withComment: 'O'},
          ),
        callback,
        isCurrent,
      );
    } else {
      callback(ConnectionLostResult);
    }
  }

  // Fetch the wishlist collection
  fetchWishlist(navigation, callback, isCurrent = () => true) {
    if (global.isConnected) {
      this.fetchTable(
        'Wishes',
        AlbumSchema,
        cb => APIManager.fetchWishlist({navigation: navigation}, cb),
        callback,
        isCurrent,
      );
    } else {
      callback(ConnectionLostResult);
    }
  }

  // Fetch all editions from a given album
  fetchAlbumEditions(album, callback) {
    APIManager.fetchAlbumEditions(album.ID_TOME, result =>
      this.onAlbumEditionsFetched(result, callback),
    );
  }

  onAlbumEditionsFetched(result, callback) {
    if (callback) {
      callback(result);
    }
  }

  getAlbumType(album) {
    const title = album.TITRE_TOME ?? '';
    if (album.FLG_TYPE_TOME == 1 || title.startsWith('Pack ')) {
      return 2; // Coffret
    }
    if (album.FLG_INT_TOME === 'O') {
      return 1; // Intégrale
    }
    if (
      title.endsWith('TL') ||
      title.endsWith('TT') ||
      title.includes('(TL)') ||
      title.includes('(TT)')
    ) {
      return 3; // Edition spéciale
    }
    return 0; // Album
  }

  addSerieToCollection(serie, serieAlbums, callback) {
    APIManager.addSerieInCollection(serie.ID_SERIE, result => {
      try {
        if (!result.error) {
          global.db.write(() => {
            serieAlbums.forEach(album => {
              // Add the album in local collection (or update it if the album
              // is already owned, keeping its own flags and date)
              const isOwned = !!this.getAlbumInCollection(album);
              album.FLG_ACHAT = 'N';
              if (!isOwned) {
                album.DATE_AJOUT = Helpers.getNowDateString();
                album.DATE_ACHAT = album.DATE_AJOUT;
              }
              global.db.put('Albums', createEntry(AlbumSchema, album));

              // Remove the album from the wishlist if needed
              const albWish = this.getAlbumInWishlist(album);
              if (albWish) {
                global.db.delete(albWish);
              }
            });

            // Add the serie in local collection if needed and update its counter
            let colSerie = this.getSerieInCollection(serie.ID_SERIE);
            if (!colSerie) {
              colSerie = global.db.put(
                'Series',
                createEntry(SerieSchema, serie),
              );
            }
            colSerie.NB_USER_ALBUM = this.getNbOfUserAlbumsInSerie(
              serie.ID_SERIE,
            );
          });

          global.collectionManquantsUpdated = false;
          console.debug(
            'série ' +
              serie.ID_SERIE +
              ' (' +
              serieAlbums.length +
              ' albums) added to collection',
          );
        }
      } catch (error) {
        result.error = error;
      }

      if (callback) {
        callback(result);
      }

      if (result.error) {
        console.debug(result.error);
        Helpers.showToast(
          true,
          "Erreur inattendue lors de l'ajout de la série.",
          result.error,
        );
      } else if (global.verbose) {
        Helpers.showToast(false, 'Série ajoutée à la collection.');
      }
    });
  }

  // Add to the collection the regular albums of a serie that are not owned yet.
  // The callback is called once, when all the albums have been added (or failed).
  addSerieAlbumsToCollection(serie, serieAlbums, callback) {
    const done = (error = '') => {
      if (callback) {
        callback({error});
      }
    };

    const addAlbums = () => {
      // Only the regular albums, and not the owned ones (whose date of add
      // would be reset)
      const albums = serieAlbums.filter(
        album =>
          this.getAlbumType(album) === 0 && !this.getAlbumInCollection(album),
      );
      if (albums.length === 0) {
        done();
        return;
      }
      let nbPending = albums.length;
      let firstError = '';
      albums.forEach(album =>
        this.addAlbumToCollection(album, result => {
          if (result.error && !firstError) {
            firstError = result.error;
          }
          if (--nbPending === 0) {
            done(firstError);
          }
        }),
      );
      console.debug(
        'série ' +
          serie.ID_SERIE +
          ' (' +
          albums.length +
          ' albums seulement) added to collection',
      );
    };

    let colSerie = this.getSerieInCollection(serie.ID_SERIE);
    if (!colSerie) {
      console.debug(
        'serie ' + serie.ID_SERIE + " not found in collection, let's add it",
      );
      APIManager.fetchSerie(serie.ID_SERIE, result => {
        if (result.error != '') {
          Helpers.showToast(
            true,
            "Erreur lors de l'ajout de la série.",
            result.error,
          );
          done(result.error);
          return;
        }
        try {
          const fetchedSerie = result.items[0];
          global.db.write(() => {
            fetchedSerie.NB_USER_ALBUM = this.getNbOfUserAlbumsInSerie(
              fetchedSerie.ID_SERIE,
            );
            global.db.put('Series', createEntry(SerieSchema, fetchedSerie));
            console.debug(
              'serie ' + fetchedSerie.ID_SERIE + ' added to collection',
            );
          });
        } catch (error) {
          console.log(error);
          done(String(error?.message ?? error));
          return;
        }
        addAlbums();
      });
      return;
    }

    addAlbums();
  }

  addAlbumToCollection(album, callback = null) {
    // Inform server of the add
    APIManager.updateAlbumInCollection(
      album.ID_TOME,
      result => {
        try {
          if (!result.error) {
            // Remove the album from the wishlist if needed
            global.db.write(() => {
              album.FLG_ACHAT = 'N';
              album.DATE_AJOUT = Helpers.getNowDateString();
              album.DATE_ACHAT = album.DATE_AJOUT;
            });

            const albWish = this.getAlbumInWishlist(album);
            if (albWish) {
              global.db.write(() => {
                global.db.delete(albWish);
              });
            }

            // Add the album in local collection
            global.db.write(() => {
              global.db.put('Albums', createEntry(AlbumSchema, album));
            });

            console.debug(
              'album ' +
                album.ID_TOME +
                ' added to collection and removed from wishlist',
            );

            if (!CollectionManager.getAlbumInCollection(album)) {
              console.error('/!\\ Album added but not found in collection!');
            }

            global.collectionManquantsUpdated = false;

            // Increment the serie's counter
            let serie = this.getSerieInCollection(album.ID_SERIE);
            if (!serie) {
              console.debug(
                'serie ' +
                  album.ID_SERIE +
                  " not found in collection, let's add it",
              );
              APIManager.fetchSerie(album.ID_SERIE, serieResult => {
                if (serieResult.error == '') {
                  const fetchedSerie = serieResult.items[0];
                  try {
                    global.db.write(() => {
                      fetchedSerie.NB_USER_ALBUM =
                        this.getNbOfUserAlbumsInSerie(album.ID_SERIE);
                      global.db.put(
                        'Series',
                        createEntry(SerieSchema, fetchedSerie),
                      );
                      console.debug(
                        'serie ' + album.ID_SERIE + ' added to collection',
                      );
                    });
                  } catch (error) {
                    serieResult.error = error;
                  }
                }
              });
            } else {
              global.db.write(() => {
                serie.NB_USER_ALBUM = this.getNbOfUserAlbumsInSerie(
                  album.ID_SERIE,
                );
              });
            }
          }
        } catch (error) {
          result.error = error;
        }

        if (callback) {
          callback(result);
        }

        if (result.error) {
          console.debug(result.error);
          Helpers.showToast(
            true,
            "Erreur inattendue lors de l'ajout.",
            result.error,
          );
        } else if (global.verbose) {
          Helpers.showToast(false, 'Album ajouté à la collection.');
        }
      },
      {
        id_edition: album.ID_EDITION,
        flg_achat: 'N',
      },
    );
  }

  removeAlbumFromCollection(album, callback = null) {
    // Remove the album from the collection
    APIManager.deleteAlbumInCollection(album.ID_EDITION, result => {
      try {
        if (!result.error) {
          const alb = this.getAlbumInCollection(album);
          if (alb) {
            console.debug(
              'album ' +
                album.ID_TOME +
                ' edition ' +
                album.ID_EDITION +
                ' removed from the collection',
            );
            global.db.write(() => {
              alb.DATE_AJOUT = '';
              album.DATE_AJOUT = '';
              global.db.delete(alb);
            });
          }

          if (CollectionManager.isAlbumInCollection(album)) {
            console.error('Album removed but still found in collection!');
          }

          // Update the serie's counter from the albums actually owned
          let serie = this.getSerieInCollection(album.ID_SERIE);
          if (serie) {
            global.db.write(() => {
              const nbUserAlbums = this.getNbOfUserAlbumsInSerie(
                album.ID_SERIE,
              );
              if (nbUserAlbums === 0) {
                global.db.delete(serie);
                console.debug(
                  'serie ' +
                    album.ID_SERIE +
                    ' removed from collection because no more albums owned',
                );
              } else {
                serie.NB_USER_ALBUM = nbUserAlbums;
              }
            });
          }
          this.resetAlbumFlags(album);
          global.collectionManquantsUpdated = false;
        }
      } catch (error) {
        result.error = error;
      }

      if (callback) {
        callback(result);
      }

      if (result.error) {
        console.debug(result.error);
        Helpers.showToast(
          true,
          'Erreur inattendue lors de la suppression.',
          result.error,
        );
      } else if (global.verbose) {
        Helpers.showToast(false, 'Album supprimé de la collection.');
      }
    });
  }

  addAlbumToWishlist(album, callback = null) {
    if (this.getAlbumInCollection(album)) {
      console.debug('trying to add an album in wishlist twice!');
      if (callback) {
        callback({error: 'Album déjà présent dans la collection'});
      }
      return;
    }
    APIManager.updateAlbumInCollection(
      album.ID_TOME,
      result => {
        try {
          if (!result.error) {
            // Add the album to the wishlist with the FLG_ACHAT flag
            global.db.write(() => {
              album.DATE_AJOUT = Helpers.getNowDateString();
              album.FLG_ACHAT = 'O';
              global.db.put('Wishes', createEntry(AlbumSchema, album));
            });

            console.debug('album ' + album.ID_TOME + ' added to the wishlist');
            if (global.verbose) {
              Helpers.showToast(false, 'Album ajouté à la wishlist.');
            }
          }
        } catch (error) {
          result.error = error;
        }

        if (callback) {
          callback(result);
        }

        if (result.error) {
          console.debug(result.error);
          Helpers.showToast(
            true,
            "Erreur inattendue lors de l'ajout.",
            result.error,
          );
        } else if (global.verbose) {
          Helpers.showToast(false, 'Album ajouté à la wishlist.');
        }
      },
      {
        id_edition: album.ID_EDITION,
        flg_achat: 'O',
      },
    );
  }

  // Albums of the serie that "Je veux tout" would add to the wishlist: the
  // regular albums (no boxset, integral or special edition) neither owned nor
  // already wished nor excluded
  getSerieAlbumsToWish(serieAlbums) {
    return (serieAlbums ?? []).filter(
      album =>
        this.getAlbumType(album) === 0 &&
        !this.getAlbumInCollection(album) &&
        !this.getAlbumInWishlist(album) &&
        !this.isAlbumExcluded(album),
    );
  }

  // Add to the wishlist all the albums of the serie that are not owned. The
  // server picks the albums (default edition, no boxset, integral or special
  // edition) and returns those it added, which are then saved locally.
  addSerieToWishlist(serie, callback = null) {
    APIManager.wishlistSerieInCollection(serie.ID_SERIE, result => {
      const items = result.items ?? [];
      try {
        if (!result.error) {
          const now = Helpers.getNowDateString();
          global.db.write(() => {
            items.forEach(item => {
              if (this.getAlbumInCollection(item)) {
                return;
              }
              global.db.put(
                'Wishes',
                createEntry(AlbumSchema, {
                  ...item,
                  DATE_AJOUT: now,
                  FLG_ACHAT: 'O',
                }),
              );
            });
          });
          console.debug(
            'série ' +
              serie.ID_SERIE +
              ' : ' +
              items.length +
              ' albums added to the wishlist',
          );
        }
      } catch (error) {
        result.error = error;
      }

      if (callback) {
        callback(result);
      }

      if (result.error) {
        console.debug(result.error);
        Helpers.showToast(
          true,
          "Erreur inattendue lors de l'ajout à la wishlist.",
          result.error,
        );
      } else if (items.length === 0) {
        Helpers.showToast(false, 'Aucun album à ajouter à la wishlist.');
      } else {
        Helpers.showToast(
          false,
          items.length === 1
            ? '1 album ajouté à la wishlist.'
            : items.length + ' albums ajoutés à la wishlist.',
        );
      }
    });
  }

  removeAlbumFromWishlist(album, callback = null) {
    // Delete the album from the server collection
    APIManager.deleteAlbumInCollection(album.ID_EDITION, result => {
      try {
        if (!result.error) {
          // Remove the album from the wishlist
          global.db.write(() => {
            album.FLG_ACHAT = 'N';
          });

          const alb = this.getAlbumInWishlist(album);
          if (alb) {
            global.db.write(() => {
              global.db.delete(alb);
            });
          }
          console.debug(
            'album ' +
              album.ID_TOME +
              ' removed from the wishlist: ' +
              this.isAlbumInWishlist(album),
          );
        }
      } catch (error) {
        result.error = error;
      }

      if (callback) {
        callback(result);
      }

      if (result.error) {
        console.debug(result.error);
        Helpers.showToast(
          true,
          'Erreur inattendue lors de la suppression',
          result.error,
        );
      } else if (global.verbose) {
        Helpers.showToast(false, 'Album supprimé de la wishlist.');
      }
    });
  }

  // Clear the personal attributes of an album (e.g. once removed from the
  // collection), and of its copy in the collection if any. Never throws: the
  // album given may be an entry that has just been deleted.
  resetAlbumFlags(album) {
    try {
      const colAlb = this.getAlbumInCollection(album);
      global.db.write(() => {
        for (const target of new Set([album, colAlb])) {
          if (
            target &&
            (typeof target.isValid !== 'function' || target.isValid())
          ) {
            Object.assign(target, ResetAlbumValues);
          }
        }
      });
      return true;
    } catch (error) {
      console.debug(
        'Unable to reset the flags of album ' + album?.ID_TOME + ': ' + error,
      );
      return false;
    }
  }

  setAlbumFlag(album, flagName, flag, callback = null) {
    const colAlb = this.getAlbumInCollection(album) ?? album;
    if (!colAlb) {
      console.debug(
        'Error: unable to find album ' +
          album.ID_TOME +
          ' of serie ' +
          album.ID_SERIE +
          ' in collection!',
      );
      return;
    }
    try {
      global.db.write(() => {
        album[flagName] = flag ? 'O' : 'N';
        colAlb[flagName] = flag ? 'O' : 'N';
      });
      // Note: the request is built from the collection entry which holds all the
      // up-to-date flags (the given album may be a stale copy, e.g. a screen state)
      this.updateAlbumEdition(
        colAlb,
        result => {
          if (result.error) {
            global.db.write(() => {
              album[flagName] = flag ? 'N' : 'O';
              colAlb[flagName] = flag ? 'N' : 'O';
            });
          }
          if (callback) {
            callback(result);
          }
        },
        [flagName],
      );
    } catch (error) {
      console.debug(error);
      if (callback) {
        callback({
          error: "Erreur inattendue lors de la mise à jour de l'album",
        });
      }
    }
  }

  setAlbumReadFlag(album, flag, callback = null) {
    this.setAlbumFlag(album, 'FLG_LU', flag, callback);
  }

  setAlbumLendFlag(album, flag, callback = null) {
    // No more lent: the borrower name and email are cleared with the flag (in
    // the same request), and restored on error
    let restoreBorrower = null;
    if (!flag) {
      try {
        const colAlb = this.getAlbumInCollection(album) ?? album;
        const previous = {
          NOM_PRET: colAlb.NOM_PRET ?? '',
          EMAIL_PRET: colAlb.EMAIL_PRET ?? '',
        };
        const write = values =>
          global.db.write(() => {
            Object.assign(album, values);
            Object.assign(colAlb, values);
          });
        write({NOM_PRET: '', EMAIL_PRET: ''});
        restoreBorrower = () => write(previous);
      } catch (error) {
        console.debug(error);
      }
    }
    this.setAlbumFlag(album, 'FLG_PRET', flag, result => {
      if (result.error && restoreBorrower) {
        try {
          restoreBorrower();
        } catch (error) {
          console.debug(error);
        }
      }
      if (callback) {
        callback(result);
      }
    });
  }

  // Lends the album again to a borrower (ex: a return cancelled), with a single
  // request; everything is restored on error
  lendAlbum(album, borrower, email, callback = null) {
    const colAlb = this.getAlbumInCollection(album) ?? album;
    const fields = {FLG_PRET: 'O', NOM_PRET: borrower, EMAIL_PRET: email};
    const previous = {};
    Object.keys(fields).forEach(field => (previous[field] = colAlb[field]));
    const write = values =>
      global.db.write(() => {
        Object.assign(album, values);
        Object.assign(colAlb, values);
      });
    try {
      write(fields);
      this.updateAlbumEdition(colAlb, result => {
        if (result.error) {
          write(previous);
        }
        if (callback) {
          callback(result);
        }
      });
    } catch (error) {
      console.debug(error);
      if (callback) {
        callback({
          error: "Erreur inattendue lors de la mise à jour de l'album",
        });
      }
    }
  }

  setAlbumNumEdFlag(album, flag, callback = null) {
    this.setAlbumFlag(album, 'FLG_NUM', flag, callback);
  }

  setAlbumGiftFlag(album, flag, callback = null) {
    this.setAlbumFlag(album, 'FLG_CADEAU', flag, callback);
  }

  setAlbumDedicaceFlag(album, flag, callback = null) {
    this.setAlbumFlag(album, 'FLG_DEDICACE', flag, callback);
  }

  setAlbumHeadPrintFlag(album, flag, callback = null) {
    this.setAlbumFlag(album, 'FLG_TETE', flag, callback);
  }

  setAlbumAttribute(album, attribute, value, callback = null) {
    const colAlb = this.getAlbumInCollection(album) ?? album;
    if (!colAlb) {
      console.debug(
        'Error: unable to find album ' +
          album.ID_TOME +
          ' of serie ' +
          album.ID_SERIE +
          ' in collection!',
      );
      return;
    }
    try {
      const prevValue = colAlb[attribute];
      global.db.write(() => {
        album[attribute] = value;
        colAlb[attribute] = value;
      });
      // Note: the request is built from the collection entry which holds all the
      // up-to-date flags (the given album may be a stale copy, e.g. a screen state)
      this.updateAlbumEdition(
        colAlb,
        result => {
          if (result.error) {
            global.db.write(() => {
              album[attribute] = prevValue;
              colAlb[attribute] = prevValue;
            });
          }
          if (callback) {
            callback(result);
          }
        },
        [attribute],
      );
    } catch (error) {
      console.debug(error);
      if (callback) {
        callback({
          error: "Erreur inattendue lors de la mise à jour de l'album",
        });
      }
    }
  }

  setAlbumComment(album, comment, callback = null) {
    this.setAlbumAttribute(album, 'comment', comment, callback);
  }

  setAlbumBorrower(album, borrower, callback = null) {
    this.setAlbumAttribute(album, 'NOM_PRET', borrower, callback);
  }

  setAlbumBorrowerEmail(album, email, callback = null) {
    this.setAlbumAttribute(album, 'EMAIL_PRET', email, callback);
  }

  // date: 'YYYY-MM-DD'
  setAlbumPurchaseDate(album, date, callback = null) {
    this.setAlbumAttribute(album, 'DATE_ACHAT', date, callback);
  }

  // price: decimal number as string, using '.' as separator (ex: '12.50')
  setAlbumPrice(album, price, callback = null) {
    this.setAlbumAttribute(album, 'cote', price, callback);
  }

  // Changes a private detail of the copy (see CopyDetailParams), an empty value
  // clearing it. An invalid value is neither saved nor sent.
  setAlbumCopyDetail(album, field, value, callback = null) {
    let detail;
    try {
      detail = parseCopyDetail(field, value);
    } catch (error) {
      callback?.({error: error.message});
      return;
    }
    this.setAlbumAttribute(album, field, detail, callback);
  }

  // Sends the changes of an album to the server, one request at a time for
  // an edition: each request sends the whole state of the album, and a later
  // one arriving first would make the server keep an older state. The
  // changes asked while a request is pending are sent after it in a single
  // request, with the latest state of the album (or fail with it).
  // 'fields' are the changed ones: the details of the copy are only sent if
  // they are among them (see getCopyDetailParams).
  updateAlbumEdition(album, callback = null, fields = []) {
    const key = String(album.ID_EDITION);
    const update = this.editionUpdates.get(key);
    if (update) {
      update.next = update.next ?? {callbacks: [], fields: new Set()};
      update.next.album = album;
      update.next.callbacks.push(callback);
      fields.forEach(field => update.next.fields.add(field));
      return;
    }
    this.sendAlbumEdition(key, album, [callback], fields);
  }

  sendAlbumEdition(key, album, callbacks, fields) {
    const update = {next: null};
    this.editionUpdates.set(key, update);
    let finished = false;
    const done = result => {
      if (finished) {
        return;
      }
      finished = true;
      const next = update.next;
      // On error, the changes asked meanwhile fail too (the server is probably
      // not reachable): each change restores the value it changed, the last
      // one first, so that the album gets back its state before them
      const failed =
        result.error && next ? [...callbacks, ...next.callbacks] : callbacks;
      for (const callback of [...failed].reverse()) {
        try {
          callback?.(result);
        } catch (error) {
          console.debug(error);
        }
      }
      if (next && !result.error) {
        this.sendAlbumEdition(key, next.album, next.callbacks, next.fields);
      } else {
        this.editionUpdates.delete(key);
      }
    };
    // Removed from the collection meanwhile: nothing more to change
    if (typeof album.isValid === 'function' && !album.isValid()) {
      done({error: ''});
      return;
    }
    APIManager.updateAlbumInCollection(
      album.ID_TOME,
      result => {
        if (result.error) {
          console.debug(result.error);
          Helpers.showToast(
            true,
            'Erreur inattendue lors de la modification.',
            result.error,
          );
        } else if (global.verbose) {
          Helpers.showToast(
            false,
            "Paramètres de l'album correctement modifiés.",
          );
        }
        done(result);
      },
      {
        id_edition: album.ID_EDITION,
        flg_achat: 'N',
        flg_cadeau: album.FLG_CADEAU ? album.FLG_CADEAU : 'N',
        flg_dedicace: album.FLG_DEDICACE ? album.FLG_DEDICACE : 'N',
        flg_lu: album.FLG_LU ? album.FLG_LU : 'N',
        flg_num: album.FLG_NUM ? album.FLG_NUM : 'N',
        flg_pret: album.FLG_PRET ? album.FLG_PRET : 'N',
        flg_tete: album.FLG_TETE ? album.FLG_TETE : 'N',
        comment: album.comment ?? '',
        cote: album.cote ?? '',
        // Server expects lowercase parameter names (PHP $_GET is case sensitive)
        nom_pret: album.NOM_PRET ?? '',
        email_pret: album.EMAIL_PRET ?? '',
        // Always send the purchase date, otherwise the server resets it
        ...(album.DATE_ACHAT
          ? {date_achat: album.DATE_ACHAT.substring(0, 10)}
          : {}),
        ...getCopyDetailParams(album, fields),
      },
    );
  }

  isAlbumInCollection(album) {
    return this.getAlbumInCollection(album) != null;
  }

  isAlbumInWishlist(album) {
    return this.getAlbumInWishlist(album) != null;
  }

  getAlbumInCollection(album) {
    if (album.ID_EDITION) {
      return (
        global.db?.objectForPrimaryKey('Albums', Helpers.getAlbumUID(album)) ??
        null
      );
    }
    if (album.ID_SERIE) {
      const editions = this.getEditionsInSerie(album.ID_SERIE, album.ID_TOME);
      if (editions.length > 0) {
        return editions[0];
      }
    }
    const idTome = parseInt(album.ID_TOME, 10);
    const title = album.TITRE_TOME ?? null;
    return (
      this.find(
        'Albums',
        alb => alb.ID_TOME === idTome && alb.TITRE_TOME === title,
      )[0] ?? null
    );
  }

  // Is an edition of the tome of the album in the wishlist
  isTomeInWishlist(album) {
    const idTome = parseInt(album.ID_TOME, 10);
    return this.find('Wishes', wish => wish.ID_TOME === idTome).length > 0;
  }

  getAlbumInWishlist(album) {
    return (
      global.db?.objectForPrimaryKey('Wishes', Helpers.getAlbumUID(album)) ??
      null
    );
  }

  // Returns the cached user rating & comment of an album ({ note, comment }),
  // or null if the album is not in the collection.
  // Note: the rating is per album (ID_TOME), whatever the edition.
  getUserRating(album) {
    if (!global.db || !album || !album.ID_TOME) {
      return null;
    }
    const idTome = parseInt(album.ID_TOME, 10);
    const albums = this.find('Albums', alb => alb.ID_TOME === idTome);
    if (albums.length === 0) {
      return null;
    }
    const alb = albums.find(({USER_NOTE}) => USER_NOTE > 0) ?? albums[0];
    return {note: alb.USER_NOTE ?? null, comment: alb.USER_COMMENT ?? ''};
  }

  // Updates the cached user rating & comment of all editions of an album
  // (note = 0 means no rating).
  setUserRating(album, note, comment) {
    if (!global.db || !album || !album.ID_TOME) {
      return;
    }
    const userNote = note > 0 ? parseInt(note, 10) : null;
    const userComment = comment ? comment : null;
    const idTome = parseInt(album.ID_TOME, 10);
    try {
      global.db.write(() => {
        this.find('Albums', alb => alb.ID_TOME === idTome).forEach(alb => {
          alb.USER_NOTE = userNote;
          alb.USER_COMMENT = userComment;
        });
      });
    } catch (error) {
      console.debug(error);
    }
  }

  getFirstAlbumEditionOfSerieInCollection(album) {
    return (
      this.getEditionsInSerie(album.ID_SERIE, album.ID_TOME)[0] ??
      this.getEditionsInSerie(album.ID_SERIE, album.ID_TOME, 'Wishes')[0] ??
      album
    );
  }

  getNbOfUserAlbumsInSerie(id_serie) {
    return this.getAlbumsInSerie(id_serie).length;
  }

  getNbOfTomesInCollection = id_serie => {
    const albums = this.getAlbumsInSerie(id_serie);
    let albsTomes = {};
    albums.forEach(album => {
      if (album.NUM_TOME > 0) {
        albsTomes[album.ID_TOME] = 1;
      }
    });
    return Object.keys(albsTomes).length;
  };

  // Same roles as the albums of an author given by the server
  getNbOfUserAlbumsByAuthor(id_author) {
    const id = parseInt(id_author, 10);
    return this.find(
      'Albums',
      album =>
        album.ID_SCENAR === id ||
        album.ID_SCENAR_ALT === id ||
        album.ID_DESSIN === id ||
        album.ID_DESSIN_ALT === id ||
        album.ID_COLOR === id ||
        album.ID_COLOR_ALT === id,
    ).length;
  }

  getAlbumEditionsInCollection(id_tome, id_serie) {
    return this.getEditionsInSerie(id_serie, id_tome);
  }

  getSerieInCollection(id_serie) {
    return (
      global.db?.objectForPrimaryKey('Series', parseInt(id_serie, 10)) ?? null
    );
  }

  isSerieComplete(id_serie) {
    const cs = this.getSerieInCollection(id_serie);
    return cs ? cs.NB_USER_ALBUM == cs.NB_ALBUM : false;
  }

  refreshAlbumSeries(albumsArray) {
    // For each serie, select the first own album of the serie
    for (let t = 0; t < albumsArray.length; t++) {
      for (let i = 0; i < albumsArray[t].data.length; i++) {
        const album = albumsArray[t].data[i];
        albumsArray[t].data[i] = Helpers.toDict(
          this.getFirstAlbumEditionOfSerieInCollection(album),
        );
      }
    }
  }

  // Changes the flag of the serie, in the local collection too if it is there
  #writeSerieExcluded(serie, isExcluded) {
    const value = isExcluded ? 1 : 0;
    const colSerie = this.getSerieInCollection(serie.ID_SERIE);
    this.excludedSeries.set(parseInt(serie.ID_SERIE, 10), !!isExcluded);
    global.db.write(() => {
      serie.IS_EXCLU = value;
      if (colSerie) {
        colSerie.IS_EXCLU = value;
      }
    });
  }

  // The user ignores a whole serie, or not any more: in both cases, the server
  // forgets the albums of the serie that were ignored one by one
  setSerieExcludeFlag(serie, isExcluded) {
    this.#writeSerieExcluded(serie, isExcluded);
    const idSerie = parseInt(serie.ID_SERIE, 10);
    for (const [uid, id] of Object.entries(global.excludeAlbums)) {
      if (id === idSerie) {
        delete global.excludeAlbums[uid];
      }
    }
  }

  isSerieExcluded(serie) {
    const colSerie = this.getSerieInCollection(serie.ID_SERIE);
    return colSerie
      ? colSerie.IS_EXCLU == 1
      : this.excludedSeries.get(parseInt(serie.ID_SERIE, 10)) ??
          serie.IS_EXCLU == 1;
  }

  // Saves what the server tells of a serie: 'excludedTomes' are the ids of its
  // ignored albums, with 0 when the whole serie is ignored
  applySerieExclusions(serie, albums, excludedTomes) {
    const tomes = new Set(excludedTomes.map(id => parseInt(id, 10)));
    if (this.isSerieExcluded(serie) !== tomes.has(0)) {
      this.#writeSerieExcluded(serie, tomes.has(0));
    }
    albums.forEach(album =>
      this.setAlbumExcludedFlag(album, tomes.has(parseInt(album.ID_TOME, 10))),
    );
  }

  // Album ignored itself (see isAlbumExcluded): with the id of its serie
  setAlbumExcludedFlag(album, isExcluded) {
    const uid = Helpers.getAlbumUID(album);
    global.db.write(() => {
      if (isExcluded) {
        global.excludeAlbums[uid] = parseInt(album.ID_SERIE, 10) || true;
        album.IS_EXCLU = 1;
      } else if (global.excludeAlbums.hasOwnProperty(uid)) {
        delete global.excludeAlbums[uid];
        album.IS_EXCLU = 0;
      }
    });
  }

  // Album ignored itself, or through its serie. In an ignored serie, the albums
  // owned or wished are not ignored.
  isAlbumExcluded(album) {
    return (
      !!global.excludeAlbums[Helpers.getAlbumUID(album)] ||
      this.isExcludedBySerie(album)
    );
  }

  isExcludedBySerie(album) {
    return (
      this.isSerieExcluded({ID_SERIE: album.ID_SERIE}) &&
      !this.isAlbumInCollection(album) &&
      !this.isAlbumInWishlist(album)
    );
  }
}

const CollectionManager = new CCollectionManager();

export default CollectionManager;
