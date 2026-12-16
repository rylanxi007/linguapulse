import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient, getAuthToken, setAuthToken } from '../services/apiClient';
import type { UserFullProfile } from '../types/api';

interface AuthContextValue {
  profile: UserFullProfile | null;
  loading: boolean;
  setSessionProfile: (data: UserFullProfile) => void;
  refreshProfile: (tokenOverride?: string) => Promise<UserFullProfile | null>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserFullProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const setSessionProfile = useCallback((data: UserFullProfile) => {
    setProfile(data);
    setLoading(false);
  }, []);

  const refreshProfile = useCallback(async (tokenOverride?: string) => {
    const token = tokenOverride ?? getAuthToken();
    if (!token) {
      setProfile(null);
      setLoading(false);
      return null;
    }
    try {
      const data = await apiClient.getProfile(token);
      setProfile(data);
      return data;
    } catch {
      if (getAuthToken() === token) {
        setProfile(null);
        setAuthToken(null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const logout = useCallback(() => {
    setAuthToken(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        setSessionProfile,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
