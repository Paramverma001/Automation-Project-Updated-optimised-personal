// Response Service - API calls for bid response management

import API from "./api";

/**
 * Get list of responses for current organization
 * @param {Object} params - Query parameters
 * @param {number} params.skip - Pagination offset
 * @param {number} params.limit - Number of records
 * @param {string} params.status - Filter by status
 * @returns {Promise} Response list
 */
export const getResponses = async (params = {}) => {
  const { skip = 0, limit = 20, status } = params;
  
  const response = await API.get("/responses", {
    params: { skip, limit, status }
  });
  
  return response.data;
};

/**
 * Get responses for a specific bid
 * @param {string} bidId - Bid ID
 * @returns {Promise} List of responses for the bid
 */
export const getResponsesForBid = async (bidId) => {
  const response = await API.get(`/bids/${bidId}/responses`);
  return response.data;
};

/**
 * Get single response details
 * @param {string} responseId - Response ID
 * @returns {Promise} Response details
 */
export const getResponseById = async (responseId) => {
  const response = await API.get(`/responses/${responseId}`);
  return response.data;
};

/**
 * Create a new bid response
 * @param {string} bidId - Bid ID
 * @param {Object} responseData - Response data
 * @returns {Promise} Created response
 */
export const createResponse = async (bidId, responseData) => {
  const response = await API.post(`/bids/${bidId}/responses`, responseData);
  return response.data;
};

/**
 * Update response details
 * @param {string} responseId - Response ID
 * @param {Object} updateData - Data to update
 * @returns {Promise} Updated response
 */
export const updateResponse = async (responseId, updateData) => {
  const response = await API.patch(`/responses/${responseId}`, updateData);
  return response.data;
};

/**
 * Delete a response
 * @param {string} responseId - Response ID
 * @returns {Promise} Deletion confirmation
 */
export const deleteResponse = async (responseId) => {
  const response = await API.delete(`/responses/${responseId}`);
  return response.data;
};

/**
 * Check compliance for a response
 * @param {string} responseId - Response ID
 * @returns {Promise} Compliance check results
 */
export const checkCompliance = async (responseId) => {
  const response = await API.post(`/responses/${responseId}/check-compliance`);
  return response.data;
};

/**
 * Get compliance report
 * @param {string} responseId - Response ID
 * @returns {Promise} Compliance report
 */
export const getComplianceReport = async (responseId) => {
  const response = await API.get(`/responses/${responseId}/compliance-report`);
  return response.data;
};

/**
 * Generate technical bid document
 * @param {string} responseId - Response ID
 * @returns {Promise} Document generation job details
 */
export const generateTechnicalBid = async (responseId) => {
  const response = await API.post(`/responses/${responseId}/generate-technical-bid`);
  return response.data;
};

/**
 * Generate financial bid document
 * @param {string} responseId - Response ID
 * @returns {Promise} Document generation job details
 */
export const generateFinancialBid = async (responseId) => {
  const response = await API.post(`/responses/${responseId}/generate-financial-bid`);
  return response.data;
};

/**
 * Generate compliance Excel sheet
 * @param {string} responseId - Response ID
 * @returns {Promise} Document generation job details
 */
export const generateComplianceExcel = async (responseId) => {
  const response = await API.post(`/responses/${responseId}/generate-compliance-excel`);
  return response.data;
};

/**
 * Get all documents for a response
 * @param {string} responseId - Response ID
 * @returns {Promise} List of documents
 */
export const getResponseDocuments = async (responseId) => {
  const response = await API.get(`/responses/${responseId}/documents`);
  return response.data;
};

/**
 * Add vendor quote
 * @param {string} responseId - Response ID
 * @param {Object} quoteData - Vendor quote data
 * @returns {Promise} Created quote
 */
export const addVendorQuote = async (responseId, quoteData) => {
  const response = await API.post(`/responses/${responseId}/vendor-quotes`, quoteData);
  return response.data;
};

/**
 * Get vendor quotes for response
 * @param {string} responseId - Response ID
 * @returns {Promise} List of vendor quotes
 */
export const getVendorQuotes = async (responseId) => {
  const response = await API.get(`/responses/${responseId}/vendor-quotes`);
  return response.data;
};

/**
 * Finalize pricing for response
 * @param {string} responseId - Response ID
 * @param {Object} pricingData - Final pricing data
 * @returns {Promise} Finalized pricing
 */
export const finalizePricing = async (responseId, pricingData) => {
  const response = await API.post(`/responses/${responseId}/finalize-pricing`, pricingData);
  return response.data;
};
