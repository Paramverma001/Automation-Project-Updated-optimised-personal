import axios from "axios";
import { API_BASE_URL, API_TIMEOUT, AUTH_PATHS, STORAGE_KEYS } from "../config/constants";
import { getItem, removeItem } from "../utils/safeStorage";

const API = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,
  headers: {
    "Content-Type": "application/json",
  },
});

// Attach token automatically to every request
API.interceptors.request.use(
  (config) => {
    const token = getItem(STORAGE_KEYS.TOKEN);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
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

// Handle response errors (401 = token invalid/expired)
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      removeItem(STORAGE_KEYS.TOKEN);
      
      // Dispatch custom event to notify AuthContext
      window.dispatchEvent(new Event("auth:logout"));
      
      // Only redirect if not already on auth pages
      const currentPath = window.location.pathname;
      if (!AUTH_PATHS.includes(currentPath)) {
        window.location.href = "/";
      }
    }
    return Promise.reject(error);
  }
);

export default API;
