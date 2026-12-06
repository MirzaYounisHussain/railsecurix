import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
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

  const refreshUser = async () => {
    try {
      const res = await api.getMe();
      if (res.banned && res.banInfo) {
        setUser(null);
        setBanAlert(res.banInfo);
      } else if (res.authenticated && res.user) {
        setUser(res.user);
      } else {
        setUser(null);
      }
    } catch (err) {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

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
