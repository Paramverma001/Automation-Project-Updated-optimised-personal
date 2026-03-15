import { useState, useEffect } from "react";
import Card from "../components/ui/Card";
import { getCrawlConfig, updateCrawlConfig } from "../services/bidService";
import { Search, Plus, X, RefreshCw } from "lucide-react";

export default function Keywords() {
  const [keyword, setKeyword] = useState("");
  const [keywords, setKeywords] = useState([]);
  const [maxPages, setMaxPages] = useState(3);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadConfig = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getCrawlConfig();
      setKeywords(data.keywords || []);
      setMaxPages(data.max_pages ?? 3);
    } catch (err) {
      setError(err?.response?.data?.detail || "Failed to load keywords");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleAdd = async (e) => {
    e?.preventDefault();
    const kw = keyword.trim();
    if (!kw) return;
    if (keywords.includes(kw)) {
      setMessage("Keyword already exists");
      setTimeout(() => setMessage(""), 3000);
      return;
    }
    if (keywords.length >= 20) {
      setError("Maximum 20 keywords allowed");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const updated = [...keywords, kw];
      await updateCrawlConfig({ keywords: updated, max_pages: maxPages });
      setKeywords(updated);
      setKeyword("");
      setMessage("Keyword added. Scheduled crawl will use it.");
      setTimeout(() => setMessage(""), 4000);
    } catch (err) {
      setError(err?.response?.data?.detail || "Failed to add keyword");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (kw) => {
    setSaving(true);
    setError("");
    try {
      const updated = keywords.filter((k) => k !== kw);
      await updateCrawlConfig({ keywords: updated, max_pages: maxPages });
      setKeywords(updated);
      setMessage("Keyword removed");
      setTimeout(() => setMessage(""), 3000);
    } catch (err) {
      setError(err?.response?.data?.detail || "Failed to remove keyword");
    } finally {
      setSaving(false);
    }
  };

  const handleMaxPagesChange = async (val) => {
    const n = Math.max(1, Math.min(10, parseInt(val, 10) || 3));
    setMaxPages(n);
    setSaving(true);
    setError("");
    try {
      await updateCrawlConfig({ keywords, max_pages: n });
      setMessage("Settings saved");
      setTimeout(() => setMessage(""), 3000);
    } catch (err) {
      setError(err?.response?.data?.detail || "Failed to update");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 mb-2">Keywords</h1>
        <p className="text-gray-500">Loading...</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">Crawl Keywords</h1>
      <p className="text-gray-500 mb-6">
        Manage keywords for the scheduled GeM crawl. The system fetches bids matching these keywords periodically.
      </p>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800" role="status">
          {message}
        </div>
      )}

      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <Search className="h-5 w-5 text-primary-500" />
          <h2 className="font-semibold text-gray-900">Add keyword</h2>
        </div>
        <form onSubmit={handleAdd} className="flex gap-3 mb-6">
          <input
            type="text"
            placeholder="e.g. Laptop, Software, Hardware"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="flex-1 border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
          <button
            type="submit"
            disabled={saving || !keyword.trim()}
            className="inline-flex items-center gap-2 bg-primary-500 hover:bg-primary-600 text-white px-4 py-2.5 rounded-lg font-medium text-sm shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>

        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-900">Active keywords ({keywords.length}/20)</h2>
          <button
            type="button"
            onClick={loadConfig}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>

        {keywords.length === 0 ? (
          <p className="text-sm text-gray-500 py-4">No keywords yet. Add keywords above to schedule GeM fetches.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {keywords.map((kw) => (
              <li
                key={kw}
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary-50 text-primary-800 rounded-lg text-sm font-medium"
              >
                {kw}
                <button
                  type="button"
                  onClick={() => handleRemove(kw)}
                  disabled={saving}
                  className="text-primary-600 hover:text-primary-800 hover:bg-primary-100 rounded p-0.5 disabled:opacity-50"
                  aria-label={`Remove ${kw}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 pt-4 border-t border-gray-100">
          <label className="block text-sm font-medium text-gray-700 mb-1">Max pages per keyword (scheduled crawl)</label>
          <select
            value={maxPages}
            onChange={(e) => handleMaxPagesChange(e.target.value)}
            disabled={saving}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>
                {n} page{n > 1 ? "s" : ""}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500 mt-1">More pages = more bids per keyword, longer crawl time.</p>
        </div>
      </Card>
    </div>
  );
}
