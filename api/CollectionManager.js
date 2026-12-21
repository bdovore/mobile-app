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
import * as Helpers from '../api/Helpers';

const Realm = require('realm');

const AlbumSchema = {
  _id: 'int',
  DATE_ACHAT: 'string?',
  DATE_AJOUT: 'string?',
  DTE_PARUTION: 'string?',
  EAN_EDITION: 'string?',
  EMAIL_PRET: 'string?',
  FLG_ACHAT: 'string?',
  FLG_CADEAU: 'string?',
  FLG_DEDICACE: 'string?',
  FLG_FINI: 'string?',
  FLG_INT_TOME: 'string?',
  FLG_LU: 'string?',
  FLG_NUM: 'string?',
  FLG_PRET: 'string?',
  FLG_TETE: 'string?',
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
  NBR_USER_ID_TOME: 'int?',
  NOM_COLLECTION: 'string?',
  NOM_EDITEUR: 'string?',
  NOM_EDITION: 'string?',
  NOM_GENRE: 'string?',
  NOM_PRET: 'string?',
  NOM_SERIE: 'string?',
  NUM_TOME: 'string?',
  ORIGINE: 'string?',
  PRIX_BDNET: 'string?',
  TITRE_TOME: 'string?',
  USER_ID: 'string?',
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

// Stands for the results of a query while the database is not open yet:
// supports the Realm Results methods used on the collection
const NoResults = Object.freeze(
  Object.assign([], {
    filtered: () => NoResults,
    sorted: () => NoResults,
  }),
);

// Primary keys of the tables synchronized with the server
const SyncedTables = {
  Series: 'ID_SERIE',
  Albums: '_id',
  Wishes: '_id',
};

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
    Realm.deleteFile({});
    Helpers.setAndSaveGlobal('collectionFetched', false);
  }

  // Resolves once the database is open (immediately if it already is)
  whenDatabaseReady() {
    return global.db ? Promise.resolve(global.db) : this.databaseReady;
  }

  clearDatabase() {
    global.db.write(() => {
      global.db.deleteAll();
    });

    Helpers.setAndSaveGlobal('collectionFetched', false);
  }

  saveTimestamp() {
    Helpers.saveTimestamp();
  }

  // Open the database. If it cannot be opened (e.g. corrupted file), it is
  // deleted and opened once again: never more, a failing open must not loop.
  initializeDatabase() {
    this.release();
    const open = () =>
      Realm.open({
        schema: [
          {name: 'Albums', primaryKey: '_id', properties: AlbumSchema},
          {name: 'Series', primaryKey: 'ID_SERIE', properties: SerieSchema},
          {name: 'Wishes', primaryKey: '_id', properties: AlbumSchema},
        ],
      });
    this.databaseReady = open()
      .catch(error => {
        console.debug(error);
        this.resetDatabase();
        return open();
      })
      .then(realm => {
        global.db = realm;
        console.debug('Database initialized');
        return realm;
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

  filterByOrigine(items, origine) {
    return origine > 0
      ? items.filtered(
          'ORIGINE == $0 || NOM_GENRE CONTAINS[c] $0',
          this.CollectionGenres[origine][0],
        )
      : items;
  }

  getAlbums(origine = 0) {
    // check if data is loaded
    if (global.db != null) {
      return this.filterByOrigine(global.db.objects('Albums'), origine);
    } else {
      return NoResults;
    }
  }

  // Albums lent (see Loans)
  getLentAlbums() {
    return this.getAlbums().filtered('FLG_PRET == $0', 'O');
  }

  getAlbumsInSerie(id_serie) {
    return this.getAlbums().filtered('ID_SERIE == $0', parseInt(id_serie, 10));
  }

  getSeries(origine = 0) {
    if (global.db != null) {
      return this.filterByOrigine(global.db.objects('Series'), origine);
    } else {
      return NoResults;
    }
  }

  getWishes(origine = 0) {
    if (global.db != null) {
      return this.filterByOrigine(global.db.objects('Wishes'), origine);
    } else {
      return NoResults;
    }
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
          console.debug('Collection sync aborted: ' + result.error);
          return;
        }

        if (index + 1 < steps.length) {
          runStep(index + 1);
        } else {
          this.saveTimestamp();
          Helpers.setAndSaveGlobal('collectionFetched', true);
        }
      });
    };

    // The database is opened asynchronously at startup
    if (global.db) {
      runStep(0);
      return;
    }
    this.whenDatabaseReady().then(
      () => {
        if (isCurrent()) {
          runStep(0);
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
  // sync of the table.
  syncTable(table, schema, result, keys) {
    const pk = SyncedTables[table];
    global.db.write(() => {
      result.items.forEach(item => {
        try {
          const entry = createFullEntry(schema, item);
          global.db.create(table, entry, 'modified');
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
          .filter(obj => !keys.has(obj[pk]));
        if (obsolete.length > 0) {
          console.debug(
            obsolete.length + ' obsolete entries removed from ' + table,
          );
          global.db.delete(obsolete);
        }
      }
    });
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
              global.db.create(
                'Albums',
                createEntry(AlbumSchema, album),
                'modified',
              );

              // Remove the album from the wishlist if needed
              const albWish = this.getAlbumInWishlist(album);
              if (albWish) {
                global.db.delete(albWish);
              }
            });

            // Add the serie in local collection if needed and update its counter
            let colSerie = this.getSerieInCollection(serie.ID_SERIE);
            if (!colSerie) {
              colSerie = global.db.create(
                'Series',
                createEntry(SerieSchema, serie),
                'modified',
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
            global.db.create(
              'Series',
              createEntry(SerieSchema, fetchedSerie),
              'modified',
            );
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
              global.db.create(
                'Albums',
                createEntry(AlbumSchema, album),
                'modified',
              );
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
                      global.db.create(
                        'Series',
                        createEntry(SerieSchema, fetchedSerie),
                        'modified',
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
              global.db.create(
                'Wishes',
                createEntry(AlbumSchema, album),
                'modified',
              );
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
              global.db.create(
                'Wishes',
                createEntry(AlbumSchema, {
                  ...item,
                  DATE_AJOUT: now,
                  FLG_ACHAT: 'O',
                }),
                'modified',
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
  // album given may be a Realm object that has just been deleted.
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
      this.updateAlbumEdition(colAlb, result => {
        if (result.error) {
          global.db.write(() => {
            album[flagName] = flag ? 'N' : 'O';
            colAlb[flagName] = flag ? 'N' : 'O';
          });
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
      this.updateAlbumEdition(colAlb, result => {
        if (result.error) {
          global.db.write(() => {
            album[attribute] = prevValue;
            colAlb[attribute] = prevValue;
          });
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

  // Sends the changes of an album to the server, one request at a time for
  // an edition: each request sends the whole state of the album, and a later
  // one arriving first would make the server keep an older state. The
  // changes asked while a request is pending are sent after it in a single
  // request, with the latest state of the album (or fail with it).
  updateAlbumEdition(album, callback = null) {
    const key = String(album.ID_EDITION);
    const update = this.editionUpdates.get(key);
    if (update) {
      update.next = update.next ?? {callbacks: []};
      update.next.album = album;
      update.next.callbacks.push(callback);
      return;
    }
    this.sendAlbumEdition(key, album, [callback]);
  }

  sendAlbumEdition(key, album, callbacks) {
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
        this.sendAlbumEdition(key, next.album, next.callbacks);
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
    let ret;
    if (album.ID_SERIE) {
      ret = this.getAlbums().filtered(
        'ID_SERIE == $0 && ID_TOME == $1',
        parseInt(album.ID_SERIE, 10),
        parseInt(album.ID_TOME, 10),
      );
      if (ret.length > 0) {
        return ret[0];
      }
    }
    ret = this.getAlbums().filtered(
      'ID_TOME == $0 && TITRE_TOME == $1',
      parseInt(album.ID_TOME, 10),
      album.TITRE_TOME,
    );
    return ret.length > 0 ? ret[0] : null;
  }

  // Is an edition of the tome of the album in the wishlist
  isTomeInWishlist(album) {
    return (
      this.getWishes().filtered('ID_TOME == $0', parseInt(album.ID_TOME, 10))
        .length > 0
    );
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
    const albums = this.getAlbums().filtered(
      'ID_TOME == $0',
      parseInt(album.ID_TOME, 10),
    );
    if (albums.length === 0) {
      return null;
    }
    const rated = albums.filtered('USER_NOTE > 0');
    const alb = rated.length > 0 ? rated[0] : albums[0];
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
    try {
      global.db.write(() => {
        this.getAlbums()
          .filtered('ID_TOME == $0', parseInt(album.ID_TOME, 10))
          .forEach(alb => {
            alb.USER_NOTE = userNote;
            alb.USER_COMMENT = userComment;
          });
      });
    } catch (error) {
      console.debug(error);
    }
  }

  getFirstAlbumEditionOfSerieInCollection(album) {
    let ret = this.getAlbums().filtered(
      'ID_SERIE == $0 && ID_TOME == $1',
      parseInt(album.ID_SERIE, 10),
      parseInt(album.ID_TOME, 10),
    );
    if (ret.length > 0) {
      return ret[0];
    }

    ret = this.getWishes().filtered(
      'ID_SERIE == $0 && ID_TOME == $1',
      parseInt(album.ID_SERIE, 10),
      parseInt(album.ID_TOME, 10),
    );
    return ret.length > 0 ? ret[0] : album;
  }

  getNbOfUserAlbumsInSerie(id_serie) {
    const albums = this.getAlbums().filtered(
      'ID_SERIE == $0',
      parseInt(id_serie, 10),
    );
    return albums ? albums.length : 0;
  }

  getNbOfTomesInCollection = id_serie => {
    const albums = this.getAlbums().filtered(
      'ID_SERIE == $0',
      parseInt(id_serie, 10),
    );
    let albsTomes = {};
    albums.forEach(album => {
      if (album.NUM_TOME > 0) {
        albsTomes[album.ID_TOME] = 1;
      }
    });
    return Object.keys(albsTomes).length;
  };

  getNbOfUserAlbumsByAuthor(id_author) {
    const albums = this.getAlbums().filtered(
      'ID_COLOR == $0 || ID_SCENAR == $0 || ID_DESSIN == $0',
      parseInt(id_author, 10),
    );
    return albums ? albums.length : 0;
  }

  getAlbumEditionsInCollection(id_tome, id_serie) {
    let ret = this.getAlbums().filtered(
      'ID_SERIE == $0 && ID_TOME == $1',
      parseInt(id_serie, 10),
      parseInt(id_tome, 10),
    );
    return ret.length > 0 ? ret : [];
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

  setSerieExcludeFlag(serie, isExcluded) {
    let ret = global.db?.objectForPrimaryKey(
      'Series',
      parseInt(serie.ID_SERIE, 10),
    );
    if (ret) {
      global.db.write(() => {
        ret.IS_EXCLU = isExcluded ? 1 : 0;
        serie.IS_EXCLU = isExcluded ? 1 : 0;
      });
    }
  }

  isSerieExcluded(serie) {
    let ret = global.db?.objectForPrimaryKey(
      'Series',
      parseInt(serie.ID_SERIE, 10),
    );
    return ret ? ret.IS_EXCLU == 1 : serie.IS_EXCLU == 1;
  }

  setAlbumExcludedFlag(album, isExcluded) {
    const uid = Helpers.getAlbumUID(album);
    global.db.write(() => {
      if (isExcluded) {
        global.excludeAlbums[uid] = true;
        album.IS_EXCLU = 1;
      } else if (global.excludeAlbums.hasOwnProperty(uid)) {
        delete global.excludeAlbums[uid];
        album.IS_EXCLU = 0;
      }
    });
  }

  isAlbumExcluded(album) {
    const uid = Helpers.getAlbumUID(album);
    return global.excludeAlbums[uid] ?? false;
  }
}

const CollectionManager = new CCollectionManager();

export default CollectionManager;
