import { useEffect, useState } from 'react';
import { FAVORITES_KEY, readFavorites, setFavorite } from '../../adapters/savedMeals';
import { browserStorage, browserStorageEventKey } from '../../adapters/browserWorkspace';

function loadFavorites() {
  try { return { ids: readFavorites(browserStorage()), error: false }; }
  catch { return { ids: [], error: true }; }
}

export function useFavorites() {
  const [state, setState] = useState(loadFavorites);
  const refresh = () => setState(loadFavorites());

  useEffect(() => {
    function sync(event: StorageEvent) {
      const key = browserStorageEventKey(event);
      if (key === FAVORITES_KEY || key === null) refresh();
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function toggle(id: string) {
    try {
      const storage = browserStorage();
      const ids = setFavorite(storage, id, !readFavorites(storage).includes(id));
      setState({ ids, error: false });
    } catch { setState(previous => ({ ...previous, error: true })); }
  }

  return { ...state, refresh, toggle };
}
