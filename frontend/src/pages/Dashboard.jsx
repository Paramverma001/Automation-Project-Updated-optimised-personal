import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FileText } from "lucide-react";
import StatCard from "../components/ui/StatCard";
import Card from "../components/ui/Card";
import AlertPanel from "../components/ui/AlertPanel";
import StatusBadge from "../components/ui/StatusBadge";
import { getDashboard } from "../services/analyticsService";
import { getBids } from "../services/bidService";

const PAGE_SIZE = 5;

export default function Dashboard() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dashboardData, setDashboardData] = useState(null);
  const [bids, setBids] = useState([]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [dashResult, bidsResult] = await Promise.allSettled([
          getDashboard(),
          getBids({ limit: 50 }),
        ]);
        if (dashResult.status === "fulfilled") {
          setDashboardData(dashResult.value);
        }
        if (bidsResult.status === "fulfilled") {
          setBids(Array.isArray(bidsResult.value) ? bidsResult.value : []);
        }
        const err1 = dashResult.status === "rejected" ? dashResult.reason : null;
        const err2 = bidsResult.status === "rejected" ? bidsResult.reason : null;
        const err = err1 || err2;
        if (err) {
          const msg = err?.response?.data?.detail
            ? (Array.isArray(err.response.data.detail) ? err.response.data.detail[0]?.msg : err.response.data.detail)
            : err?.message?.includes("Network") || !err?.response
            ? "Backend not reachable. Is it running on http://127.0.0.1:8000?"
            : "Failed to load dashboard";
          setError(msg);
        }
      } catch (err) {
        const msg = err?.response?.data?.detail || (!err?.response ? "Backend not reachable. Is it running?" : "Failed to load dashboard");
        setError(msg);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const stats = dashboardData?.statistics || {};
  const recentActivity = dashboardData?.recent_activity || [];
  const totalBids = stats.total_bids ?? 0;
  const last7Days = stats.bids_last_7_days ?? 0;
  const analyzedCount = stats.analyzed_count ?? 0;
  const byStatus = stats.by_compliance_status || {};
  const statusCount = Object.keys(byStatus).length;

  // Use recent activity or bids for the table
  const tableBids = recentActivity.length > 0
    ? recentActivity.map((a, i) => ({
        id: a.bid_id || i,
        bidNo: a.bid_id || "-",
        title: a.title || "-",
        department: "-",
        deadline: "-",
        status: a.analyzed ? "Analyzed" : "Open",
      }))
    : bids.slice(0, 20).map((b) => ({
        id: b._id || b.id,
        bidNo: b.bid_id || b.tender_id || b.id || "-",
        title: (b.title || b.bid_title || "").slice(0, 60),
        department: b.buyer_dept || b.buyer_ministry || "-",
        deadline: b.end_date || b.deadline || "-",
        status: b.status || "Open",
      }));

  const totalPages = Math.max(1, Math.ceil(tableBids.length / PAGE_SIZE));
  const start = (page - 1) * PAGE_SIZE;
  const pageBids = tableBids.slice(start, start + PAGE_SIZE);

  // Alerts from real data
  const alerts = [];
  const needsAnalysis = totalBids - analyzedCount;
  if (needsAnalysis > 0 && totalBids > 0) {
    alerts.push({
      id: "need-analysis",
      title: `${needsAnalysis} bid(s) need AI analysis`,
      description: "Run analysis from All Bids to extract requirements",
      variant: "info",
    });
  }
  if (last7Days > 0) {
    alerts.push({
      id: "new-bids",
      title: `${last7Days} new bid(s) in last 7 days`,
      description: "Check All Bids for latest opportunities",
      variant: "info",
    });
  }
  if (alerts.length === 0) {
    alerts.push({
      id: "welcome",
      title: "Welcome",
      description: "Fetch bids from GeM to get started",
      variant: "info",
    });
  }

  if (loading) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 mb-6">Dashboard</h1>
        <p className="text-gray-500">Loading dashboard...</p>
      </div>
    );
  }

  if (error && !dashboardData && bids.length === 0) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 mb-6">Dashboard</h1>
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-700 mb-2">{error}</p>
          <p className="text-sm text-gray-600 mb-4">
            Ensure backend is running: <code className="bg-gray-100 px-1 rounded">./run-backend.sh</code>
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-primary-500 text-white rounded-lg text-sm font-medium hover:bg-primary-600"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">Dashboard</h1>

      {error && (dashboardData || bids.length > 0) && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
          {error} <button type="button" onClick={() => window.location.reload()} className="underline ml-2">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard
          title="Total Bids"
          value={String(totalBids)}
          color="bg-primary-500"
          hint={last7Days > 0 ? `+${last7Days} this week` : ""}
        />
        <StatCard
          title="Analyzed"
          value={String(analyzedCount)}
          color="bg-teal-500"
          hint={totalBids > 0 ? `${Math.round((analyzedCount / totalBids) * 100)}%` : ""}
        />
        <StatCard
          title="Last 7 Days"
          value={String(last7Days)}
          color="bg-amber-500"
          hint="New bids"
        />
        <StatCard
          title="Compliance Statuses"
          value={String(statusCount)}
          color="bg-purple-500"
          hint="ELIGIBLE, NOT_ELIGIBLE, etc."
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="overflow-hidden">
            <h2 className="font-semibold text-lg text-gray-900 mb-4">Quick Stats</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-h-[120px]">
              <div className="flex items-center gap-3 rounded-lg bg-gray-50 border border-gray-100 p-4">
                <FileText className="h-8 w-8 text-primary-500" />
                <div>
                  <p className="font-medium text-gray-900">{totalBids} total bids</p>
                  <p className="text-sm text-gray-500">Stored in MongoDB</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-lg bg-gray-50 border border-gray-100 p-4">
                <FileText className="h-8 w-8 text-teal-500" />
                <div>
                  <p className="font-medium text-gray-900">{analyzedCount} analyzed</p>
                  <p className="text-sm text-gray-500">AI requirements extracted</p>
                </div>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-semibold text-lg text-gray-900">Recent Bids</h2>
              <button
                type="button"
                onClick={() => navigate("/bids")}
                className="text-sm text-primary-600 hover:text-primary-700 font-medium"
              >
                View all →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-gray-500 border-b border-gray-200">
                  <tr>
                    <th className="p-3 font-medium">Bid No</th>
                    <th className="p-3 font-medium">Title</th>
                    <th className="p-3 font-medium">Department</th>
                    <th className="p-3 font-medium">Deadline</th>
                    <th className="p-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pageBids.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-gray-500">
                        No bids yet. Go to All Bids → Fetch from GeM
                      </td>
                    </tr>
                  ) : (
                    pageBids.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer"
                        onClick={() => navigate("/bids")}
                      >
                        <td className="p-3 text-gray-900 font-medium">{row.bidNo}</td>
                        <td className="p-3 text-gray-900">{row.title}</td>
                        <td className="p-3 text-gray-600">{row.department}</td>
                        <td className="p-3 text-gray-600">{row.deadline}</td>
                        <td className="p-3">
                          <StatusBadge status={row.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="flex justify-end gap-1 mt-4">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`px-3 py-1 rounded text-sm font-medium transition ${
                      p === page
                        ? "bg-primary-500 text-white"
                        : "border border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div>
          <Card>
            <h2 className="font-semibold text-lg text-gray-900 mb-4">Alerts</h2>
            <div className="space-y-3">
              {alerts.map((a) => (
                <AlertPanel
                  key={a.id}
                  title={a.title}
                  description={a.description}
                  variant={a.variant}
                />
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
