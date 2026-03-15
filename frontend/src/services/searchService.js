import API from "./api";

/**
 * Global search across bids, responses, organizations, templates.
 * @param {string} q - Search query
 * @returns {Promise<{bids: [], responses: [], organizations: [], templates: [], quick_links: []}>}
 */
export async function globalSearch(q) {
  const trimmed = (q || "").trim();
  if (!trimmed) {
    return { bids: [], responses: [], organizations: [], templates: [], quick_links: [] };
  }
  const { data } = await API.get("/search", { params: { q: trimmed } });
  return data;
}
