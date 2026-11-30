import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useToast } from './ToastContext';

export interface FavoriteItem {
  url: string;
  title: string;
  img: string;
}

type FavoritesMap = Record<string, { title: string; img: string }>;

interface FavoritesContextValue {
  favorites: FavoritesMap;
  isFavorite: (url: string) => boolean;
  toggleFavorite: (item: FavoriteItem) => boolean;
  removeFavorite: (url: string) => void;
}

const STORAGE_KEY = 'dhp-favs';

const FavoritesContext = createContext<FavoritesContextValue>({
  favorites: {},
  isFavorite: () => false,
  toggleFavorite: () => false,
  removeFavorite: () => {},
});

function loadFavorites(): FavoritesMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as FavoritesMap) || {} : {};
  } catch {
    return {};
  }
}

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const [favorites, setFavorites] = useState<FavoritesMap>(loadFavorites);
  const { pillToast } = useToast();

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setFavorites(loadFavorites());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const persist = useCallback(
    (next: FavoritesMap) => {
      setFavorites(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        pillToast('Trình duyệt đang chặn lưu dữ liệu');
      }
    },
    [pillToast]
  );

  const isFavorite = useCallback((url: string) => Boolean(favorites[url]), [favorites]);

  const toggleFavorite = useCallback(
    (item: FavoriteItem): boolean => {
      const next = { ...favorites };
      const adding = !next[item.url];
      if (adding) {
        next[item.url] = { title: item.title, img: item.img };
      } else {
        delete next[item.url];
      }
      persist(next);
      pillToast(adding ? 'Đã thêm vào yêu thích' : 'Đã bỏ khỏi yêu thích');
      return adding;
    },
    [favorites, persist, pillToast]
  );

  const removeFavorite = useCallback(
    (url: string) => {
      const next = { ...favorites };
      delete next[url];
      persist(next);
      pillToast('Đã bỏ khỏi yêu thích');
    },
    [favorites, persist, pillToast]
  );

  return (
    <FavoritesContext.Provider value={{ favorites, isFavorite, toggleFavorite, removeFavorite }}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  return useContext(FavoritesContext);
}
