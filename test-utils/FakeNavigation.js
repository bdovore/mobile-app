import {act} from 'react-test-renderer';
import {openAlbum, setLastItem} from '../components/BrowsedLists';
import {ReturnDelay} from '../hooks/useReturnToItem';

// Focus listeners of a screen, all called by focus() as the navigation does
export function makeFocusEvents() {
  const listeners = new Set();
  return {
    addListener: (event, listener) => {
      if (event === 'focus') {
        listeners.add(listener);
      }
      return () => listeners.delete(listener);
    },
    focus: () => [...listeners].forEach(listener => listener()),
  };
}

// Opens the sheet of an album of the list, goes to another one, and comes back
export async function comeBackFromAlbum(getSiblings, from, to, focus) {
  const push = jest.fn();
  openAlbum({push}, from, false, getSiblings);
  setLastItem(push.mock.calls[0][1].listId, to);
  await act(async () => {
    focus();
    await new Promise(resolve => setTimeout(resolve, ReturnDelay + 20));
  });
}
