/**
 * Centralized configuration constants.
 * Use env vars for environment-specific values; avoid hardcoding.
 */

/** API base URL - set VITE_API_BASE_URL in .env for production */
export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL || "").trim() ||
  (import.meta.env.DEV ? "http://localhost:8000/api/v1" : "/api/v1");

/** API origin (without /api/v1) for avatar/document URLs */
export const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || "").trim()
  ? (import.meta.env.VITE_API_BASE_URL || "").replace(/\/api\/v1\/?$/, "")
  : import.meta.env.DEV
    ? "http://localhost:8000"
    : "";

/** Request timeout in ms (3 min for long GeM/AI requests) */
export const API_TIMEOUT = Number(import.meta.env.VITE_API_TIMEOUT) || 180000;

/** Auth paths that should not redirect to login on 401 */
export const AUTH_PATHS = ["/", "/register", "/forgot-password", "/reset-password"];

/** localStorage keys */
export const STORAGE_KEYS = {
  TOKEN: "token",
  GEM_BID_REVIEWED: "gem_bid_reviewed",
  SAVED_EMAIL: "saved_login_email",
  SAVE_EMAIL_PREF: "save_login_email",
  SAVED_REGISTER_EMAIL: "saved_register_email",
  SAVED_REGISTER_NAME: "saved_register_name",
  SAVE_REGISTER_PREF: "save_register_details",
  /** Dashboard: snapshots when user resets charts (local history, max 50). */
  DASHBOARD_CHART_RESET_HISTORY: "gem_dashboard_chart_reset_history",
  /** Sent as X-Organization-Id for multi-tenant API scoping (sync with profile default). */
  ORGANIZATION_ID: "active_organization_id",
};
