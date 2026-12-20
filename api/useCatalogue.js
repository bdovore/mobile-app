import {useCallback, useEffect, useRef, useState} from 'react';
import {catalogueRequest} from './APIManager';

export function isbnParams(text) {
  const code = text.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{13}$/.test(code)) {
    return {EAN: code};
  }
  if (/^\d{9}[\dX]$/.test(code)) {
    return {ISBN: code};
  }
  return null;
}

const kinds = ['ser', 'alb', 'aut'];

// Keeps only the well-formed groups and rows of a catalogue answer, so that
// the screens can rely on { groups: { kind: { rows: [...], more } } }: an
// unexpected answer must not crash the app while rendering.
export function normalizePage(page) {
  const groups = {};
  for (const kind of kinds) {
    const group = page?.groups?.[kind];
    if (group && typeof group === 'object') {
      const rows = (Array.isArray(group.rows) ? group.rows : [])
        .filter(row => row && row.id != null)
        // The screens call string methods on the label
        .map(row =>
          row.label == null || typeof row.label === 'string'
            ? row
            : {...row, label: String(row.label)},
        );
      groups[kind] = {...group, rows, more: !!group.more && rows.length > 0};
    }
  }
  return {...page, groups};
}

// Appends the next page of a group to the current page
export function appendPage(previous, next, kind) {
  const current = previous?.groups?.[kind]?.rows ?? [];
  const group = next.groups[kind] ?? {rows: [], more: false};
  const known = new Set(current.map(row => row.id));
  return {
    ...previous,
    groups: {
      ...previous?.groups,
      [kind]: {
        ...group,
        rows: [...current, ...group.rows.filter(row => !known.has(row.id))],
      },
    },
  };
}

async function requestPage(params, offset, signal) {
  const isbn = isbnParams(params.q || '');
  if (isbn) {
    const editions = await catalogueRequest(
      'Album',
      {...isbn, mode: 2},
      signal,
    );
    const rows = (editions || [])
      .filter(item => item.ID_EDITION)
      .map(item => ({
        id: item.ID_EDITION,
        label: item.TITRE_TOME,
        subtitle: item.NOM_SERIE,
        cover: item.IMG_COUV,
        edition: item,
      }));
    return normalizePage({groups: {alb: {rows, more: false}}});
  }
  const page = await catalogueRequest('Catalogue', {...params, offset}, signal);
  if (!page?.groups || typeof page.groups !== 'object') {
    throw new Error('Le catalogue est indisponible.');
  }
  return normalizePage(page);
}

// Callers memoize params so unrelated renders keep the current page and request.
export function useCatalogue(params) {
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const pending = useRef(null);
  const load = useCallback(
    async (offset = 0, scope = params.scope) => {
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      setBusy(true);
      setError('');
      try {
        const result = await requestPage(
          {...params, scope},
          offset,
          controller.signal,
        );
        if (controller.signal.aborted) {
          return;
        }
        if (!offset) {
          setPage(result);
        } else {
          setPage(previous => appendPage(previous, result, scope));
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          if (!offset) {
            // The results of the previous params are no longer valid
            setPage(null);
          }
          setError(e.message || 'Recherche indisponible.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setBusy(false);
        }
      }
    },
    [params],
  );

  // The results of the previous params stay displayed until the new ones
  // arrive: clearing them at each typed letter makes the list flicker
  useEffect(() => {
    setError('');
    setBusy(true);
    const timer = setTimeout(load, params.q && !isbnParams(params.q) ? 300 : 0);
    return () => {
      clearTimeout(timer);
      pending.current?.abort();
    };
  }, [params, load]);
  return {page, busy, error, load};
}
