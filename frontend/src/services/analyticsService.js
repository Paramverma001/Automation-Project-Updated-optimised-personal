// Analytics Service - Phase 4 Market Intelligence

import API from "./api";

/**
 * Get dashboard data (stats, insights, recent activity)
 */
export const getDashboard = async () => {
  const response = await API.get("/analytics/dashboard");
  return response.data;
};

/**
 * Get bid statistics
 */
export const getBidStatistics = async () => {
  const response = await API.get("/analytics/bid-statistics");
  return response.data;
};

/**
 * Get category/keyword insights
 */
export const getCategoryInsights = async () => {
  const response = await API.get("/analytics/category-insights");
  return response.data;
};

/**
 * Get recent activity
 */
export const getRecentActivity = async (limit = 10) => {
  const response = await API.get("/analytics/recent-activity", { params: { limit } });
  return response.data;
};
