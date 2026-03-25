import { createContext, useContext, useEffect, useState, useCallback } from "react";
import * as authService from "../services/authService";
import { STORAGE_KEYS } from "../config/constants";
import { getItem, setItem, removeItem } from "../utils/safeStorage";

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    const token = getItem(STORAGE_KEYS.TOKEN);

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
        if (profile?.default_organization_id) {
          setItem(STORAGE_KEYS.ORGANIZATION_ID, String(profile.default_organization_id));
        } else {
          removeItem(STORAGE_KEYS.ORGANIZATION_ID);
        }
        setUser({
          ...userData,
          avatar_url: profile.avatar_url ?? userData.avatar_url,
          full_name: [profile.first_name, profile.last_name].filter(Boolean).join(" ") || userData.full_name,
          default_organization_id: profile.default_organization_id ?? null,
        });
      } catch {
        setUser(userData);
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("Auth failed:", err);
      }
      removeItem(STORAGE_KEYS.TOKEN);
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
    setItem(STORAGE_KEYS.TOKEN, data.access_token);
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
    setItem(STORAGE_KEYS.TOKEN, data.access_token);
    await loadUser();
  };

  const logout = () => {
    removeItem(STORAGE_KEYS.TOKEN);
    removeItem(STORAGE_KEYS.ORGANIZATION_ID);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading, refreshUser: loadUser }}>
      {children}
    </AuthContext.Provider>
  );
};
