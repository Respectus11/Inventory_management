import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiClient, AuthUser, UserRole } from '../services/apiClient';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'CASHIER':
      return '/pos';
    case 'INVENTORY_CLERK':
      return '/products';
    case 'OWNER':
      return '/analytics';
    case 'ADMIN':
      return '/admin';
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem('retailflow_user');
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  });
  const [loading, setLoading] = useState<boolean>(Boolean(localStorage.getItem('retailflow_token')));

  useEffect(() => {
    const token = localStorage.getItem('retailflow_token');
    if (!token) {
      setLoading(false);
      return;
    }

    apiClient
      .get<{ user: AuthUser }>('/auth/me')
      .then((res) => {
        setUser(res.data.user);
        localStorage.setItem('retailflow_user', JSON.stringify(res.data.user));
      })
      .catch(() => {
        localStorage.removeItem('retailflow_token');
        localStorage.removeItem('retailflow_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (identifier: string, password: string): Promise<AuthUser> => {
    const res = await apiClient.post<{ token: string; user: AuthUser }>('/auth/login', {
      identifier,
      password,
    });
    localStorage.setItem('retailflow_token', res.data.token);
    localStorage.setItem('retailflow_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('retailflow_token');
    localStorage.removeItem('retailflow_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
