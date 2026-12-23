"use client";
// Global Auth & Favourites context synced with the backend's httpOnly JWT cookies.

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

import {
  addFavourite,
  getFavourites,
  getMe,
  logoutUser,
  refreshSession,
  removeFavourite,
  type PlaceSummary,
  type UserOut,
} from "@/lib/api/client";

type AuthContextValue = {
  user: UserOut | null;
  loading: boolean;
  favourites: PlaceSummary[];
  favouriteIds: Set<number>;
  setUserDirect: (user: UserOut | null) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  toggleFavourite: (placeId: number) => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserOut | null>(null);
  const [favourites, setFavourites] = useState<PlaceSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFavourites = useCallback(async () => {
    try {
      const list = await getFavourites();
      setFavourites(list);
    } catch {
      setFavourites([]);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    setLoading(true);
    try {
      const me = await getMe();
      setUser(me);
      await loadFavourites();
    } catch {
      // Access token may have expired — attempt one silent refresh via httpOnly refresh cookie.
      try {
        const refreshed = await refreshSession();
        setUser(refreshed);
        await loadFavourites();
      } catch {
        setUser(null);
        setFavourites([]);
      }
    } finally {
      setLoading(false);
    }
  }, [loadFavourites]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setUserDirect = useCallback(
    async (nextUser: UserOut | null) => {
      setUser(nextUser);
      if (nextUser) {
        await loadFavourites();
      } else {
        setFavourites([]);
      }
    },
    [loadFavourites],
  );

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
      setFavourites([]);
    }
  }, []);

  const toggleFavourite = useCallback(
    async (placeId: number): Promise<boolean> => {
      const alreadySaved = favourites.some((p) => p.id === placeId);
      if (alreadySaved) {
        await removeFavourite(placeId);
        setFavourites((prev) => prev.filter((p) => p.id !== placeId));
        return false;
      }
      await addFavourite(placeId);
      await loadFavourites();
      return true;
    },
    [favourites, loadFavourites],
  );

  const favouriteIds = new Set(favourites.map((p) => p.id));

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        favourites,
        favouriteIds,
        setUserDirect,
        refreshUser,
        logout,
        toggleFavourite,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
