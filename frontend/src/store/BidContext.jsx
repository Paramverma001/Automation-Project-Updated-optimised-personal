import { createContext, useContext, useState, useCallback } from "react";
import * as bidService from "../services/bidService";
import { getApiErrorMessage } from "../utils/errorHandler";

const BidContext = createContext();

export const useBids = () => {
  const context = useContext(BidContext);
  if (!context) {
    throw new Error("useBids must be used within BidProvider");
  }
  return context;
};

export const BidProvider = ({ children }) => {
  const [bids, setBids] = useState([]);
  const [currentBid, setCurrentBid] = useState(null);
  const [bidAnalysis, setBidAnalysis] = useState(null);
  const [similarBids, setSimilarBids] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({
    total: 0,
    skip: 0,
    limit: 20,
  });

  // Fetch bids with filters and pagination
  const fetchBids = useCallback(async (params = {}) => {
    setLoading(true);
    setError(null);

    try {
      const response = await bidService.getBids(params);
      setBids(response.data || []);
      setPagination(response.meta || { total: 0, skip: 0, limit: 20 });
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to fetch bids");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Fetch bids error:", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch single bid details
  const fetchBidDetails = useCallback(async (bidId) => {
    setLoading(true);
    setError(null);
    setBidAnalysis(null);
    setSimilarBids([]);

    try {
      const response = await bidService.getBidById(bidId);
      setCurrentBid(response.data);
      return response.data;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to fetch bid details");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Fetch bid details error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  // Trigger AI analysis
  const analyzeBid = useCallback(async (bidId) => {
    setLoading(true);
    setError(null);

    try {
      const response = await bidService.analyzeBid(bidId);
      
      // Refresh bid details to get updated analyzed_at
      await fetchBidDetails(bidId);
      
      return response;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to analyze bid");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Analyze bid error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, [fetchBidDetails]);

  // Get analysis results
  const fetchBidAnalysis = useCallback(async (bidId) => {
    setLoading(true);
    setError(null);

    try {
      const response = await bidService.getBidAnalysis(bidId);
      setBidAnalysis(response.data);
      return response.data;
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Failed to fetch analysis");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Fetch analysis error:", err);
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  // Get similar bids
  const fetchSimilarBids = useCallback(async (bidId, limit = 5) => {
    try {
      const response = await bidService.getSimilarBids(bidId, limit);
      setSimilarBids(response.data || []);
      return response.data;
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("Fetch similar bids error:", err);
      }
      // Don't set error state for similar bids (non-critical)
      return [];
    }
  }, []);

  // Search bids
  const searchBids = useCallback(async (searchParams) => {
    setLoading(true);
    setError(null);

    try {
      const response = await bidService.searchBids(searchParams);
      setBids(response.data || []);
      setPagination(response.meta || { total: 0, skip: 0, limit: 20 });
    } catch (err) {
      const errorMsg = getApiErrorMessage(err, "Search failed");
      setError(errorMsg);
      if (import.meta.env.DEV) {
        console.error("Search bids error:", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Clear current bid
  const clearCurrentBid = useCallback(() => {
    setCurrentBid(null);
    setBidAnalysis(null);
    setSimilarBids([]);
    setError(null);
  }, []);

  // Clear error
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value = {
    // State
    bids,
    currentBid,
    bidAnalysis,
    similarBids,
    loading,
    error,
    pagination,

    // Actions
    fetchBids,
    fetchBidDetails,
    analyzeBid,
    fetchBidAnalysis,
    fetchSimilarBids,
    searchBids,
    clearCurrentBid,
    clearError,
  };

  return <BidContext.Provider value={value}>{children}</BidContext.Provider>;
};
