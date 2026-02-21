import { useState, useEffect } from "react";
import { BarChart2, TrendingUp, FileText, Activity } from "lucide-react";
import Card from "../components/ui/Card";
import { getDashboard } from "../services/analyticsService";

export default function Analytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await getDashboard();
        setData(res);
      } catch (err) {
        const msg = err?.response?.data?.detail
          ? (Array.isArray(err.response.data.detail) ? err.response.data.detail[0]?.msg : err.response.data.detail)
          : !err?.response
          ? "Backend not reachable. Is it running on http://127.0.0.1:8000?"
          : "Failed to load analytics";
        setError(msg);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 mb-2">Analytics</h1>
        <p className="text-gray-500 mb-8">Loading dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 mb-2">Analytics</h1>
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg mb-4">
          <p className="text-red-700 mb-2">{error}</p>
          <button type="button" onClick={() => window.location.reload()} className="px-4 py-2 bg-primary-500 text-white rounded-lg text-sm font-medium hover:bg-primary-600">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const stats = data?.statistics || {};
  const insights = data?.category_insights || [];
  const recent = data?.recent_activity || [];

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">Analytics</h1>
      <p className="text-gray-500 mb-8">
        Phase 4: Market intelligence and bid statistics.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <FileText className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Total Bids</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.total_bids ?? 0}</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <TrendingUp className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Last 7 Days</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.bids_last_7_days ?? 0}</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg">
              <BarChart2 className="h-6 w-6 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Analyzed</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.analyzed_count ?? 0}</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-lg">
              <Activity className="h-6 w-6 text-amber-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">By Status</p>
              <p className="text-sm font-medium text-gray-700">
                {Object.keys(stats.by_compliance_status || {}).length} statuses
              </p>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Category Insights</h2>
          {insights.length === 0 ? (
            <p className="text-gray-500 text-sm">No category data yet. Fetch bids with keywords to see insights.</p>
          ) : (
            <ul className="space-y-2">
              {insights.slice(0, 10).map((item, i) => (
                <li key={i} className="flex justify-between text-sm">
                  <span className="text-gray-700">{item.keyword || "-"}</span>
                  <span className="font-medium text-gray-900">{item.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h2>
          {recent.length === 0 ? (
            <p className="text-gray-500 text-sm">No recent bids.</p>
          ) : (
            <ul className="space-y-3">
              {recent.slice(0, 5).map((item, i) => (
                <li key={i} className="text-sm border-b border-gray-100 pb-2 last:border-0">
                  <p className="font-medium text-gray-800 truncate">{item.title || "-"}</p>
                  <p className="text-gray-500 text-xs">
                    {item.scraped_at ? new Date(item.scraped_at).toLocaleString() : "-"}
                    {item.analyzed && " • Analyzed"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
