import { createContext, useContext, useState, useCallback, useEffect } from "react";
import * as organisationService from "../services/organisationService";
import { getApiErrorMessage } from "../utils/errorHandler";

const OrganisationContext = createContext();

export const useOrganisation = () => {
  const ctx = useContext(OrganisationContext);
  if (!ctx) throw new Error("useOrganisation must be used within OrganisationProvider");
  return ctx;
};

export const OrganisationProvider = ({ children }) => {
  const [organisations, setOrganisations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  const fetchOrganisations = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const data = await organisationService.getOrganizations();
      const list = Array.isArray(data) ? data : [];
      setOrganisations(list);
      setSelectedId((prev) => {
        if (prev && list.some((o) => (o.id ?? o.organisation_id) === prev)) return prev;
        return list[0]?.id ?? list[0]?.organisation_id ?? null;
      });
      // If empty list, that's okay - user just has no organizations yet
    } catch (err) {
      setOrganisations([]);
      const status = err.response?.status;
      
      // Log errors in development only
      if (import.meta.env.DEV) {
        console.error("Error fetching organizations:", err);
        console.error("Response:", err.response?.data);
      }
      
      let msg;
      if (status === 404) {
        msg = "Organizations API is not available. Make sure the backend is running (./run-backend.sh from project root) and includes the organizations routes. You can still use Dashboard and Profile.";
      } else if (status === 500) {
        const detail = err.response?.data?.detail || err.response?.data?.message || "Unknown server error";
        msg = `Server error: ${detail}. Check backend logs for details.`;
      } else {
        msg = getApiErrorMessage(err, "Could not load organizations.");
      }
      setFetchError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrganisations();
  }, []);

  const selected = organisations.find(
    (o) => (o.id ?? o.organisation_id) === selectedId
  ) ?? organisations[0] ?? null;

  return (
    <OrganisationContext.Provider
      value={{
        organisations,
        selected,
        selectedId,
        setSelectedId,
        loading,
        fetchOrganisations,
        fetchError,
        clearFetchError: () => setFetchError(null),
      }}
    >
      {children}
    </OrganisationContext.Provider>
  );
};
