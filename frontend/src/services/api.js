import axios from "axios";

// In dev: use backend directly (avoids proxy timeouts on long requests like AI analysis).
// In prod: use VITE_API_BASE_URL or relative /api/v1.
const baseURL = import.meta.env.VITE_API_BASE_URL
  ?? (import.meta.env.DEV ? "http://localhost:8000/api/v1" : "/api/v1");

const API = axios.create({
  baseURL,
  timeout: 180000, // 3 min - GeM fetch can take 1-2 min
  headers: {
    "Content-Type": "application/json",
  },
});

// Attach token automatically to every request
API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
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
      localStorage.removeItem("token");
      
      // Dispatch custom event to notify AuthContext
      window.dispatchEvent(new Event("auth:logout"));
      
      // Only redirect if not already on auth pages
      const currentPath = window.location.pathname;
      if (!["/", "/register", "/forgot-password", "/reset-password"].includes(currentPath)) {
        window.location.href = "/";
      }
    }
    return Promise.reject(error);
  }
);

export default API;
