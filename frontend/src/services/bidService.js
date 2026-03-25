// Bid Service - API calls for bid management

import API from "./api";

/**
 * Get list of bids with optional filters and pagination
 * @param {Object} params - Query parameters
 * @param {number} params.skip - Number of records to skip (pagination)
 * @param {number} params.limit - Number of records to return
 * @param {string} params.status - Filter by status (ACTIVE, CLOSED, AWARDED, etc.)
 * @param {string} params.category - Filter by item category
 * @param {string} params.search - Search in title and bid number
 * @returns {Promise} Response with bids data and metadata
 */
export const getBids = async (params = {}) => {
  const { keyword, limit = 50 } = params;
  
  const response = await API.get("/bids", {
    params: { keyword: keyword || undefined, limit }
  });
  
  return response.data;
};

/**
 * Get single bid details by ID
 * @param {string} bidId - Bid ID
 * @returns {Promise} Bid details
 */
export const getBidById = async (bidId) => {
  const response = await API.get(`/bids/${bidId}`);
  return response.data;
};

/**
 * Mark bid's analysis as reviewed (clears Pending for review). Persists on server.
 * @param {string} bidId - Bid ID
 * @returns {Promise} Updated bid
 */
export const markBidAnalysisReviewed = async (bidId) => {
  const response = await API.patch(`/bids/${bidId}`, { analysis_reviewed: true });
  return response.data;
};

/**
 * Advanced bid search
 * @param {Object} searchParams - Advanced search parameters
 * @returns {Promise} Search results
 */
export const searchBids = async (searchParams) => {
  const response = await API.post("/bids/search", searchParams);
  return response.data;
};

/**
 * Trigger AI analysis for a bid
 * @param {string} bidId - Bid ID
 * @returns {Promise} Analysis job details
 */
export const analyzeBid = async (bidId) => {
  const response = await API.post(`/bids/${bidId}/analyze`);
  return response.data;
};

/**
 * Get AI analysis results for a bid
 * @param {string} bidId - Bid ID
 * @returns {Promise} Analysis results
 */
export const getBidAnalysis = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/analysis`);
  return response.data;
};

/**
 * Get extracted requirements from bid
 * @param {string} bidId - Bid ID
 * @returns {Promise} Requirements data
 */
export const getBidRequirements = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/requirements`);
  return response.data;
};

/**
 * Get compliance checklist for a bid
 * @param {string} bidId - Bid ID
 * @returns {Promise} Compliance checklist
 */
export const getBidCompliance = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/compliance-checklist`);
  return response.data;
};

/**
 * Document compatibility: required categories inferred from analysis vs tender vault uploads.
 * @param {string} bidId - Bid ID
 * @returns {Promise<{ data: object }>}
 */
export const getBidDocumentReadiness = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/document-readiness`);
  return response.data;
};

/**
 * Market price comparison: GeM + retail buckets (Amazon, Flipkart, IndiaMart, Snapdeal, etc.).
 * Backend uses SerpAPI Google Shopping, optional Rainforest (Amazon.in), optional webhook, or estimates.
 * @param {string} bidId - Bid ID
 * @returns {Promise} { sources, currency, market_meta? }
 */
export const getBidPriceComparison = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/price-comparison`);
  return response.data;
};

/**
 * Get similar bids via Qdrant vector similarity search.
 * Falls back to recent bids if similarity search is unavailable.
 */
export const getSimilarBids = async (bidId, limit = 5) => {
  try {
    const response = await API.get(`/bids/${bidId}/similar`, { params: { limit } });
    const data = Array.isArray(response.data) ? response.data : [];
    if (data.length > 0) return { data };
  } catch (_) {
    /* similarity search unavailable -- fall back */
  }
  const fallback = await getBids({ limit: limit });
  return { data: Array.isArray(fallback) ? fallback.slice(0, limit) : [] };
};

/**
 * Get stored Go/No-Go decision for a bid (if any).
 */
export const getBidDecision = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/decision`);
  return response.data;
};

/**
 * Run Go/No-Go decision agent for a bid and store result.
 */
export const runBidDecision = async (bidId) => {
  const response = await API.post(`/bids/${bidId}/decision`);
  return response.data;
};

/**
 * Get top recommended bids to pursue (Go/No-Go ranking).
 */
export const getTopRecommendedBids = async (params = {}) => {
  const { limit = 3, days = 7 } = params;
  const response = await API.get("/bids/recommendations/top", {
    params: { limit, days },
  });
  return response.data;
};

/**
 * Export bid as DOCX
 * @param {string} bidId - Bid ID (MongoDB _id)
 * @returns {Promise} Blob for download
 */
export const exportBidDocx = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/export-docx`, { responseType: "blob" });
  return response;
};

/**
 * Export bid as PDF (bid details, requirements, compliance)
 * @param {string} bidId - Bid ID (MongoDB _id)
 * @returns {Promise} Blob for download
 */
export const exportBidPdf = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/export-pdf`, { responseType: "blob" });
  return response;
};

/**
 * Export bid compliance as Excel
 * @param {string} bidId - Bid ID (MongoDB _id)
 * @returns {Promise} Blob for download
 */
export const exportBidExcel = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/export-excel`, { responseType: "blob" });
  return response;
};

/**
 * Download vendor pack (ZIP with Word + Excel). One-click, all details – reduces manual work.
 * @param {string} bidId - Bid ID (MongoDB _id)
 * @returns {Promise} Blob for download (ZIP)
 */
export const exportVendorPack = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/vendor-pack`, { responseType: "blob" });
  return response;
};

/**
 * Get PDF URL for bid (external link - use when pdf is from GeM directly).
 * GeM document URL: showbidDocument/{id} (bid-details is HTML page; showbidDocument opens document)
 * @param {Object} bid - Bid object
 * @returns {string|null} External URL for PDF
 */
export const getBidPdfUrl = (bid) => {
  const url = bid?.source_url || bid?.url || bid?.pdfUrl || null;
  if (!url) return null;
  // Fix legacy URLs: bid-details -> showbidDocument for document view
  if (url.includes("/bid-details/")) {
    return url.replace("/bid-details/", "/showbidDocument/");
  }
  return url;
};

/**
 * Download stored PDF (requires auth). Use when bid has pdf_stored_path (local storage).
 * @param {string} filename - Filename from pdf_stored_path (e.g. bid_123_abc.pdf)
 * @returns {Promise} Blob response
 */
export const downloadStoredPdf = async (filename) => {
  const response = await API.get(`/documents/pdf/${encodeURIComponent(filename)}`, { responseType: "blob" });
  return response;
};

/**
 * Get PDF URL for bid (presigned for S3, API path for local).
 * @param {string} bidId - Bid ID (MongoDB _id)
 * @returns {Promise<{url: string}>}
 */
export const getBidPdfUrlFromApi = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/pdf-url`);
  return response.data;
};

/**
 * Get crawl config (keywords for scheduled GeM scrape)
 */
export const getCrawlConfig = async () => {
  const response = await API.get("/bids/crawl-config");
  return response.data;
};

/**
 * Update crawl config (keywords and max_pages for scheduled crawl)
 * @param {Object} config - { keywords: string[], max_pages: number }
 */
export const updateCrawlConfig = async (config) => {
  const response = await API.put("/bids/crawl-config", config);
  return response.data;
};

/**
 * Update bid details (admin only)
 * @param {string} bidId - Bid ID
 * @param {Object} updateData - Data to update
 * @returns {Promise} Updated bid
 */
export const updateBid = async (bidId, updateData) => {
  const response = await API.patch(`/bids/${bidId}`, updateData);
  return response.data;
};
