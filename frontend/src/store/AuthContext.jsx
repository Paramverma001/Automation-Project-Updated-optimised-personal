import { createContext, useContext, useEffect, useState, useCallback } from "react";
import * as authService from "../services/authService";

const AuthContext = createContext();
const TOKEN_KEY = "token";

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY);

    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const userData = await authService.getMe();
      try {
        const { getProfile } = await import("../services/profileService");
        const profile = await getProfile();
        setUser({
          ...userData,
          avatar_url: profile.avatar_url ?? userData.avatar_url,
          full_name: [profile.first_name, profile.last_name].filter(Boolean).join(" ") || userData.full_name,
        });
      } catch {
        setUser(userData);
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("Auth failed:", err);
      }
      localStorage.removeItem(TOKEN_KEY);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  useEffect(() => {
    const handleLogout = () => {
      setUser(null);
    };

    window.addEventListener("auth:logout", handleLogout);
    return () => window.removeEventListener("auth:logout", handleLogout);
  }, []);

  const login = async (email, password) => {
    const { data } = await authService.loginUser(email, password);
    localStorage.setItem(TOKEN_KEY, data.access_token);
    await loadUser();
  };

  // Register: backend returns user object, not token. Login after register to get token.
  const register = async (email, password, fullName) => {
    await authService.registerUser({
      email,
      password,
      full_name: fullName,
    });
    const { data } = await authService.loginUser(email, password);
    localStorage.setItem(TOKEN_KEY, data.access_token);
    await loadUser();
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading, refreshUser: loadUser }}>
      {children}
    </AuthContext.Provider>
  );
};
