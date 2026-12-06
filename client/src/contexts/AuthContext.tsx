import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { api, UserProfile, BanInfo } from '@/services/api';

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  banAlert: BanInfo | null;
  triggerBanAlert: (info: BanInfo) => void;
  clearBanAlert: () => void;
  login: (username: string, password: string) => Promise<UserProfile | null>;
  register: (data: { username: string; password: string; fullName: string; email?: string; confirmPassword?: string; verificationToken?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateUser: (data: { phone?: string; address?: string; fullName?: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [banAlert, setBanAlert] = useState<BanInfo | null>(null);

  const triggerBanAlert = useCallback((info: BanInfo) => {
    setUser(null);
    setBanAlert(info);
  }, []);

  const clearBanAlert = useCallback(() => {
    setBanAlert(null);
  }, []);

  const refreshInFlightRef = useRef(false);

  const refreshUser = useCallback(async () => {
    if (refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    try {
      const res = await api.getMe();
      if (res.banned && res.banInfo) {
        setUser(null);
        setBanAlert((prev) =>
          prev && JSON.stringify(prev) === JSON.stringify(res.banInfo) ? prev : res.banInfo!
        );
      } else if (res.authenticated && res.user) {
        setBanAlert(null);
        setUser((prev) =>
          prev && JSON.stringify(prev) === JSON.stringify(res.user) ? prev : res.user
        );
      } else {
        setUser((prev) => (prev === null ? prev : null));
      }
    } catch {
      // Keep current state on transient network failure during background polling
    } finally {
      refreshInFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const hasActiveSessionOrBan = Boolean(user || banAlert);

  // Auto-sync session, profile updates, and ban/unban status every 2 seconds without manual page reload
  useEffect(() => {
    const syncIfVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshUser();
      }
    };

    window.addEventListener('focus', syncIfVisible);
    document.addEventListener('visibilitychange', syncIfVisible);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && hasActiveSessionOrBan) {
        refreshUser();
      }
    }, 2000);

    return () => {
      window.removeEventListener('focus', syncIfVisible);
      document.removeEventListener('visibilitychange', syncIfVisible);
      window.clearInterval(intervalId);
    };
  }, [refreshUser, hasActiveSessionOrBan]);

  const login = async (username: string, password: string): Promise<UserProfile | null> => {
    const res = await api.login(username, password);
    if (res.success && res.user) {
      setBanAlert(null);
      setUser(res.user);
      return res.user;
    }
    return null;
  };

  const register = async (data: { username: string; password: string; fullName: string; email?: string; confirmPassword?: string; verificationToken?: string }) => {
    const res = await api.register(data);
    if (res.success && res.user) {
      setUser(res.user);
    }
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  const updateUser = async (data: { phone?: string; address?: string; fullName?: string }) => {
    try {
      const res = await api.updateProfile(data);
      if (res.success && res.user) {
        setUser(res.user);
        return;
      }
    } catch {}
    // Fallback: update local state directly so UI responds immediately
    setUser((prev) => (prev ? { ...prev, ...data } : null));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin: user?.role === 'admin',
        banAlert,
        triggerBanAlert,
        clearBanAlert,
        login,
        register,
        logout,
        refreshUser,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
