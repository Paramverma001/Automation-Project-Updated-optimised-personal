import axios from "axios";
import { API_BASE_URL, API_TIMEOUT, AUTH_PATHS, STORAGE_KEYS } from "../config/constants";
import { getItem, removeItem } from "../utils/safeStorage";

const API = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,
  headers: {
    "Content-Type": "application/json",
    "X-Client": "tender-ui",
  },
});

/** Do not clear session / hard-redirect on 401 for unauthenticated auth attempts. */
function isAuthAttemptRequest(config) {
  const url = (config?.url || "").toString();
  return (
    url.includes("/auth/login") ||
    url.includes("/auth/register") ||
    url.includes("/auth/forgot-password") ||
    url.includes("/auth/reset-password")
  );
}

// Attach token automatically to every request
API.interceptors.request.use(
  (config) => {
    const token = getItem(STORAGE_KEYS.TOKEN);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    const orgId = getItem(STORAGE_KEYS.ORGANIZATION_ID);
    if (orgId) {
      config.headers["X-Organization-Id"] = orgId;
    }
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      config.headers["X-Request-ID"] = crypto.randomUUID();
    }
    if (config.data instanceof FormData) {
      delete config.headers["Content-Type"];
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Handle response errors (401 = token invalid/expired; skip during login/register)
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const cfg = error.config;
    if (error.response?.status === 401 && !isAuthAttemptRequest(cfg)) {
      removeItem(STORAGE_KEYS.TOKEN);

      window.dispatchEvent(new Event("auth:logout"));

      const currentPath = window.location.pathname;
      if (!AUTH_PATHS.includes(currentPath)) {
        window.location.href = "/";
      }
    }
    return Promise.reject(error);
  }
);

export default API;
