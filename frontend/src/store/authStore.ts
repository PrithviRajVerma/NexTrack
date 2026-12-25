import { useState, useEffect } from 'react';
import { UserProfile } from '@/types/global';
import { getStoredToken, setStoredToken, clearStoredToken } from '@/services/api/interceptors';
import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from '@/services/api/endpoints';
import { projectStore } from './projectStore';

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

let globalAuthState: AuthState = {
  user: null,
  token: getStoredToken(),
  isAuthenticated: !!getStoredToken(),
  isLoading: false,
};

const listeners = new Set<(state: AuthState) => void>();

const notify = () => {
  listeners.forEach((listener) => listener({ ...globalAuthState }));
};

export const authStore = {
  getState: () => globalAuthState,
  setAuth: (user: UserProfile, token: string) => {
    setStoredToken(token);
    globalAuthState = {
      user,
      token,
      isAuthenticated: true,
      isLoading: false,
    };
    notify();
  },
  setUser: (user: UserProfile | null) => {
    globalAuthState = {
      ...globalAuthState,
      user,
      isAuthenticated: !!user,
    };
    notify();
  },
  logout: async () => {
    try {
      await apiClient.post(ENDPOINTS.AUTH.LOGOUT);
    } catch {
      // Ignore network/401 errors during logout cleanup
    } finally {
      clearStoredToken();
      projectStore.reset();
      globalAuthState = {
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      };
      notify();
    }
  },
  refreshSession: async (): Promise<boolean> => {
    try {
      const res = await apiClient.post(ENDPOINTS.AUTH.REFRESH);
      if (res.data?.accessToken && res.data?.user) {
        authStore.setAuth(res.data.user, res.data.accessToken);
        return true;
      }
    } catch {
      // No valid refresh cookie
    }
    return false;
  },
  initAuth: async () => {
    if (globalAuthState.user) {
      return;
    }

    globalAuthState = { ...globalAuthState, isLoading: true };
    notify();

    // Exchange HttpOnly refresh_token cookie (covers OAuth2 login and page reload)
    const refreshed = await authStore.refreshSession();
    if (!refreshed) {
      clearStoredToken();
      globalAuthState = {
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      };
      notify();
    }
  },
  subscribe: (listener: (state: AuthState) => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useAuth() {
  const [state, setState] = useState<AuthState>(authStore.getState());

  useEffect(() => {
    return authStore.subscribe(setState);
  }, []);

  return {
    ...state,
    setAuth: authStore.setAuth,
    setUser: authStore.setUser,
    logout: authStore.logout,
  };
}
