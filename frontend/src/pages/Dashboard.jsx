import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, BarChart2, ChevronDown, ChevronUp, CheckCircle2, Circle, Clock, RefreshCw } from "lucide-react";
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
import HelpTip from "../components/ui/HelpTip";
import { usePreferences } from "../store/PreferencesContext";
import { getDashboard, getWinLossSummary } from "../services/analyticsService";
import { getBids, getTopRecommendedBids } from "../services/bidService";

const PAGE_SIZE = 5;

export default function Dashboard() {
  const navigate = useNavigate();
  const { formatDate } = usePreferences();
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dashboardData, setDashboardData] = useState(null);
  const [bids, setBids] = useState([]);
  const [topBids, setTopBids] = useState([]);
  const [winLoss, setWinLoss] = useState(null);
  const [expandedChart, setExpandedChart] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    else setRefreshing(true);
    setError("");
    try {
      const [dashResult, bidsResult, topResult, winLossResult] = await Promise.allSettled([
        getDashboard(),
        getBids({ limit: 50 }),
        getTopRecommendedBids({ limit: 3, days: 7 }),
        getWinLossSummary().catch(() => null),
      ]);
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
          ? "Backend not reachable. Ensure the backend is running and VITE_API_BASE_URL is set correctly."
          : "Failed to load dashboard";
        setError(msg);
      }
    } catch (err) {
      const msg = err?.response?.data?.detail || (!err?.response ? "Backend not reachable. Ensure the backend is running." : "Failed to load dashboard");
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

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

  const trends = dashboardData?.trends || {};
  const _ensureChartData = (arr, fallbackVal) => {
    if (Array.isArray(arr) && arr.length > 0) return arr;
    const v = fallbackVal ?? 0;
    return [0, 1, 2, 3, 4].map((i) => ({ name: String(i), value: v }));
  };
  const activeBidsTrend = _ensureChartData(trends.bids_over_time, totalBids);
  const responsesTrend = _ensureChartData(trends.responses_over_time, winLoss?.draft ?? 0);
  const dueThisWeekTrend = _ensureChartData(trends.due_over_time, dueThisWeek);
  const winRateSlice =
    winRate != null
      ? [
          { name: "Won", value: winRate },
          { name: "Other", value: Math.max(0, 100 - winRate) },
        ]
      : [
          { name: "Won", value: 0 },
          { name: "Other", value: 100 },
        ];

  // Responses bar chart: Draft, Submitted, Won, Lost (always 4 bars for consistent layout)
  const responsesBarData = winLoss
    ? [
        { name: "D", value: winLoss.draft ?? 0 },
        { name: "S", value: winLoss.submitted ?? 0 },
        { name: "W", value: winLoss.won ?? 0 },
        { name: "L", value: winLoss.lost ?? 0 },
      ]
    : [
        { name: "D", value: 0 },
        { name: "S", value: 0 },
        { name: "W", value: 0 },
        { name: "L", value: 0 },
      ];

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
            onClick={() => loadDashboard(true)}
            className="px-4 py-2 bg-primary-500 text-white rounded-lg text-sm font-medium hover:bg-primary-600"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="pb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-bold text-[#212121]">Dashboard</h1>
          <p className="text-[#616161] text-sm mt-1">Overview of bids, analysis, and activity — live data from your platform</p>
        </div>
        <button
          type="button"
          onClick={() => loadDashboard(false)}
          disabled={refreshing || loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 hover:border-gray-300 transition-colors disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
          title="Refresh dashboard with latest data"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>
      <HelpTip message="Use the Quick Stats to track bids and responses. Click on any bid to view details or run AI analysis." id="dashboard-tip" />

      {error && (dashboardData || bids.length > 0) && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
          {error} <button type="button" onClick={() => window.location.reload()} className="underline ml-2">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Bids"
          value={String(totalBids)}
          color="bg-[#2196F3]"
          hint={last7Days > 0 ? `${last7Days} new bids fetched (7d)` : ""}
          trend={last7Days > 0 ? `+${Math.min(last7Days, 99)}%` : (totalBids > 0 ? "+0%" : null)}
          chart={
            <ResponsiveContainer width={80} height={56}>
              <BarChart data={activeBidsTrend} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                <Bar dataKey="value" fill="#2196F3" radius={[2, 2, 0, 0]} minPointSize={3} />
              </BarChart>
            </ResponsiveContainer>
          }
        />
        <StatCard
          title="Responses In Progress"
          value={String(winLoss?.draft ?? 0)}
          color="bg-[#4CAF50]"
          hint="Draft responses"
          trend="→0%"
          chart={
            <ResponsiveContainer width={80} height={56}>
              <BarChart data={responsesBarData} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                <Bar dataKey="value" fill="#4CAF50" radius={[2, 2, 0, 0]} minPointSize={3} />
              </BarChart>
            </ResponsiveContainer>
          }
        />
        <StatCard
          title="Due This Week"
          value={String(dueThisWeek)}
          color="bg-[#FF9800]"
          hint="Submission deadlines"
          trend={dueThisWeek > 0 ? `-${Math.min(dueThisWeek, 9)}%` : (dueThisWeek === 0 && bids.length > 0 ? "→0%" : null)}
          chart={
            <ResponsiveContainer width={80} height={56}>
              <BarChart data={dueThisWeekTrend} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                <defs>
                  <linearGradient id="dueThisWeekGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FFC107" />
                    <stop offset="100%" stopColor="#FF9800" />
                  </linearGradient>
                </defs>
                <Bar dataKey="value" fill="url(#dueThisWeekGradient)" radius={[2, 2, 0, 0]} minPointSize={3} />
              </BarChart>
            </ResponsiveContainer>
          }
        />
        <StatCard
          title="Win Rate"
          value={winRate != null ? `${winRate}%` : "—"}
          color="bg-[#8b5cf6]"
          hint={winLoss ? `Won ${winLoss.won ?? 0} / Lost ${winLoss.lost ?? 0}` : ""}
          trend={winRate != null && winRate > 0 ? "+2%" : null}
          chart={
            <ResponsiveContainer width={80} height={56}>
              <PieChart margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                <Pie
                  data={winRateSlice}
                  innerRadius={14}
                  outerRadius={22}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {winRateSlice.map((slice, i) => (
                    <Cell
                      key={slice.name}
                      fill={i === 0 ? "#8b5cf6" : "#E0E0E0"}
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          }
        />
      </div>

      {/* Recent bids + alerts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <div className="bg-white rounded-lg shadow-sm border border-[#E0E0E0] overflow-hidden">
            <div className="flex justify-between items-center px-5 py-4 border-b border-[#E0E0E0]">
              <h2 className="text-[20px] font-semibold text-[#212121]">Recent Bids</h2>
              <button
                type="button"
                onClick={() => navigate("/bids")}
                className="text-sm text-[#2196F3] hover:text-[#1976D2] font-medium"
              >
                View all →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F5F5F5]">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-[#616161]">Bid No</th>
                    <th className="px-4 py-3 font-semibold text-[#616161]">Title</th>
                    <th className="px-4 py-3 font-semibold text-[#616161]">Department</th>
                    <th className="px-4 py-3 font-semibold text-[#616161]">Deadline</th>
                    <th className="px-4 py-3 font-semibold text-[#616161]">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pageBids.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-[#9E9E9E]">
                        No bids yet. Go to All Bids → Fetch from GeM
                      </td>
                    </tr>
                  ) : (
                    pageBids.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-[#E0E0E0] hover:bg-[#FAFAFA] cursor-pointer"
                        onClick={() => navigate("/bids")}
                      >
                        <td className="px-4 py-3 text-[#212121] font-medium">{row.bidNo}</td>
                        <td className="px-4 py-3 text-[#212121]">{row.title}</td>
                        <td className="px-4 py-3 text-[#616161]">{row.department}</td>
                        <td className="px-4 py-3 text-[#616161]">{row.deadline}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={row.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="flex justify-end gap-2 px-4 py-3 border-t border-[#E0E0E0]">
                <button type="button" onClick={() => setPage(Math.max(1, page - 1))} className="p-1.5 text-[#616161] hover:bg-[#E0E0E0] rounded">
                  &lt;
                </button>
                <span className="flex items-center justify-center w-8 h-8 rounded-full border-2 border-[#2196F3] text-[#2196F3] text-sm font-medium">
                  {page}
                </span>
                <button type="button" onClick={() => setPage(Math.min(totalPages, page + 1))} className="p-1.5 text-[#616161] hover:bg-[#E0E0E0] rounded">
                  &gt;
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Alerts (light gray bg per spec) */}
        <div className="space-y-4 xl:sticky xl:top-24 self-start bg-[#F5F5F5] rounded-lg p-4 -m-4 xl:m-0 xl:p-0 xl:bg-transparent">
          <h2 className="text-[20px] font-semibold text-[#212121] mb-4">Alerts</h2>
          <div className="space-y-3">
            {alerts.map((a) => (
              <AlertPanel
                key={a.id}
                title={a.title}
                description={a.description}
                variant={a.variant}
                actionLabel={a.id === "need-analysis" ? "View Bid" : a.id === "new-bids" ? "Details" : a.id === "welcome" ? "Get Started" : "View all"}
                onAction={() => navigate("/bids")}
              />
            ))}
          </div>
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

      {/* Main content area: workspace, activity, charts, quick stats */}
      <div className="space-y-6">
        {/* Bid workspace + Activity & Deadlines - 2 columns */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Bid workspace */}
            <Card className="p-5">
              <h2 className="text-base font-semibold text-gray-900 mb-4">Bid Workspace</h2>
              <p className="text-xs text-gray-500 mb-4">
                Stages for each bid: discover, analyze, add quotes, finalize pricing, prepare documents, submit.
              </p>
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
          {/* Activity & Deadlines */}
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
                          {formatDate(item.end_date)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(item.bid_id ? `/bids/${item.bid_id}` : "/bids")}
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

        {/* Charts - vertical fixed section, full width, before Quick Stats */}
        <div className="w-full">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2 mb-2">
            <BarChart2 className="h-5 w-5 text-primary-500" />
            Charts
          </h2>
          <p className="text-sm text-gray-500 mb-4">Click a card to expand and view the chart.</p>
          <div className="flex flex-col gap-4">
              {/* Compliance breakdown */}
              <Card
                className={`transition-all cursor-pointer hover:shadow-md ${
                  expandedChart === "compliance" ? "ring-2 ring-primary-500 overflow-visible" : "overflow-hidden"
                }`}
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
                  {expandedChart === "compliance" ? (
                    <ChevronUp className="h-5 w-5 text-gray-400" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                {expandedChart === "compliance" && (
                  <div className="px-4 pb-4 pt-0 border-t border-gray-100 w-full">
                    {compliancePieData.length === 0 ? (
                      <p className="text-sm text-gray-500 py-6 text-center">
                        No compliance data yet. Run analysis on bids.
                      </p>
                    ) : (
                      <div className="w-full h-[260px]">
                        <ResponsiveContainer width="100%" height="100%">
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
                      </div>
                    )}
                  </div>
                )}
              </Card>

              {/* Bids by category */}
              <Card
                className={`transition-all cursor-pointer hover:shadow-md ${
                  expandedChart === "category" ? "ring-2 ring-primary-500 overflow-visible" : "overflow-hidden"
                }`}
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
                  {expandedChart === "category" ? (
                    <ChevronUp className="h-5 w-5 text-gray-400" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                {expandedChart === "category" && (
                  <div className="px-4 pb-4 pt-0 border-t border-gray-100 w-full">
                    {categoryBarData.length === 0 ? (
                      <p className="text-sm text-gray-500 py-6 text-center">
                        No category data. Fetch bids with keywords.
                      </p>
                    ) : (
                      <div className="w-full h-[260px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                          data={categoryBarData}
                          layout="vertical"
                          margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                        >
                          <XAxis type="number" />
                          <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="count" fill="#2196F3" radius={[0, 4, 4, 0]} name="Bids" />
                        </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                )}
              </Card>

              {/* Response outcomes (Win/Loss) */}
              <Card
                className={`transition-all cursor-pointer hover:shadow-md ${
                  expandedChart === "winloss" ? "ring-2 ring-primary-500 overflow-visible" : "overflow-hidden"
                }`}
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
                  {expandedChart === "winloss" ? (
                    <ChevronUp className="h-5 w-5 text-gray-400" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                {expandedChart === "winloss" && (
                  <div className="px-4 pb-4 pt-0 border-t border-gray-100 w-full">
                    {winLossBarData.length === 0 ? (
                      <p className="text-sm text-gray-500 py-6 text-center">
                        No response data yet. Create responses to see outcomes.
                      </p>
                    ) : (
                      <div className="w-full h-[260px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={winLossBarData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend />
                          <Bar dataKey="count" fill="#14b8a6" radius={[4, 4, 0, 0]} name="Count" />
                        </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                )}
              </Card>
          </div>
        </div>

        {/* Quick Stats - full width below */}
        <Card className="overflow-hidden">
            <h2 className="text-[20px] font-semibold text-[#212121] mb-4 pb-2 border-b border-[#E0E0E0]">Quick Stats</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-h-[100px]">
              <div className="flex items-center gap-3 rounded-lg bg-[#F5F5F5] border border-[#E0E0E0] p-4">
                <FileText className="h-8 w-8 text-[#2196F3]" />
                <div>
                  <p className="font-medium text-[#212121]">{totalBids} total bids</p>
                  <p className="text-sm text-[#9E9E9E]">Stored in MongoDB</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-lg bg-[#F5F5F5] border border-[#E0E0E0] p-4">
                <FileText className="h-8 w-8 text-[#4CAF50]" />
                <div>
                  <p className="font-medium text-[#212121]">{analyzedCount} analyzed</p>
                  <p className="text-sm text-[#9E9E9E]">AI requirements extracted</p>
                </div>
              </div>
            </div>
          </Card>

        {topBids.length > 0 && (
          <Card>
            <h2 className="text-[20px] font-semibold text-[#212121] mb-4 pb-2 border-b border-[#E0E0E0]">
              Top recommended bids (Go/No-Go)
            </h2>
            <ul className="space-y-3 text-sm">
              {topBids.map((item, idx) => {
                const b = item.bid || {};
                const d = item.decision || {};
                return (
                  <li
                    key={b._id || idx}
                    className="flex items-start justify-between gap-3 border-b border-[#E0E0E0] pb-2 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#212121] truncate">
                        {b.bid_id || b.id || "-"}
                      </p>
                      <p className="text-xs text-[#616161] mt-0.5 line-clamp-2">
                        {b.title || "-"}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                          d.label === "GO"
                            ? "bg-[#4CAF50]/20 text-[#4CAF50]"
                            : d.label === "NO_GO"
                            ? "bg-[#F44336]/20 text-[#F44336]"
                            : "bg-[#FF9800]/20 text-[#FF9800]"
                        }`}
                      >
                        {d.label === "NO_GO" ? "NO-GO" : d.label || "BORDERLINE"}
                      </span>
                      {typeof d.score === "number" && (
                        <span className="text-[10px] text-[#9E9E9E]">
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
  );
}
