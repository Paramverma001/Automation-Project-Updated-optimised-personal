/**
 * Extract user-friendly error message from API error response
 * Handles FastAPI error formats and common network errors
 */
export function getApiErrorMessage(err, fallback = "An error occurred") {
  // FastAPI validation errors (422)
  if (err.response?.data?.detail) {
    const detail = err.response.data.detail;
    
    // Array of validation errors
    if (Array.isArray(detail)) {
      return detail
        .map((error) => {
          if (error.msg) return error.msg;
          if (error.message) return error.message;
          return JSON.stringify(error);
        })
        .join(", ");
    }
    
    // String error message
    if (typeof detail === "string") {
      return detail;
    }
    
    // Object with message
    if (detail.message) {
      return detail.message;
    }
  }

  // Network errors
  if (err.message === "Network Error" || err.code === "ECONNREFUSED") {
    return "Cannot reach the server. Make sure the FastAPI backend is running (e.g. http://localhost:8000).";
  }

  // Timeout errors
  if (err.code === "ECONNABORTED") {
    return "Request timeout. Please try again.";
  }

  // HTTP status code errors
  if (err.response?.status) {
    switch (err.response.status) {
      case 400:
        const detail400 = err.response.data?.detail;
        if (detail400 === "LOGIN_BAD_CREDENTIALS" || (typeof detail400 === "string" && detail400.toLowerCase().includes("credential"))) {
          return "Invalid email or password. Register first if you don't have an account.";
        }
        return detail400 || err.response.data?.message || "Bad request. Please check your input.";
      case 401:
        return "Unauthorized. Please log in again.";
      case 403:
        return "Access denied. You don't have permission for this action.";
      case 404:
        return "This API endpoint is not available (404). Ensure the backend is running (./run-backend.sh) and that you are using the correct URL. Phase 1 backend provides: login, register, users/me, organizations.";
      case 409:
        return err.response.data?.detail || "Conflict. This resource already exists.";
      case 500:
        return "Server error. Please try again later.";
      case 503:
        return "Service unavailable. Please try again later.";
      default:
        return err.response.data?.message || `Error ${err.response.status}: ${err.response.statusText}`;
    }
  }

  // Generic error message
  return err.message || fallback;
}

/**
 * Check if error is a network error
 */
export function isNetworkError(err) {
  return err.message === "Network Error" || err.code === "ECONNREFUSED";
}

/**
 * Check if error is an authentication error
 */
export function isAuthError(err) {
  return err.response?.status === 401;
}

/**
 * Check if error is a validation error
 */
export function isValidationError(err) {
  return err.response?.status === 422 || err.response?.status === 400;
}
