import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { getPreferences } from "../services/settingsService";
import { useAuth } from "./AuthContext";

const PreferencesContext = createContext(null);

export const DEFAULTS = {
  in_app_notifications: true,
  email_alerts_new_bids: true,
  email_deadline_reminder: true,
  alert_keywords: [],
  items_per_page: 25,
  date_format: "DD/MM/YYYY",
  email_digest: "immediate",
  show_help_tips: true,
  auto_save_drafts: true,
  compact_mode: false,
};

export function PreferencesProvider({ children }) {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState(DEFAULTS);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setPrefs(DEFAULTS);
      setLoading(false);
      return;
    }
    try {
      const data = await getPreferences();
      setPrefs({ ...DEFAULTS, ...data });
    } catch {
      setPrefs(DEFAULTS);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const formatDate = useCallback(
    (date, options = {}) => {
      if (date == null) return "—";
      const d = date instanceof Date ? date : new Date(date);
      if (isNaN(d.getTime())) return String(date);
      const fmt = prefs.date_format || "DD/MM/YYYY";
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      if (options.dateTime) {
        const h = String(d.getHours()).padStart(2, "0");
        const m = String(d.getMinutes()).padStart(2, "0");
        return fmt === "MM/DD/YYYY"
          ? `${month}/${day}/${year} ${h}:${m}`
          : `${day}/${month}/${year} ${h}:${m}`;
      }
      return fmt === "MM/DD/YYYY"
        ? `${month}/${day}/${year}`
        : `${day}/${month}/${year}`;
    },
    [prefs.date_format]
  );

  const value = {
    prefs,
    loading,
    refresh,
    formatDate,
    itemsPerPage: prefs.items_per_page ?? 25,
    showHelpTips: prefs.show_help_tips ?? true,
    autoSaveDrafts: prefs.auto_save_drafts ?? true,
    compactMode: prefs.compact_mode ?? false,
  };

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    return {
      prefs: DEFAULTS,
      loading: false,
      refresh: () => {},
      formatDate: (d, opts) => {
        if (d == null) return "—";
        const date = d instanceof Date ? d : new Date(d);
        return isNaN(date.getTime()) ? String(d) : date.toLocaleDateString(undefined, opts?.dateTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
      },
      itemsPerPage: 25,
      showHelpTips: true,
      autoSaveDrafts: true,
      compactMode: false,
    };
  }
  return ctx;
}
