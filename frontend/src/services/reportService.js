// Report Service - API calls for report generation

import API from "./api";

/**
 * Download bid summary report (Excel)
 * @param {Object} params - Query parameters
 * @param {string} params.keyword - Filter by keyword (optional)
 * @param {number} params.limit - Max bids to include (default 100)
 * @returns {Promise} Blob response for download
 */
export const downloadSummaryReport = async (params = {}) => {
  const { keyword, limit = 100 } = params;
  const response = await API.get("/reports/summary", {
    params: { format: "excel", keyword: keyword || undefined, limit },
    responseType: "blob",
  });
  return response;
};
