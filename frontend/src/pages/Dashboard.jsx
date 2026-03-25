import { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileText,
  BarChart2,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  RefreshCw,
  History,
  RotateCcw,
  X,
} from "lucide-react";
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
  LineChart,
  Line,
} from "recharts";
import StatCard from "../components/ui/StatCard";
import Card from "../components/ui/Card";
import AlertPanel from "../components/ui/AlertPanel";
import StatusBadge from "../components/ui/StatusBadge";
import HelpTip from "../components/ui/HelpTip";
import { PageSkeleton } from "../components/ui/PageSkeleton";
import { usePreferences } from "../store/PreferencesContext";
import {
  getDashboard,
  getWinLossSummary,
  getDashboardChartResets,
  postDashboardChartReset,
  deleteDashboardChartResets,
} from "../services/analyticsService";
import { getBids, getTopRecommendedBids } from "../services/bidService";
import { STORAGE_KEYS } from "../config/constants";
import { getItem, setItem } from "../utils/safeStorage";

const PAGE_SIZE = 5;
const CHART_HISTORY_MAX = 50;

/** @typedef {{ at: string, stats: Record<string, unknown> }} ChartResetEntry */

function apiErrMessage(err, fallback) {
  if (!err) return "";
  const d = err?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d) && d[0]?.msg) return d[0].msg;
  if (!err?.response && (err?.message?.includes("Network") || err?.code === "ECONNREFUSED")) {
    return "Backend not reachable. Ensure the backend is running and VITE_API_BASE_URL is set correctly.";
  }
  return fallback;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { formatDate } = usePreferences();
  const [page, setPage] = useState(1);
  const [expandedChart, setExpandedChart] = useState(null);
  const [chartHistoryOpen, setChartHistoryOpen] = useState(false);
  /** @type {[ChartResetEntry[], React.Dispatch<React.SetStateAction<ChartResetEntry[]>>]} */
  const [chartHistory, setChartHistory] = useState([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await getDashboardChartResets(CHART_HISTORY_MAX);
        if (cancelled) return;
        if (Array.isArray(list)) {
          setChartHistory(list);
          try {
            setItem(STORAGE_KEYS.DASHBOARD_CHART_RESET_HISTORY, JSON.stringify(list));
          } catch {
            /* ignore */
          }
          return;
        }
      } catch {
        /* fall back to device storage */
      }
      if (cancelled) return;
      try {
        const raw = getItem(STORAGE_KEYS.DASHBOARD_CHART_RESET_HISTORY);
        const parsed = raw ? JSON.parse(raw) : [];
        setChartHistory(Array.isArray(parsed) ? parsed : []);
      } catch {
        setChartHistory([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!chartHistoryOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setChartHistoryOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [chartHistoryOpen]);

  const dashQ = useQuery({
    queryKey: ["analytics", "dashboard"],
    queryFn: getDashboard,
    staleTime: 60_000,
    placeholderData: (previousData) => previousData,
  });
  const bidsQ = useQuery({
    queryKey: ["bids", "list", { keyword: null, limit: 50 }],
    queryFn: () => getBids({ limit: 50 }),
    staleTime: 30_000,
    placeholderData: (previousData) => previousData,
  });
  const topQ = useQuery({
    queryKey: ["bids", "topRecommended", 3, 7],
    queryFn: () => getTopRecommendedBids({ limit: 3, days: 7 }),
    staleTime: 60_000,
    placeholderData: (previousData) => previousData,
  });
  const winQ = useQuery({
    queryKey: ["analytics", "winLoss"],
    queryFn: getWinLossSummary,
    staleTime: 60_000,
    placeholderData: (previousData) => previousData,
  });

  const dashboardData = dashQ.data ?? null;
  const bids = Array.isArray(bidsQ.data) ? bidsQ.data : [];
  const topBids = Array.isArray(topQ.data) ? topQ.data : [];
  const winLoss = winQ.data ?? null;

  /* Only block the whole page until core dashboard + bid list have loaded once; top/win load in background. */
  const showFullPageSkeleton =
    (dashQ.isPending && dashboardData == null) &&
    (bidsQ.isPending && bidsQ.data === undefined);
  const refreshing =
    (dashQ.isFetching && !dashQ.isPending) ||
    (bidsQ.isFetching && !bidsQ.isPending) ||
    (topQ.isFetching && !topQ.isPending) ||
    (winQ.isFetching && !winQ.isPending);

  const error = useMemo(() => {
    const e = dashQ.error || bidsQ.error;
    return apiErrMessage(e, "Failed to load dashboard");
  }, [dashQ.error, bidsQ.error]);

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["analytics", "dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["bids", "list"] });
    queryClient.invalidateQueries({ queryKey: ["bids", "topRecommended"] });
    queryClient.invalidateQueries({ queryKey: ["analytics", "winLoss"] });
  };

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

  const handleResetCharts = useCallback(async () => {
    const statsPayload = {
      totalBids,
      analyzedCount,
      last7Days,
      dueThisWeek,
      winRate,
      compliance: { ...byStatus },
      categories: categoryBarData.slice(0, 10),
      responses: winLoss
        ? {
            draft: winLoss.draft ?? 0,
            submitted: winLoss.submitted ?? 0,
            won: winLoss.won ?? 0,
            lost: winLoss.lost ?? 0,
            other: winLoss.other ?? 0,
          }
        : null,
      expandedBeforeReset: expandedChart,
    };
    setExpandedChart(null);
    setPage(1);
    queryClient.invalidateQueries({ queryKey: ["analytics", "dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["bids", "list"] });
    queryClient.invalidateQueries({ queryKey: ["bids", "topRecommended"] });
    queryClient.invalidateQueries({ queryKey: ["analytics", "winLoss"] });
    try {
      await postDashboardChartReset(statsPayload);
      const list = await getDashboardChartResets(CHART_HISTORY_MAX);
      if (Array.isArray(list)) {
        setChartHistory(list);
        try {
          setItem(STORAGE_KEYS.DASHBOARD_CHART_RESET_HISTORY, JSON.stringify(list));
        } catch {
          /* ignore */
        }
      }
    } catch {
      const entry = { at: new Date().toISOString(), stats: statsPayload };
      setChartHistory((prev) => {
        const next = [entry, ...prev].slice(0, CHART_HISTORY_MAX);
        try {
          setItem(STORAGE_KEYS.DASHBOARD_CHART_RESET_HISTORY, JSON.stringify(next));
        } catch {
          /* ignore quota */
        }
        return next;
      });
    }
  }, [
    totalBids,
    analyzedCount,
    last7Days,
    dueThisWeek,
    winRate,
    byStatus,
    categoryBarData,
    winLoss,
    expandedChart,
    queryClient,
  ]);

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
    const normalize = (rows) =>
      rows.map((d, i) => ({
        name: String(d?.name ?? d?.label ?? i),
        value: Math.max(0, Number(d?.value ?? d?.count ?? d?.y ?? 0) || 0),
      }));
    if (Array.isArray(arr) && arr.length > 0) return normalize(arr);
    const v = fallbackVal ?? 0;
    return [0, 1, 2, 3, 4].map((i) => ({ name: String(i), value: v }));
  };
  const activeBidsTrend = _ensureChartData(trends.bids_over_time, totalBids);
  const dueThisWeekTrend = _ensureChartData(trends.due_over_time, dueThisWeek);

  /**
   * Mini bar chart: use per-period deltas so bars aren't invisible when cumulative is flat.
   * Recharts BarChart also needs a numeric Y scale (hidden axis) to compute bar heights.
   */
  const activeBidsBarChartData = useMemo(() => {
    const raw = (activeBidsTrend || []).map((d, i) => ({
      name: String(d?.name ?? i),
      value: Math.max(0, Number(d?.value) || 0),
    }));
    if (raw.length === 0) return [{ name: "0", value: Math.max(0, totalBids) || 1 }];
    const deltas = raw.map((r, i) =>
      i === 0 ? r.value : Math.max(0, r.value - raw[i - 1].value)
    );
    const maxD = Math.max(...deltas, 0);
    const last = raw[raw.length - 1]?.value ?? 0;
    if (maxD === 0 && last > 0) {
      const per = Math.max(1, Math.round(last / raw.length));
      return raw.map((r) => ({ name: r.name, value: per }));
    }
    if (maxD === 0 && last === 0 && totalBids > 0) {
      const per = Math.max(1, Math.round(totalBids / raw.length));
      return raw.map((r) => ({ name: r.name, value: per }));
    }
    return raw.map((r, i) => ({ name: r.name, value: deltas[i] }));
  }, [activeBidsTrend, totalBids]);

  const activeBidsBarMax = useMemo(
    () => Math.max(1, ...activeBidsBarChartData.map((d) => d.value)) * 1.08,
    [activeBidsBarChartData]
  );

  /** Response mix for mini pie (Draft / Submitted / Won / Lost) */
  const responsesPieData = useMemo(() => {
    const d = winLoss?.draft ?? 0;
    const s = winLoss?.submitted ?? 0;
    const w = winLoss?.won ?? 0;
    const l = winLoss?.lost ?? 0;
    const rows = [
      { name: "Draft", value: d, fill: "#16a34a" },
      { name: "Sent", value: s, fill: "#2563eb" },
      { name: "Won", value: w, fill: "#9333ea" },
      { name: "Lost", value: l, fill: "#f97316" },
    ];
    const sum = d + s + w + l;
    if (sum === 0) return [{ name: "—", value: 1, fill: "#e2e8f0" }];
    return rows.filter((r) => r.value > 0);
  }, [winLoss]);

  const activeBidBarShades = ["#0d47a1", "#1565c0", "#1976d2", "#1e88e5", "#2196f3"];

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
      actionPath: "/bids?status=New",
    });
  }
  if (last7Days > 0) {
    alerts.push({
      id: "new-bids",
      title: `${last7Days} new bids fetched (last 7 days)`,
      description: "View in All Bids for latest opportunities",
      variant: "info",
      actionPath: "/bids",
    });
  }
  if (alerts.length === 0) {
    alerts.push({
      id: "welcome",
      title: "Welcome",
      description: "Fetch bids from GeM to get started",
      variant: "info",
      actionPath: "/bids",
    });
  }

  if (showFullPageSkeleton) {
    return (
      <div className="max-w-6xl mx-auto">
        <h1 className="text-2xl font-semibold text-gray-900 mb-4">Dashboard</h1>
        <PageSkeleton rows={5} />
      </div>
    );
  }

  if (error && !dashboardData && bids.length === 0 && (dashQ.isError || bidsQ.isError)) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 mb-6">Dashboard</h1>
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-700 mb-2">{error}</p>
          <p className="text-sm text-gray-600 mb-4">
            Ensure the backend is running and <code className="bg-gray-100 px-1 rounded">VITE_API_BASE_URL</code> is set correctly.
          </p>
          <button
            type="button"
            onClick={() => refreshAll()}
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
          onClick={() => refreshAll()}
          disabled={refreshing || showFullPageSkeleton}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 hover:border-gray-300 transition-colors disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
          title="Refresh dashboard with latest data"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>
      <HelpTip message="Use the Quick Stats to track bids and responses. Click on any bid to view details or run AI analysis." id="dashboard-tip" />

      {totalBids === 0 && !error && (
        <div className="rounded-xl border border-dashed border-primary-200 bg-primary-50/50 p-6 text-center">
          <p className="text-gray-800 font-medium">No bids in your workspace yet</p>
          <p className="text-sm text-gray-600 mt-1 max-w-md mx-auto">
            Go to <strong>All Bids</strong>, enter a keyword, and use <strong>Fetch from GeM</strong> to load tenders. You can run AI analysis on each bid from there.
          </p>
          <button
            type="button"
            onClick={() => navigate("/bids")}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700"
          >
            <FileText className="h-4 w-4" />
            Open All Bids
          </button>
        </div>
      )}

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
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeBidsBarChartData} margin={{ top: 6, right: 4, left: 4, bottom: 2 }}>
                <XAxis dataKey="name" tick={false} axisLine={false} tickLine={false} height={2} />
                <YAxis
                  type="number"
                  width={0}
                  tick={false}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, activeBidsBarMax]}
                />
                <Bar dataKey="value" radius={[4, 4, 2, 2]} maxBarSize={14} minPointSize={3} isAnimationActive>
                  {activeBidsBarChartData.map((_, i) => (
                    <Cell key={String(i)} fill={activeBidBarShades[i % activeBidBarShades.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          }
        />
        <StatCard
          title="Responses In Progress"
          value={String(winLoss?.draft ?? 0)}
          color="bg-[#4CAF50]"
          hint="Share: draft · sent · won · lost"
          trend="→0%"
          chart={
            <ResponsiveContainer width="100%" height="100%">
              <PieChart margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                <Pie
                  data={responsesPieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={16}
                  outerRadius={36}
                  paddingAngle={2}
                  dataKey="value"
                  stroke="#fff"
                  strokeWidth={1}
                  isAnimationActive
                >
                  {responsesPieData.map((row) => (
                    <Cell key={row.name} fill={row.fill} />
                  ))}
                </Pie>
              </PieChart>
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
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dueThisWeekTrend} margin={{ top: 10, right: 6, left: -18, bottom: 2 }}>
                <Line
                  type="stepAfter"
                  dataKey="value"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#ea580c", stroke: "#fff", strokeWidth: 1 }}
                  activeDot={{ r: 4 }}
                  isAnimationActive
                />
              </LineChart>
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
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={[{ id: "wr", pct: winRate != null ? Math.min(100, Math.max(0, winRate)) : 0 }]}
                margin={{ top: 8, right: 10, left: 10, bottom: 8 }}
              >
                <defs>
                  <linearGradient id="dashWinThermoFill" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#a78bfa" />
                    <stop offset="100%" stopColor="#6d28d9" />
                  </linearGradient>
                </defs>
                <XAxis type="number" domain={[0, 100]} hide />
                <YAxis type="category" dataKey="id" hide width={0} />
                <Bar
                  dataKey="pct"
                  radius={[0, 8, 8, 0]}
                  barSize={26}
                  fill="url(#dashWinThermoFill)"
                  background={{ fill: "#ede9fe" }}
                  isAnimationActive
                />
              </BarChart>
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
                actionLabel={a.id === "need-analysis" ? "Review unanalyzed" : a.id === "new-bids" ? "Open bid desk" : a.id === "welcome" ? "Get started" : "View all"}
                onAction={() => navigate(a.actionPath || "/bids")}
              />
            ))}
          </div>
          {topQ.isPending && topBids.length === 0 && (
            <Card className="p-4">
              <h2 className="font-semibold text-lg text-gray-900 mb-2">Top recommended bids</h2>
              <p className="text-sm text-gray-500 animate-pulse">Loading Go/No-Go picks…</p>
            </Card>
          )}
          {topBids.length > 0 && (
            <Card>
              <h2 className="font-semibold text-lg text-gray-900 mb-4 pb-2 border-b border-gray-100">
                Top recommended bids (Go/No-Go)
              </h2>
              <ul className="space-y-3 text-sm">
                {topBids.map((item, idx) => {
                  const b = item.bid || {};
                  const d = item.decision || {};
                  const mongoId = b._id;
                  const goBid = () => mongoId && navigate(`/bids/${mongoId}`);
                  return (
                    <li
                      key={b._id || idx}
                      role={mongoId ? "button" : undefined}
                      tabIndex={mongoId ? 0 : undefined}
                      onClick={() => goBid()}
                      onKeyDown={(e) => {
                        if (!mongoId) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          goBid();
                        }
                      }}
                      className={`flex items-start justify-between gap-3 border-b border-gray-100 pb-2 last:border-0 last:pb-0 ${
                        mongoId ? "cursor-pointer rounded-lg -mx-2 px-2 hover:bg-gray-50 transition-colors" : ""
                      }`}
                      title={mongoId ? "Open bid details" : undefined}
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
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <BarChart2 className="h-5 w-5 text-primary-500" />
                Charts
              </h2>
              <p className="text-sm text-gray-500 mt-1">Click a card to expand and view the chart.</p>
              {chartHistory[0]?.at && (
                <p className="text-xs text-gray-500 mt-2">
                  Last chart reset:{" "}
                  <span className="font-medium text-gray-700">
                    {formatDate(chartHistory[0].at, { dateTime: true })}
                  </span>
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleResetCharts()}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-gray-200 bg-white text-gray-800 hover:bg-gray-50"
                title="Save a snapshot to your account, collapse expanded charts, reset recent bids page, and refresh data"
              >
                <RotateCcw className="h-4 w-4" />
                Reset charts
              </button>
              <button
                type="button"
                onClick={() => setChartHistoryOpen(true)}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-primary-200 bg-primary-50 text-primary-800 hover:bg-primary-100"
              >
                <History className="h-4 w-4" />
                Report history
              </button>
            </div>
          </div>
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

        {topQ.isPending && topBids.length === 0 && (
          <Card>
            <h2 className="text-[20px] font-semibold text-[#212121] mb-2 pb-2 border-b border-[#E0E0E0]">
              Top recommended bids (Go/No-Go)
            </h2>
            <p className="text-sm text-gray-500 animate-pulse py-4">Loading recommendations…</p>
          </Card>
        )}
        {topBids.length > 0 && (
          <Card>
            <h2 className="text-[20px] font-semibold text-[#212121] mb-4 pb-2 border-b border-[#E0E0E0]">
              Top recommended bids (Go/No-Go)
            </h2>
            <ul className="space-y-3 text-sm">
              {topBids.map((item, idx) => {
                const b = item.bid || {};
                const d = item.decision || {};
                const mongoId = b._id;
                const goBid = () => mongoId && navigate(`/bids/${mongoId}`);
                return (
                  <li
                    key={b._id || idx}
                    role={mongoId ? "button" : undefined}
                    tabIndex={mongoId ? 0 : undefined}
                    onClick={() => goBid()}
                    onKeyDown={(e) => {
                      if (!mongoId) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        goBid();
                      }
                    }}
                    className={`flex items-start justify-between gap-3 border-b border-[#E0E0E0] pb-2 last:border-0 last:pb-0 ${
                      mongoId ? "cursor-pointer rounded-lg -mx-2 px-2 hover:bg-[#F5F5F5] transition-colors" : ""
                    }`}
                    title={mongoId ? "Open bid details" : undefined}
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

      {chartHistoryOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/40"
          role="presentation"
          onClick={() => setChartHistoryOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="chart-history-title"
            className="bg-white rounded-xl shadow-xl border border-gray-200 w-full max-w-lg max-h-[min(85vh,640px)] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100 shrink-0">
              <div>
                <h2 id="chart-history-title" className="text-lg font-semibold text-gray-900">
                  Chart reset reports
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Snapshots are saved to your account when online; if the server is unreachable, they are kept on this device only.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChartHistoryOpen(false)}
                className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 px-5 py-4 space-y-4">
              {chartHistory.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-8">
                  No resets yet. Use <strong>Reset charts</strong> to save a report to your account and refresh dashboard data.
                </p>
              ) : (
                <>
                  <div className="rounded-lg border border-primary-100 bg-primary-50/60 p-4">
                    <p className="text-xs font-semibold text-primary-800 uppercase tracking-wide">Most recent reset</p>
                    <p className="text-sm font-medium text-gray-900 mt-1">
                      {formatDate(chartHistory[0].at, { dateTime: true })}
                    </p>
                    {chartHistory[0].stats && (
                      <ReportSnapshotDetails stats={chartHistory[0].stats} />
                    )}
                  </div>
                  {chartHistory.length > 1 && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Earlier reports</p>
                      <ul className="space-y-3">
                        {chartHistory.slice(1).map((entry, idx) => (
                          <li
                            key={`${entry.at}-${idx}`}
                            className="rounded-lg border border-gray-100 bg-gray-50/80 p-3 text-sm"
                          >
                            <p className="font-medium text-gray-900">
                              {formatDate(entry.at, { dateTime: true })}
                            </p>
                            {entry.stats && <ReportSnapshotDetails stats={entry.stats} compact />}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        if (!window.confirm("Clear all chart reset history from your account and this device?")) return;
                        try {
                          await deleteDashboardChartResets();
                        } catch {
                          /* still clear local */
                        }
                        setChartHistory([]);
                        try {
                          setItem(STORAGE_KEYS.DASHBOARD_CHART_RESET_HISTORY, "[]");
                        } catch {
                          /* ignore */
                        }
                      })();
                    }}
                    className="w-full text-sm text-red-600 hover:text-red-700 py-2"
                  >
                    Clear all history
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ReportSnapshotDetails({ stats, compact }) {
  const s = stats || {};
  const compliance = s.compliance && typeof s.compliance === "object" ? s.compliance : {};
  const complianceEntries = Object.entries(compliance).filter(([, v]) => Number(v) > 0);
  const categories = Array.isArray(s.categories) ? s.categories : [];
  const responses = s.responses && typeof s.responses === "object" ? s.responses : null;
  const expanded = s.expandedBeforeReset;

  const expandedLabel =
    expanded === "compliance"
      ? "Compliance breakdown"
      : expanded === "category"
        ? "Bids by category"
        : expanded === "winloss"
          ? "Response outcomes"
          : null;

  if (compact) {
    return (
      <p className="text-xs text-gray-600 mt-2">
        Bids {s.totalBids ?? "—"} · Analyzed {s.analyzedCount ?? "—"}
        {s.winRate != null ? ` · Win rate ${s.winRate}%` : ""}
      </p>
    );
  }

  return (
    <dl className="mt-3 space-y-2 text-sm text-gray-700">
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <span>
          <dt className="inline text-gray-500">Total bids:</dt>{" "}
          <dd className="inline font-medium">{s.totalBids ?? "—"}</dd>
        </span>
        <span>
          <dt className="inline text-gray-500">Analyzed:</dt>{" "}
          <dd className="inline font-medium">{s.analyzedCount ?? "—"}</dd>
        </span>
        <span>
          <dt className="inline text-gray-500">New (7d):</dt>{" "}
          <dd className="inline font-medium">{s.last7Days ?? "—"}</dd>
        </span>
        <span>
          <dt className="inline text-gray-500">Due this week:</dt>{" "}
          <dd className="inline font-medium">{s.dueThisWeek ?? "—"}</dd>
        </span>
        {s.winRate != null && (
          <span>
            <dt className="inline text-gray-500">Win rate:</dt>{" "}
            <dd className="inline font-medium">{s.winRate}%</dd>
          </span>
        )}
      </div>
      {expandedLabel && (
        <p className="text-xs text-gray-500">
          Expanded chart before reset: <span className="font-medium text-gray-700">{expandedLabel}</span>
        </p>
      )}
      {complianceEntries.length > 0 && (
        <div>
          <dt className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Compliance mix</dt>
          <dd className="mt-1 flex flex-wrap gap-2">
            {complianceEntries.slice(0, 8).map(([name, count]) => (
              <span key={name} className="text-xs bg-white border border-gray-200 rounded px-2 py-0.5">
                {name || "—"}: {count}
              </span>
            ))}
          </dd>
        </div>
      )}
      {categories.length > 0 && (
        <div>
          <dt className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Top categories</dt>
          <dd className="mt-1 text-xs text-gray-600">
            {categories
              .slice(0, 5)
              .map((c) => `${c.name} (${c.count})`)
              .join(" · ")}
          </dd>
        </div>
      )}
      {responses && (
        <div>
          <dt className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Responses</dt>
          <dd className="mt-1 text-xs text-gray-600">
            Draft {responses.draft ?? 0}, Submitted {responses.submitted ?? 0}, Won {responses.won ?? 0}, Lost{" "}
            {responses.lost ?? 0}
            {responses.other ? `, Other ${responses.other}` : ""}
          </dd>
        </div>
      )}
    </dl>
  );
}
