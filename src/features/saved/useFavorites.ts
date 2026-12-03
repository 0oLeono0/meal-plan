import { useEffect, useState } from 'react';
import { FAVORITES_KEY, readFavorites, setFavorite } from '../../adapters/savedMeals';

function loadFavorites() {
  try { return { ids: readFavorites(window.localStorage), error: false }; }
  catch { return { ids: [], error: true }; }
}

export function useFavorites() {
  const [state, setState] = useState(loadFavorites);
  const refresh = () => setState(loadFavorites());

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === FAVORITES_KEY || event.key === null) refresh();
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function toggle(id: string) {
    try {
      const storage = window.localStorage;
      const ids = setFavorite(storage, id, !readFavorites(storage).includes(id));
      setState({ ids, error: false });
    } catch { setState(previous => ({ ...previous, error: true })); }
  }

  return { ...state, refresh, toggle };
}
