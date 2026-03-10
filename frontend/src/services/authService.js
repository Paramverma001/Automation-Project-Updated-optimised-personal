import API from "./api";

/**
 * REGISTER - POST /auth/register
 * Body: { email: string, password: string, full_name?: string }
 * Response: { access_token: string, token_type: "bearer" }
 */
export const registerUser = (body) =>
  API.post("/auth/register", body);

/**
 * LOGIN - POST /auth/login
 * FastAPI users expects form data with "username" (email) and "password"
 * Response: { access_token: string, token_type: "bearer" }
 */
export const loginUser = (email, password) => {
  const formData = new URLSearchParams();
  formData.append("username", email); // FastAPI uses "username" field for email
  formData.append("password", password);
  
  return API.post("/auth/login", formData, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
  });
};

/**
 * GET CURRENT USER - GET /users/me
 * Requires Authorization: Bearer <token>
 * Response: { id, email, full_name, is_active, is_superuser, is_verified }
 */
export const getMe = () =>
  API.get("/users/me").then((r) => r.data);

/**
 * PASSWORD RESET REQUEST - POST /auth/forgot-password
 * Body: { email: string }
 */
export const requestPasswordReset = (email) =>
  API.post("/auth/forgot-password", { email });

/**
 * PASSWORD RESET CONFIRM - POST /auth/reset-password
 * Body: { token: string, password: string }
 */
export const resetPassword = (token, password) =>
  API.post("/auth/reset-password", { token, password });

export const updateMe = (data) =>
  API.patch("/users/me", data).then((r) => r.data);
