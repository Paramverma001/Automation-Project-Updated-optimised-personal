import API from "./api";

/** Profile update – PATCH /users/me (see /docs for schema). */
export const updateProfile = (data) => API.patch("/users/me", data);
