import API from "./api";

const API_ORIGIN = import.meta.env.VITE_API_BASE_URL
  ? import.meta.env.VITE_API_BASE_URL.replace(/\/api\/v1\/?$/, "")
  : (import.meta.env.DEV ? "http://localhost:8000" : "");

export const getProfile = () =>
  API.get("/users/profile").then((r) => r.data);

export const updateProfile = (data) =>
  API.patch("/users/profile", data).then((r) => r.data);

/** Upload avatar file. Returns profile with avatar_url. */
export const uploadAvatar = (file) => {
  const formData = new FormData();
  formData.append("file", file);
  return API.post("/users/profile/avatar", formData).then((r) => r.data);
};

/** Resolve avatar URL to full URL for img src. */
export const getAvatarUrl = (avatarUrl) => {
  if (!avatarUrl) return null;
  if (avatarUrl.startsWith("http")) return avatarUrl;
  return `${API_ORIGIN}${avatarUrl}`;
};
