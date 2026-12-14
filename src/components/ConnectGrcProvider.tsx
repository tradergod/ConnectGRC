'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getSessionUserId,
  getStorageMode,
  isDemoMode,
  loadDatabase,
  loginDemoAccount,
  loginRunnerAccount,
  logoutAccount,
  registerRunnerAccount,
  setSessionUserId,
} from '@/lib/client-api';
import type { DatabaseState, User, WatchBrand } from '@/lib/types';

interface SignupInput {
  email: string;
  password: string;
  name: string;
  nickname: string;
  clubName: string;
  watchBrand: WatchBrand;
  watchModel?: string;
}

interface ConnectGrcContextValue {
  db: DatabaseState | null;
  storageMode: 'supabase' | 'apk_local';
  demoMode: boolean;
  loading: boolean;
  isAuthenticated: boolean;
  currentUserId: string;
  currentUser: User | undefined;
  setCurrentUserId: (id: string) => void;
  login: (email: string, password: string) => { user?: User; error?: string };
  loginDemo: (demoUserId: string) => { user?: User; error?: string };
  signup: (input: SignupInput) => { user?: User; error?: string };
  logout: () => void;
  refresh: () => Promise<void>;
  isDarkRaceMode: boolean;
  setDarkRaceMode: (active: boolean) => void;
}

const ConnectGrcContext = createContext<ConnectGrcContextValue | null>(null);

export function ConnectGrcProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DatabaseState | null>(null);
  const [storageMode] = useState<'supabase' | 'apk_local'>(getStorageMode());
  const [demoMode, setDemoMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sessionUserId, setSessionUserIdState] = useState<string | null>(null);
  const [isDarkRaceMode, setDarkRaceMode] = useState(false);

  const refresh = useCallback(async () => {
    const latest = loadDatabase();
    setDb({ ...latest });
    setDemoMode(isDemoMode());
    setLoading(false);
  }, []);

  useEffect(() => {
    const loaded = loadDatabase();
    setDb({ ...loaded });
    setDemoMode(isDemoMode());
    const savedSession = getSessionUserId();
    if (savedSession && loaded.users.some((u) => u.id === savedSession)) {
      setSessionUserIdState(savedSession);
    }
    setLoading(false);
  }, []);

  const setCurrentUserId = useCallback((id: string) => {
    setSessionUserId(id);
    setSessionUserIdState(id);
    setDb({ ...loadDatabase() });
  }, []);

  const login = useCallback((email: string, password: string) => {
    const res = loginRunnerAccount(email, password);
    if (res.user) {
      setSessionUserIdState(res.user.id);
      setDemoMode(isDemoMode());
      setDb({ ...loadDatabase() });
    }
    return res;
  }, []);

  const loginDemo = useCallback((demoUserId: string) => {
    const res = loginDemoAccount(demoUserId);
    if (res.user) {
      setSessionUserIdState(res.user.id);
      setDemoMode(true);
      setDb({ ...loadDatabase() });
    }
    return res;
  }, []);

  const signup = useCallback((input: SignupInput) => {
    const res = registerRunnerAccount(input);
    if (res.user) {
      setSessionUserIdState(res.user.id);
      setDemoMode(false);
      setDb({ ...loadDatabase() });
    }
    return res;
  }, []);

  const logout = useCallback(() => {
    logoutAccount();
    setSessionUserIdState(null);
    setDemoMode(false);
    setDb({ ...loadDatabase() });
  }, []);

  const currentUser = sessionUserId ? db?.users.find((u) => u.id === sessionUserId) : undefined;
  const isAuthenticated = Boolean(currentUser);

  return (
    <ConnectGrcContext.Provider
      value={{
        db,
        storageMode,
        demoMode,
        loading,
        isAuthenticated,
        currentUserId: currentUser?.id ?? '',
        currentUser,
        setCurrentUserId,
        login,
        loginDemo,
        signup,
        logout,
        refresh,
        isDarkRaceMode,
        setDarkRaceMode,
      }}
    >
      {children}
    </ConnectGrcContext.Provider>
  );
}

export function useConnectGrc() {
  const ctx = useContext(ConnectGrcContext);
  if (!ctx) throw new Error('useConnectGrc must be used inside ConnectGrcProvider');
  return ctx;
}
