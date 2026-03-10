import API from "./api";

export const getProfile = () =>
  API.get("/users/profile").then((r) => r.data);

export const updateProfile = (data) =>
  API.patch("/users/profile", data).then((r) => r.data);
