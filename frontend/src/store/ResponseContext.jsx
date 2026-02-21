import { createContext, useContext, useState, useCallback } from "react";
import * as responseService from "../services/responseService";
import { getApiErrorMessage } from "../utils/errorHandler";

const ResponseContext = createContext();

export const useResponses = () => {
  const context = useContext(ResponseContext);
  if (!context) {
    throw new Error("useResponses must be used within ResponseProvider");
  }
  return context;
};

export const ResponseProvider = ({ children }) => {
  const [responses, setResponses] = useState([]);
  const [currentResponse, setCurrentResponse] = useState(null);
  const [complianceReport, setComplianceReport] = useState(null);
  const [vendorQuotes, setVendorQuotes] = useState([]);
  const [responseDocuments, setResponseDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({
    total: 0,
    skip: 0,
    limit: 20,
  });

  // Fetch all responses for current organization
  const fetchResponses = useCallback(async (params = {}) => {
    setLoading(true);
    setError(null);

    try {
      const response = await responseService.getResponses(params);
      setResponses(response.data || []);
      setPagination(response.meta || { total: 0, skip: 0, limit: 20 });
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to fetch responses");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Fetch responses error:", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch responses for a specific bid
  const fetchResponsesForBid = useCallback(async (bidId) => {
    setLoading(true);
    setError(null);

    try {
      const response = await responseService.getResponsesForBid(bidId);
      setResponses(response.data || []);
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to fetch bid responses");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Fetch bid responses error:", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch single response details
  const fetchResponseDetails = useCallback(async (responseId) => {
    setLoading(true);
    setError(null);

    try {
      const response = await responseService.getResponseById(responseId);
      setCurrentResponse(response.data);
      return response.data;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to fetch response details");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Fetch response details error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  // Create new response
  const createResponse = useCallback(async (bidId, responseData) => {
    setLoading(true);
    setError(null);

    try {
      const response = await responseService.createResponse(bidId, responseData);
      setCurrentResponse(response.data);
      return response.data;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to create response");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Create response error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  // Update response
  const updateResponse = useCallback(async (responseId, updateData) => {
    setLoading(true);
    setError(null);

    try {
      const response = await responseService.updateResponse(responseId, updateData);
      setCurrentResponse(response.data);
      return response.data;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to update response");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Update response error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  // Delete response
  const deleteResponse = useCallback(async (responseId) => {
    setLoading(true);
    setError(null);

    try {
      await responseService.deleteResponse(responseId);
      // Remove from list if present
      setResponses((prev) => prev.filter((r) => r.id !== responseId));
      if (currentResponse?.id === responseId) {
        setCurrentResponse(null);
      }
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to delete response");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Delete response error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, [currentResponse]);

  // Check compliance
  const checkCompliance = useCallback(async (responseId) => {
    setLoading(true);
    setError(null);

    try {
      const response = await responseService.checkCompliance(responseId);
      setComplianceReport(response.data);
      return response.data;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to check compliance");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Check compliance error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  // Get compliance report
  const fetchComplianceReport = useCallback(async (responseId) => {
    try {
      const response = await responseService.getComplianceReport(responseId);
      setComplianceReport(response.data);
      return response.data;
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("Fetch compliance report error:", err);
      }
      return null;
    }
  }, []);

  // Get vendor quotes
  const fetchVendorQuotes = useCallback(async (responseId) => {
    try {
      const response = await responseService.getVendorQuotes(responseId);
      setVendorQuotes(response.data || []);
      return response.data;
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("Fetch vendor quotes error:", err);
      }
      return [];
    }
  }, []);

  // Add vendor quote
  const addVendorQuote = useCallback(async (responseId, quoteData) => {
    setLoading(true);
    setError(null);

    try {
      const response = await responseService.addVendorQuote(responseId, quoteData);
      // Refresh quotes
      await fetchVendorQuotes(responseId);
      return response.data;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to add vendor quote");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Add vendor quote error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, [fetchVendorQuotes]);

  // Get response documents
  const fetchResponseDocuments = useCallback(async (responseId) => {
    try {
      const response = await responseService.getResponseDocuments(responseId);
      setResponseDocuments(response.data || []);
      return response.data;
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("Fetch response documents error:", err);
      }
      return [];
    }
  }, []);

  // Generate documents
  const generateTechnicalBid = useCallback(async (responseId) => {
    setLoading(true);
    setError(null);

    try {
      const response = await responseService.generateTechnicalBid(responseId);
      // Refresh documents list
      await fetchResponseDocuments(responseId);
      return response.data;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to generate technical bid");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Generate technical bid error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, [fetchResponseDocuments]);

  const generateFinancialBid = useCallback(async (responseId) => {
    setLoading(true);
    setError(null);

    try {
      const response = await responseService.generateFinancialBid(responseId);
      await fetchResponseDocuments(responseId);
      return response.data;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to generate financial bid");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Generate financial bid error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, [fetchResponseDocuments]);

  // Clear current response
  const clearCurrentResponse = useCallback(() => {
    setCurrentResponse(null);
    setComplianceReport(null);
    setVendorQuotes([]);
    setResponseDocuments([]);
    setError(null);
  }, []);

  // Clear error
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value = {
    // State
    responses,
    currentResponse,
    complianceReport,
    vendorQuotes,
    responseDocuments,
    loading,
    error,
    pagination,

    // Actions
    fetchResponses,
    fetchResponsesForBid,
    fetchResponseDetails,
    createResponse,
    updateResponse,
    deleteResponse,
    checkCompliance,
    fetchComplianceReport,
    fetchVendorQuotes,
    addVendorQuote,
    fetchResponseDocuments,
    generateTechnicalBid,
    generateFinancialBid,
    clearCurrentResponse,
    clearError,
  };

  return (
    <ResponseContext.Provider value={value}>
      {children}
    </ResponseContext.Provider>
  );
};
