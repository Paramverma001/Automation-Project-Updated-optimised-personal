import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, BarChart2, ChevronDown, ChevronUp, CheckCircle2, Circle, Clock } from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import StatCard from "../components/ui/StatCard";
import Card from "../components/ui/Card";
import AlertPanel from "../components/ui/AlertPanel";
import StatusBadge from "../components/ui/StatusBadge";
import { getDashboard, getWinLossSummary } from "../services/analyticsService";
import { getBids, getTopRecommendedBids } from "../services/bidService";

const PAGE_SIZE = 5;

export default function Dashboard() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dashboardData, setDashboardData] = useState(null);
  const [bids, setBids] = useState([]);
  const [topBids, setTopBids] = useState([]);
  const [winLoss, setWinLoss] = useState(null);
  const [expandedChart, setExpandedChart] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [dashResult, bidsResult, topResult, winLossResult] = await Promise.allSettled([
          getDashboard(),
          getBids({ limit: 50 }),
          getTopRecommendedBids({ limit: 3, days: 7 }),
          getWinLossSummary().catch(() => null),
        ]);
        if (cancelled) return;
        if (dashResult.status === "fulfilled") {
          setDashboardData(dashResult.value);
        }
        if (bidsResult.status === "fulfilled") {
          setBids(Array.isArray(bidsResult.value) ? bidsResult.value : []);
        }
        if (topResult.status === "fulfilled") {
          setTopBids(Array.isArray(topResult.value) ? topResult.value : []);
        }
        if (winLossResult.status === "fulfilled" && winLossResult.value) {
          setWinLoss(winLossResult.value);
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
        if (cancelled) return;
        const msg = err?.response?.data?.detail || (!err?.response ? "Backend not reachable. Is it running?" : "Failed to load dashboard");
        setError(msg);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const stats = dashboardData?.statistics || {};
  const recentActivity = dashboardData?.recent_activity || [];
  const totalBids = stats.total_bids ?? 0;
  const last7Days = stats.bids_last_7_days ?? 0;
  const analyzedCount = stats.analyzed_count ?? 0;
  const byStatus = stats.by_compliance_status || {};
  const statusCount = Object.keys(byStatus).length;

  const categoryInsights = dashboardData?.category_insights || [];
  const compliancePieData = Object.entries(byStatus).map(([name, count]) => ({ name: name || "Not set", value: count }));
  const categoryBarData = categoryInsights.slice(0, 10).map((c) => ({ name: (c.keyword || "").slice(0, 12), count: c.count || 0 }));
  const winLossBarData = winLoss
    ? [
        { name: "Draft", count: winLoss.draft ?? 0 },
        { name: "Submitted", count: winLoss.submitted ?? 0 },
        { name: "Won", count: winLoss.won ?? 0 },
        { name: "Lost", count: winLoss.lost ?? 0 },
        { name: "Other", count: winLoss.other ?? 0 },
      ].filter((d) => d.count > 0)
    : [];

  const dueThisWeek = Array.isArray(bids)
    ? bids.filter((b) => {
        const d = b.end_date || b.deadline || b.last_date;
        if (!d) return false;
        const end = new Date(d);
        const now = new Date();
        const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        return end >= now && end <= weekFromNow;
      }).length
    : 0;

  const winRate =
    winLoss && (winLoss.won ?? 0) + (winLoss.lost ?? 0) > 0
      ? Math.round(((winLoss.won ?? 0) / ((winLoss.won ?? 0) + (winLoss.lost ?? 0))) * 100)
      : null;

  const upcomingDeadlines = Array.isArray(bids)
    ? bids
        .map((b) => ({
          bid_id: b.bid_id || b.tender_id || b._id || b.id,
          title: (b.title || b.bid_title || "").slice(0, 50),
          end_date: b.end_date || b.deadline || b.last_date,
        }))
        .filter((b) => b.end_date)
        .sort((a, b) => new Date(a.end_date) - new Date(b.end_date))
        .slice(0, 5)
    : [];

  const CHART_COLORS = ["#2196F3", "#14b8a6", "#f59e0b", "#8b5cf6", "#ef4444", "#6b7280"];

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
      title: `${last7Days} new bids fetched (last 7 days)`,
      description: "View in All Bids for latest opportunities",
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
    <div className="space-y-6">
      <div className="pb-2">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">Overview of bids, analysis, and activity</p>
      </div>

      {error && (dashboardData || bids.length > 0) && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
          {error} <button type="button" onClick={() => window.location.reload()} className="underline ml-2">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Active Bids"
          value={String(totalBids)}
          color="bg-primary-500"
          hint={last7Days > 0 ? `${last7Days} new bids fetched (7d)` : ""}
        />
        <StatCard
          title="Responses In Progress"
          value={String(winLoss?.draft ?? 0)}
          color="bg-amber-500"
          hint="Draft responses"
        />
        <StatCard
          title="Due This Week"
          value={String(dueThisWeek)}
          color="bg-red-500"
          hint="Submission deadlines"
        />
        <StatCard
          title="Win Rate"
          value={winRate != null ? `${winRate}%` : "—"}
          color="bg-emerald-500"
          hint={winLoss ? `Won ${winLoss.won ?? 0} / Lost ${winLoss.lost ?? 0}` : ""}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Bid Workspace</h2>
          <p className="text-xs text-gray-500 mb-4">Stages for each bid: discover, analyze, add quotes, finalize pricing, prepare documents, submit.</p>
          <div className="flex flex-wrap items-center gap-2">
            {["Discover", "Analyze", "Quotes", "Pricing", "Documents", "Submit"].map((step, i) => {
              const done =
                (step === "Discover" && totalBids > 0) ||
                (step === "Analyze" && analyzedCount > 0) ||
                (step === "Quotes" && (winLoss?.draft ?? 0) > 0) ||
                (step === "Pricing" && (winLoss?.submitted ?? 0) > 0);
              return (
                <span key={step} className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-medium ${
                      done ? "bg-emerald-100 text-emerald-700" : "bg-gray-200 text-gray-500"
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className="text-sm font-medium text-gray-700">{step}</span>
                  {i < 5 && <ChevronDown className="h-4 w-4 text-gray-400 rotate-[-90deg]" />}
                </span>
              );
            })}
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Activity &amp; Deadlines</h2>
          <p className="text-xs text-gray-500 mb-3">Upcoming Deadlines</p>
          {upcomingDeadlines.length === 0 ? (
            <p className="text-sm text-gray-500">No upcoming deadlines. Fetch bids to see due dates.</p>
          ) : (
            <ul className="space-y-3">
              {upcomingDeadlines.map((item, i) => (
                <li key={item.bid_id || i} className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-600">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">{item.title || item.bid_id}</p>
                    <p className="text-xs text-gray-500">
                      {item.end_date ? new Date(item.end_date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/bids")}
                    className="text-xs font-medium text-primary-600 hover:text-primary-700 shrink-0"
                  >
                    View
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Charts: open card to see chart (per doc UI) */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <BarChart2 className="h-5 w-5 text-primary-500" />
          Charts
        </h2>
        <p className="text-sm text-gray-500">Click a card to expand and view the chart.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Compliance breakdown */}
          <Card
            className={`overflow-hidden transition-all cursor-pointer hover:shadow-md ${expandedChart === "compliance" ? "ring-2 ring-primary-500" : ""}`}
            onClick={() => setExpandedChart(expandedChart === "compliance" ? null : "compliance")}
          >
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-purple-50 rounded-lg">
                  <BarChart2 className="h-5 w-5 text-purple-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900">Compliance breakdown</p>
                  <p className="text-xs text-gray-500">{statusCount} statuses</p>
                </div>
              </div>
              {expandedChart === "compliance" ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />}
            </div>
            {expandedChart === "compliance" && (
              <div className="px-4 pb-4 pt-0 border-t border-gray-100">
                {compliancePieData.length === 0 ? (
                  <p className="text-sm text-gray-500 py-6 text-center">No compliance data yet. Run analysis on bids.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={compliancePieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={2}
                        dataKey="value"
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      >
                        {compliancePieData.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => [value, "Count"]} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            )}
          </Card>

          {/* Bids by category */}
          <Card
            className={`overflow-hidden transition-all cursor-pointer hover:shadow-md ${expandedChart === "category" ? "ring-2 ring-primary-500" : ""}`}
            onClick={() => setExpandedChart(expandedChart === "category" ? null : "category")}
          >
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-teal-50 rounded-lg">
                  <BarChart2 className="h-5 w-5 text-teal-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900">Bids by category</p>
                  <p className="text-xs text-gray-500">{categoryInsights.length} keywords</p>
                </div>
              </div>
              {expandedChart === "category" ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />}
            </div>
            {expandedChart === "category" && (
              <div className="px-4 pb-4 pt-0 border-t border-gray-100">
                {categoryBarData.length === 0 ? (
                  <p className="text-sm text-gray-500 py-6 text-center">No category data. Fetch bids with keywords.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={categoryBarData} layout="vertical" margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                      <XAxis type="number" />
                      <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#2196F3" radius={[0, 4, 4, 0]} name="Bids" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            )}
          </Card>

          {/* Response outcomes (Win/Loss) */}
          <Card
            className={`overflow-hidden transition-all cursor-pointer hover:shadow-md ${expandedChart === "winloss" ? "ring-2 ring-primary-500" : ""}`}
            onClick={() => setExpandedChart(expandedChart === "winloss" ? null : "winloss")}
          >
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-50 rounded-lg">
                  <BarChart2 className="h-5 w-5 text-emerald-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900">Response outcomes</p>
                  <p className="text-xs text-gray-500">Won / Lost / Draft</p>
                </div>
              </div>
              {expandedChart === "winloss" ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />}
            </div>
            {expandedChart === "winloss" && (
              <div className="px-4 pb-4 pt-0 border-t border-gray-100">
                {winLossBarData.length === 0 ? (
                  <p className="text-sm text-gray-500 py-6 text-center">No response data yet. Create responses to see outcomes.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={winLossBarData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="count" fill="#14b8a6" radius={[4, 4, 0, 0]} name="Count" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="overflow-hidden">
            <h2 className="font-semibold text-lg text-gray-900 mb-4 pb-2 border-b border-gray-100">Quick Stats</h2>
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
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-gray-100">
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

        <div className="space-y-6">
          <Card>
            <h2 className="font-semibold text-lg text-gray-900 mb-4 pb-2 border-b border-gray-100">Alerts</h2>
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
          {topBids.length > 0 && (
            <Card>
              <h2 className="font-semibold text-lg text-gray-900 mb-4 pb-2 border-b border-gray-100">
                Top recommended bids (Go/No-Go)
              </h2>
              <ul className="space-y-3 text-sm">
                {topBids.map((item, idx) => {
                  const b = item.bid || {};
                  const d = item.decision || {};
                  return (
                    <li
                      key={b._id || idx}
                      className="flex items-start justify-between gap-3 border-b border-gray-100 pb-2 last:border-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 truncate">
                          {b.bid_id || b.id || "-"}
                        </p>
                        <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">
                          {b.title || "-"}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            d.label === "GO"
                              ? "bg-emerald-100 text-emerald-700"
                              : d.label === "NO_GO"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {d.label === "NO_GO" ? "NO-GO" : d.label || "BORDERLINE"}
                        </span>
                        {typeof d.score === "number" && (
                          <span className="text-[10px] text-gray-500">
                            Score: {d.score}/100
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
