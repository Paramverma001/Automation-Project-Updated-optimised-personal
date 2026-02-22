import { useState, useEffect } from "react";
import { Search, Filter, FileText, RefreshCw, X, Download, Sparkles, CheckCircle } from "lucide-react";
import Card from "../components/ui/Card";
import StatusBadge from "../components/ui/StatusBadge";
import API from "../services/api";
import {
  getBidById,
  analyzeBid,
  getBidAnalysis,
  getBidCompliance,
  exportBidDocx,
  exportBidExcel,
  downloadStoredPdf,
  getBidPdfUrl,
  getBidPdfUrlFromApi,
} from "../services/bidService";

function BidDetailModal({ bid, onClose }) {
  const [detail, setDetail] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [compliance, setCompliance] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [exporting, setExporting] = useState("");

  const bidId = bid?._id;

  useEffect(() => {
    if (!bidId) return;
    const load = async () => {
      try {
        const [d, a, c] = await Promise.all([
          getBidById(bidId).catch(() => null),
          getBidAnalysis(bidId).catch(() => null),
          getBidCompliance(bidId).catch(() => null),
        ]);
        setDetail(d);
        setAnalysis(a);
        setCompliance(c);
      } catch {
        setDetail(bid);
      }
    };
    load();
  }, [bidId, bid]);

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const res = await analyzeBid(bidId);
      setAnalysis(res?.analysis || res);
      setCompliance(res?.compliance || res);
    } catch (err) {
      alert(err.response?.data?.detail || "Analysis failed");
    } finally {
      setAnalyzing(false);
    }
  };

  const getBlobErrorDetail = async (err, fallback = "Operation failed") => {
    if (!err?.response?.data) return fallback;
    const d = err.response.data;
    if (d instanceof Blob) {
      try {
        const text = await d.text();
        const parsed = JSON.parse(text);
        return parsed.detail || parsed.message || text || fallback;
      } catch {
        return fallback;
      }
    }
    return d?.detail || d?.message || fallback;
  };

  const handleExportDocx = async () => {
    setExporting("docx");
    try {
      const res = await exportBidDocx(bidId);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `bid_${bidId?.slice(0, 8)}.docx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      const msg = await getBlobErrorDetail(err, "DOCX export failed");
      alert(msg);
    } finally {
      setExporting("");
    }
  };

  const handleExportExcel = async () => {
    setExporting("excel");
    try {
      const res = await exportBidExcel(bidId);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `compliance_${bidId?.slice(0, 8)}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      const msg = await getBlobErrorDetail(err, "Excel export failed");
      alert(msg);
    } finally {
      setExporting("");
    }
  };

  const handleDownloadPdf = async () => {
    const path = bid?.pdf_stored_path;
    if (!path) return;
    // S3 URL - get presigned URL then open
    if (path.startsWith("http://") || path.startsWith("https://")) {
      setExporting("pdf");
      try {
        const { url } = await getBidPdfUrlFromApi(bidId);
        window.open(url, "_blank");
      } catch (err) {
        window.open(path, "_blank"); // fallback to raw URL
      } finally {
        setExporting("");
      }
      return;
    }
    // Local storage - fetch via API
    const filename = path.split("/").pop();
    if (!filename) return;
    setExporting("pdf");
    try {
      const res = await downloadStoredPdf(filename);
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data]);
      if (blob.size === 0) {
        alert("PDF file is empty or not available. The document may not have been stored correctly.");
        return;
      }
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      const msg = await getBlobErrorDetail(err, "PDF download failed");
      alert(msg);
    } finally {
      setExporting("");
    }
  };

  const b = detail || bid;
  const pdfUrl = getBidPdfUrl(b);
  const hasStoredPdf = !!b?.pdf_stored_path;
  const storedPdfIsS3 = hasStoredPdf && (b?.pdf_stored_path?.startsWith("http://") || b?.pdf_stored_path?.startsWith("https://"));

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Bid Details</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 space-y-4">
          <div>
            <p className="text-sm text-gray-500">Bid ID</p>
            <p className="font-medium">{b?.bid_id || b?.id || "-"}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Title</p>
            <p className="font-medium">{b?.title || b?.bid_title || "-"}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Value</p>
            <p className="font-medium">{b?.value || b?.bid_value || "-"}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Deadline</p>
            <p className="font-medium">{b?.end_date || b?.deadline || "-"}</p>
          </div>

          {!analysis && !analyzing && (
            <button
              onClick={handleAnalyze}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500 text-white rounded-lg text-sm font-medium hover:bg-primary-600"
            >
              <Sparkles className="h-4 w-4" />
              Run AI Analysis
            </button>
          )}
          {analyzing && <p className="text-sm text-gray-500">Analyzing...</p>}

          {analysis && (
            <>
              <div>
                <p className="text-sm text-gray-500 font-medium mb-1">Key Requirements</p>
                <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                  {(analysis.key_requirements || []).slice(0, 5).map((r, i) => (
                    <li key={i}>{String(r).slice(0, 120)}</li>
                  ))}
                </ul>
              </div>
              {compliance && (
                <div>
                  <p className="text-sm text-gray-500 font-medium mb-1">Compliance</p>
                  <p className="text-sm">
                    <span className="font-medium">Status: </span>
                    <StatusBadge status={compliance.status || "PENDING_REVIEW"} />
                  </p>
                </div>
              )}
            </>
          )}

          <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-200">
            {pdfUrl && !hasStoredPdf && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <FileText className="h-4 w-4" />
                View PDF (GeM)
              </a>
            )}
            {hasStoredPdf && (
              <button
                onClick={handleDownloadPdf}
                disabled={exporting === "pdf" && !storedPdfIsS3}
                className="inline-flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-70"
              >
                <Download className="h-4 w-4" />
                {storedPdfIsS3 ? "View PDF (S3)" : (exporting === "pdf" ? "Downloading..." : "Download PDF")}
              </button>
            )}
            <button
              onClick={handleExportDocx}
              disabled={exporting === "docx"}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500 text-white rounded-lg text-sm font-medium hover:bg-primary-600 disabled:opacity-70"
            >
              <Download className="h-4 w-4" />
              {exporting === "docx" ? "Exporting..." : "Export DOCX"}
            </button>
            <button
              onClick={handleExportExcel}
              disabled={exporting === "excel"}
              className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-70"
            >
              <Download className="h-4 w-4" />
              {exporting === "excel" ? "Exporting..." : "Export Excel"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AllBids() {
  const [bids, setBids] = useState([]);
  const [keyword, setKeyword] = useState("");
  const [fetchKeyword, setFetchKeyword] = useState("");
  const [filterText, setFilterText] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [selectedBid, setSelectedBid] = useState(null);

  const loadBids = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await API.get("/bids", { params: { keyword: fetchKeyword || undefined, limit: 100 } });
      setBids(Array.isArray(data) ? data : []);
    } catch (err) {
      const msg = err?.response?.data?.detail
        ? (Array.isArray(err.response.data.detail) ? err.response.data.detail[0]?.msg : err.response.data.detail)
        : err?.code === "ECONNABORTED" || err?.message?.includes("timeout")
        ? "Request timed out. Make sure the backend is running and try again."
        : !err?.response
        ? "Backend not reachable. Is it running on http://127.0.0.1:8000?"
        : "Failed to load bids";
      setError(msg);
      setBids([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBids();
  }, []);

  const [fetchResult, setFetchResult] = useState(null);

  const handleFetchFromGem = async () => {
    setFetching(true);
    setError("");
    setFetchResult(null);
    try {
      const { data } = await API.post("/bids/search", { keyword: keyword || "", max_pages: 2 });
      setFetchResult(data);
      setFetchKeyword(keyword);
      await loadBids();
    } catch (err) {
      const msg = err?.code === "ECONNABORTED" || err?.message?.includes("timeout")
        ? "GeM fetch timed out (can take 1–2 min). Try again."
        : err.response?.data?.detail || "Failed to fetch from GeM";
      setError(msg);
    } finally {
      setFetching(false);
    }
  };

  const statuses = ["all", "Open", "Closed", "In Progress"];
  const filtered = bids.filter((b) => {
    const title = b.title || b.bid_title || b.tender_title || "";
    const bidNo = b.id || b.bid_id || b.tender_id || b.bidNo || "";
    const matchSearch =
      !filterText ||
      title.toLowerCase().includes(filterText.toLowerCase()) ||
      String(bidNo).toLowerCase().includes(filterText.toLowerCase());
    const status = b.status || "Open";
    const matchStatus = statusFilter === "all" || status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">All Bids</h1>
      <p className="text-gray-500 mb-6">
        Search and filter GeM bids. View details, run AI analysis, and export DOCX/Excel.
      </p>

      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="search"
              placeholder="Keyword to fetch from GeM (e.g. Pipe wrench)"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="w-full border border-gray-200 rounded-lg pl-10 pr-4 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
          </div>
          <button
            type="button"
            onClick={handleFetchFromGem}
            disabled={fetching}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500 text-white rounded-lg text-sm font-medium hover:bg-primary-600 disabled:opacity-70"
          >
            <RefreshCw className={`h-4 w-4 ${fetching ? "animate-spin" : ""}`} />
            {fetching ? "Fetching..." : "Fetch from GeM"}
          </button>
        </div>
        {error && (
          <div className="flex items-center gap-2">
            <p className="text-sm text-red-600">{error}</p>
            <button type="button" onClick={() => loadBids()} className="text-sm text-primary-600 hover:underline font-medium">
              Retry
            </button>
          </div>
        )}
        {fetchResult && (
          <p className="text-sm text-green-600">
            Fetched: {fetchResult.fetched} | Stored: {fetchResult.stored} | Analyzed: {fetchResult.analyzed}
            {fetchResult.stored === 0 && fetchResult.fetched === 0 && " – GeM may have returned no data. Check backend logs."}
          </p>
        )}
        <div className="relative flex-1 max-w-md">
          <input
            type="search"
            placeholder="Filter displayed bids..."
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            className="w-full border border-gray-200 rounded-lg pl-10 pr-4 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
        </div>
        <div className="flex gap-2 items-center">
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className="inline-flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Filter className="h-4 w-4" />
            Filters
          </button>
          {showFilters && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-gray-200 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            >
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s === "all" ? "All statuses" : s}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="p-4 font-medium text-gray-700">Bid No</th>
                <th className="p-4 font-medium text-gray-700">Title</th>
                <th className="p-4 font-medium text-gray-700">Value</th>
                <th className="p-4 font-medium text-gray-700">Deadline</th>
                <th className="p-4 font-medium text-gray-700">Status</th>
                <th className="p-4 font-medium text-gray-700">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-500">
                    Loading bids...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-500">
                    No bids. Use &quot;Fetch from GeM&quot; with a keyword to load bids.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row._id || row.id || row.bid_id || row.tender_id || Math.random()} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="p-4 text-gray-900 font-medium">{row.bid_id || row.tender_id || row.id || row.bidNo || "-"}</td>
                    <td className="p-4 text-gray-900">{row.title || row.bid_title || row.tender_title || "-"}</td>
                    <td className="p-4 text-gray-600">{row.value || row.bid_value || row.estimated_value || "-"}</td>
                    <td className="p-4 text-gray-600">{row.end_date || row.deadline || row.last_date || "-"}</td>
                    <td className="p-4">
                      <StatusBadge status={row.status || "Open"} />
                    </td>
                    <td className="p-4">
                      <button
                        onClick={() => setSelectedBid(row)}
                        className="inline-flex items-center gap-1.5 text-primary-600 hover:text-primary-700 font-medium"
                      >
                        <FileText className="h-4 w-4" />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedBid && (
        <BidDetailModal bid={selectedBid} onClose={() => setSelectedBid(null)} />
      )}
    </div>
  );
}
