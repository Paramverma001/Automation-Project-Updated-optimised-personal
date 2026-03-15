// Phase 7: Notifications API

import API from "./api";

export const getNotifications = async (params = {}) => {
  const { skip = 0, limit = 50, unread_only } = params;
  const response = await API.get("/notifications", {
    params: { skip, limit, unread_only },
  });
  return response.data;
};

export const getUnreadCount = async () => {
  const response = await API.get("/notifications/unread-count");
  return response.data;
};

export const markNotificationRead = async (notificationId) => {
  const response = await API.patch(`/notifications/${notificationId}`);
  return response.data;
};

export const markAllNotificationsRead = async () => {
  const response = await API.post("/notifications/mark-all-read");
  return response.data;
};

export const clearAllNotifications = async () => {
  const response = await API.delete("/notifications");
  return response.data;
};

export const getPreferences = async () => {
  const response = await API.get("/notifications/preferences");
  return response.data;
};

export const getPreferencesSchema = async () => {
  const response = await API.get("/notifications/preferences/schema");
  return response.data;
};

export const updatePreferences = async (prefs) => {
  const response = await API.put("/notifications/preferences", prefs);
  return response.data;
};
