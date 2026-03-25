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

/** Phase 6: Win/loss summary */
export const getWinLossSummary = async () => {
  const response = await API.get("/analytics/win-loss");
  return response.data;
};

/** Phase 6: Financial summary */
export const getFinancialSummary = async () => {
  const response = await API.get("/analytics/financial");
  return response.data;
};

/** Phase 6: Market analysis (summary + recommendations) */
export const getMarketAnalysis = async () => {
  const response = await API.get("/analytics/market-analysis");
  return response.data;
};

/** Top competitors / performance by category (from scraped bids + responses) */
export const getTopCompetitors = async (limit = 10) => {
  const response = await API.get("/analytics/top-competitors", { params: { limit } });
  return response.data;
};

/** Dashboard chart reset reports (per user, server). */
export const getDashboardChartResets = async (limit = 50) => {
  const response = await API.get("/analytics/dashboard/chart-resets", { params: { limit } });
  return response.data?.data ?? [];
};

export const postDashboardChartReset = async (stats) => {
  const response = await API.post("/analytics/dashboard/chart-resets", { stats: stats || {} });
  return response.data?.data ?? null;
};

export const deleteDashboardChartResets = async () => {
  const response = await API.delete("/analytics/dashboard/chart-resets");
  return response.data;
};
