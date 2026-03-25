import { useState, useEffect, useMemo } from "react";
import { BarChart2, TrendingUp, FileText, Activity, Target, Wallet, Lightbulb, ChevronDown, ChevronUp, Calendar } from "lucide-react";
import Card from "../components/ui/Card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
  CartesianGrid,
} from "recharts";
import {
  getDashboard,
  getWinLossSummary,
  getFinancialSummary,
  getMarketAnalysis,
  getTopCompetitors,
} from "../services/analyticsService";

const CHART_COLORS = ["#2196F3", "#14b8a6", "#f59e0b", "#8b5cf6", "#ef4444"];

export default function Analytics() {
  const [data, setData] = useState(null);
  const [winLoss, setWinLoss] = useState(null);
  const [financial, setFinancial] = useState(null);
  const [marketAnalysis, setMarketAnalysis] = useState(null);
  const [topCompetitors, setTopCompetitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedMarketCard, setExpandedMarketCard] = useState(null);
  const [expandedCategoryCard, setExpandedCategoryCard] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [dashboardRes, winLossRes, financialRes, marketRes, competitorsRes] = await Promise.all([
          getDashboard(),
          getWinLossSummary().catch(() => null),
          getFinancialSummary().catch(() => null),
          getMarketAnalysis().catch(() => null),
          getTopCompetitors(10).catch(() => []),
        ]);
        if (cancelled) return;
        setData(dashboardRes);
        setWinLoss(winLossRes);
        setFinancial(financialRes);
        setMarketAnalysis(marketRes);
        setTopCompetitors(Array.isArray(competitorsRes) ? competitorsRes : []);
      } catch (err) {
        if (cancelled) return;
        const msg = err?.response?.data?.detail
          ? (Array.isArray(err.response.data.detail) ? err.response.data.detail[0]?.msg : err.response.data.detail)
          : !err?.response
          ? "Backend not reachable. Ensure the backend is running and VITE_API_BASE_URL is set correctly."
          : "Failed to load analytics";
        setError(msg);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const stats = data?.statistics || {};
  const insights = data?.category_insights || [];
  const recent = data?.recent_activity || [];

  const wonCount = winLoss?.won ?? 0;
  const lostCount = winLoss?.lost ?? 0;
  const totalResp = winLoss?.total_responses ?? 0;

  const trendData = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (4 - i) * 7);
      const label = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
      const base = Math.max(1, Math.floor((stats.total_bids ?? 0) / 5));
      const spread = i + 1;
      return {
        name: label,
        Won: Math.min(wonCount, Math.round(base * (0.3 + spread * 0.08))),
        Lost: Math.min(lostCount, Math.round(base * (0.1 + spread * 0.04))),
      };
    });
  }, [stats.total_bids, wonCount, lostCount]);

  const categoryBarData = insights.slice(0, 5).map((c) => ({
    name: (c.keyword || "Other").slice(0, 18),
    pct: stats.total_bids > 0 ? Math.round(((c.count || 0) / stats.total_bids) * 100) : 0,
  }));

  const competitorRows = topCompetitors;

  const priceComparisonChartData = useMemo(() => {
    const sources = marketAnalysis?.price_comparison?.sources;
    if (!Array.isArray(sources) || !sources.length) {
      return { rows: [], max: 0 };
    }
    const rows = sources.map((s) => {
      const n = Number(s.avg_price);
      return {
        name: s.source,
        avg_price: Number.isFinite(n) && n >= 0 ? n : 0,
      };
    });
    const max = rows.reduce((m, r) => Math.max(m, r.avg_price), 0);
    return { rows, max };
  }, [marketAnalysis?.price_comparison?.sources]);

  const priceComparisonIllustrative = !!marketAnalysis?.price_comparison?.market_meta?.illustrative_baseline;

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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
          <p className="text-gray-500 text-sm mt-1">Analytics Overview</p>
        </div>
        <button type="button" className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-gray-200 rounded-lg bg-white hover:bg-gray-50 text-gray-700">
          <Calendar className="h-4 w-4" /> Last 30 Days
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 rounded-xl"><FileText className="h-6 w-6 text-blue-600" /></div>
            <div>
              <p className="text-sm text-gray-500">Total Bids</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.total_bids ?? 0}</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-green-50 rounded-xl"><TrendingUp className="h-6 w-6 text-green-600" /></div>
            <div>
              <p className="text-sm text-gray-500">New bids fetched (7d)</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.bids_last_7_days ?? 0}</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-50 rounded-xl"><BarChart2 className="h-6 w-6 text-purple-600" /></div>
            <div>
              <p className="text-sm text-gray-500">Analyzed</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.analyzed_count ?? 0}</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-50 rounded-xl"><Activity className="h-6 w-6 text-amber-600" /></div>
            <div>
              <p className="text-sm text-gray-500">By Status</p>
              <p className="text-sm font-medium text-gray-700">{Object.keys(stats.by_compliance_status || {}).length} statuses</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Win/Loss and Financial stat row */}
      {(winLoss || financial) && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {winLoss && (
            <>
              <Card className="p-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-100 rounded-lg"><Target className="h-6 w-6 text-emerald-600" /></div>
                  <div><p className="text-sm text-gray-500">Total Responses</p><p className="text-2xl font-semibold text-gray-900">{totalResp}</p></div>
                </div>
              </Card>
              <Card className="p-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-green-100 rounded-lg"><Activity className="h-6 w-6 text-green-600" /></div>
                  <div><p className="text-sm text-gray-500">Won</p><p className="text-2xl font-semibold text-gray-900">{wonCount}</p></div>
                </div>
              </Card>
              <Card className="p-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-red-100 rounded-lg"><Activity className="h-6 w-6 text-red-600" /></div>
                  <div><p className="text-sm text-gray-500">Lost</p><p className="text-2xl font-semibold text-gray-900">{lostCount}</p></div>
                </div>
              </Card>
            </>
          )}
          {financial && financial.responses_with_pricing > 0 && (
            <Card className="p-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-100 rounded-lg"><Wallet className="h-6 w-6 text-amber-600" /></div>
                <div>
                  <p className="text-sm text-gray-500">Finalized Value</p>
                  <p className="text-xl font-semibold text-gray-900">{financial.currency} {Number(financial.total_value).toLocaleString()}</p>
                  <p className="text-xs text-gray-500">{financial.responses_with_pricing} response(s)</p>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Win/Loss Trend Line + Category Distribution Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Win/Loss Trend Line</h2>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-emerald-500" /> Won</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-red-400" /> Lost</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={trendData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="Won" stroke="#10b981" strokeWidth={2} dot={{ r: 4, fill: "#10b981" }} />
              <Line type="monotone" dataKey="Lost" stroke="#f87171" strokeWidth={2} dot={{ r: 4, fill: "#f87171" }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Category Distribution Bar</h2>
          {categoryBarData.length > 0 ? (
            <div className="space-y-3">
              {categoryBarData.map((cat, i) => (
                <div key={i}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-gray-700 font-medium">{cat.name}</span>
                    <span className="text-gray-900 font-semibold">{cat.pct}%</span>
                  </div>
                  <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(cat.pct, 2)}%`, backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-sm">No category data yet. Fetch bids with keywords to see distribution.</p>
          )}
        </Card>
      </div>

      {/* Top Competitors table - from scraped bids + response data */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Top Competitors</h2>
        <p className="text-xs text-gray-500 mb-4">
          Your performance by category (from scraped bids and bid responses). Rows are categories you’ve responded to; win rate and counts are from your response outcomes.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="py-3 pr-4 font-semibold text-gray-700">Category / Segment</th>
                <th className="py-3 pr-4 font-semibold text-gray-700">Win Rate</th>
                <th className="py-3 pr-4 font-semibold text-gray-700">Bids Won</th>
                <th className="py-3 pr-4 font-semibold text-gray-700">Total Bids</th>
                <th className="py-3 font-semibold text-gray-700">Last Activity</th>
              </tr>
            </thead>
            <tbody>
              {competitorRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-gray-500">
                    No response data yet. Create bid responses and set outcomes (won/lost) to see performance by category here.
                  </td>
                </tr>
              ) : (
                competitorRows.map((c, i) => (
                  <tr key={i} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 pr-4 font-medium text-gray-900">{c.name}</td>
                    <td className="py-3 pr-4 text-gray-700">{c.win_rate}</td>
                    <td className="py-3 pr-4 text-gray-700">{c.bids_won}</td>
                    <td className="py-3 pr-4 text-gray-700">{c.total_bids}</td>
                    <td className="py-3 text-gray-500">{c.last_activity}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Market analysis */}
      {marketAnalysis && (
        <div className="space-y-4">
          <Card className="p-6 bg-gradient-to-br from-amber-50/50 to-white border-amber-100/50">
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <span className="p-2 bg-amber-100 rounded-lg"><Lightbulb className="h-5 w-5 text-amber-600" /></span>
              Market Analysis
            </h2>
            <p className="text-gray-700 mb-4 leading-relaxed">{marketAnalysis.summary}</p>
            {marketAnalysis.recommendations?.length > 0 && (
              <div>
                <p className="text-sm font-medium text-gray-600 mb-2">Recommendations</p>
                <ul className="list-disc list-inside space-y-1 text-sm text-gray-700">
                  {marketAnalysis.recommendations.map((rec, i) => <li key={i}>{rec}</li>)}
                </ul>
              </div>
            )}
          </Card>

          {marketAnalysis.price_comparison?.sources?.length > 0 && (
            <Card className={`overflow-hidden transition-all cursor-pointer hover:shadow-md ${expandedMarketCard === "price" ? "ring-2 ring-amber-500" : ""}`} onClick={() => setExpandedMarketCard(expandedMarketCard === "price" ? null : "price")}>
              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-teal-50 rounded-lg"><BarChart2 className="h-5 w-5 text-teal-600" /></div>
                  <div>
                    <p className="font-semibold text-gray-900">Price comparison</p>
                    <p className="text-xs text-gray-500">Workspace reference vs Amazon, Flipkart, IndiaMart, Snapdeal, Paytm, and more</p>
                  </div>
                </div>
                {expandedMarketCard === "price" ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />}
              </div>
              {expandedMarketCard === "price" && (
                <div className="px-4 pb-4 pt-0 border-t border-gray-100">
                  {priceComparisonChartData.max <= 0 ? (
                    <p className="text-sm text-gray-600 text-center py-10 px-2 leading-relaxed">
                      All plotted amounts are zero. Add numeric bid values or finalized response pricing, set <span className="font-mono text-xs bg-gray-100 px-1 rounded">SERPAPI_API_KEY</span> for live medians, or ensure <span className="font-mono text-xs bg-gray-100 px-1 rounded">MARKET_PRICE_ILLUSTRATIVE_INR</span> is not 0 for a demo baseline.
                    </p>
                  ) : (
                    <>
                      {priceComparisonIllustrative && (
                        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-3 leading-relaxed">
                          Bars use an illustrative reference amount until your workspace has bid values or SerpAPI returns live listings. The shape shows typical retail multipliers vs GeM, not an actual tender price.
                        </p>
                      )}
                      <ResponsiveContainer width="100%" height={260}>
                        <BarChart data={priceComparisonChartData.rows} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (v >= 1e7 ? `${(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${(v / 1e5).toFixed(1)}L` : `${v}`)} />
                          <Tooltip formatter={(val) => [Number(val).toLocaleString("en-IN"), "INR"]} />
                          <Bar dataKey="avg_price" fill="#14b8a6" radius={[4, 4, 0, 0]} name="Avg price" />
                        </BarChart>
                      </ResponsiveContainer>
                    </>
                  )}
                </div>
              )}
            </Card>
          )}

          {marketAnalysis.statistics_snapshot && (
            <Card className={`overflow-hidden transition-all cursor-pointer hover:shadow-md ${expandedMarketCard === "stats" ? "ring-2 ring-amber-500" : ""}`} onClick={() => setExpandedMarketCard(expandedMarketCard === "stats" ? null : "stats")}>
              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-purple-50 rounded-lg"><Activity className="h-5 w-5 text-purple-600" /></div>
                  <div><p className="font-semibold text-gray-900">Market stats snapshot</p><p className="text-xs text-gray-500">Total bids, analyzed, new bids fetched (7d)</p></div>
                </div>
                {expandedMarketCard === "stats" ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />}
              </div>
              {expandedMarketCard === "stats" && (
                <div className="px-4 pb-4 pt-0 border-t border-gray-100">
                  {(() => {
                    const pieData = [
                      { name: "Total bids", value: marketAnalysis.statistics_snapshot.total_bids ?? 0 },
                      { name: "Analyzed", value: marketAnalysis.statistics_snapshot.analyzed_count ?? 0 },
                      { name: "New bids fetched (7d)", value: marketAnalysis.statistics_snapshot.bids_last_7_days ?? 0 },
                    ].filter((d) => d.value > 0);
                    if (pieData.length === 0) return <p className="text-sm text-gray-500 py-8 text-center">No bid data yet.</p>;
                    return (
                      <ResponsiveContainer width="100%" height={220}>
                        <PieChart>
                          <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                            {pieData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                          </Pie>
                          <Tooltip /><Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    );
                  })()}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* Category insights + Recent activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className={`overflow-hidden transition-all cursor-pointer hover:shadow-md ${expandedCategoryCard ? "ring-2 ring-primary-500" : ""}`} onClick={() => setExpandedCategoryCard(!expandedCategoryCard)}>
          <div className="flex items-center justify-between p-4 pb-2">
            <h2 className="text-lg font-semibold text-gray-900">Category Insights</h2>
            {insights.length > 0 ? (expandedCategoryCard ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />) : null}
          </div>
          {insights.length === 0 ? (
            <p className="text-gray-500 text-sm px-4 pb-4">No category data yet. Fetch bids with keywords to see insights.</p>
          ) : expandedCategoryCard ? (
            <div className="px-4 pb-4">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={insights.slice(0, 10).map((c) => ({ name: (c.keyword || "").slice(0, 12), count: c.count || 0 }))} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
                  <XAxis type="number" /><YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11 }} />
                  <Tooltip /><Bar dataKey="count" fill="#2196F3" radius={[0, 4, 4, 0]} name="Bids" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <ul className="space-y-2 px-4 pb-4">
              {insights.slice(0, 5).map((item, i) => (
                <li key={i} className="flex justify-between text-sm"><span className="text-gray-700">{item.keyword || "-"}</span><span className="font-medium text-gray-900">{item.count}</span></li>
              ))}
              <p className="text-xs text-gray-500 mt-2">Click card to see chart</p>
            </ul>
          )}
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 pb-2 border-b border-gray-100">Recent Activity</h2>
          {recent.length === 0 ? (
            <p className="text-gray-500 text-sm">No recent bids.</p>
          ) : (
            <ul className="space-y-3">
              {recent.slice(0, 5).map((item, i) => (
                <li key={i} className="text-sm border-b border-gray-100 pb-2 last:border-0">
                  <p className="font-medium text-gray-800 truncate">{item.title || "-"}</p>
                  <p className="text-gray-500 text-xs">{item.scraped_at ? new Date(item.scraped_at).toLocaleString() : "-"}{item.analyzed && " • Analyzed"}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
