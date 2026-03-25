import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  FileText,
  RefreshCw,
  ArrowLeft,
  Download,
  Sparkles,
  Send,
  AlertTriangle,
  ShieldCheck,
  ListChecks,
  Calendar,
  IndianRupee,
  Building2,
  Package,
  Award,
  FileCheck,
  ExternalLink,
  Link2,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Circle,
  BarChart2,
  ShoppingCart,
  Rocket,
  FileText as FileExcel,
  XCircle,
  Trash2,
  Layers,
  Info,
} from "lucide-react";
import Card from "../components/ui/Card";
import { TableSkeleton } from "../components/ui/PageSkeleton";
import StatusBadge from "../components/ui/StatusBadge";
import HelpTip from "../components/ui/HelpTip";
import DeadlineTimer from "../components/ui/DeadlineTimer";
import BidDocumentCompatibilityPanel from "../components/bid/BidDocumentCompatibilityPanel";
import API from "../services/api";
import { usePreferences } from "../store/PreferencesContext";
import { STORAGE_KEYS } from "../config/constants";
import { getItem, setItem } from "../utils/safeStorage";
import {
  getBidById,
  analyzeBid,
  getBids,
  getBidAnalysis,
  getBidCompliance,
  getBidDecision,
  runBidDecision,
  exportBidDocx,
  exportBidPdf,
  exportBidExcel,
  exportVendorPack,
  downloadStoredPdf,
  getBidPdfUrl,
  getBidPdfUrlFromApi,
  getBidPriceComparison,
  markBidAnalysisReviewed,
} from "../services/bidService";

function DetailRow({ icon: Icon, label, value }) {
  if (value == null || value === "" || value === "-") return null;
  return (
    <div className="flex items-start gap-3 py-2">
      {Icon && <Icon className="h-4 w-4 text-primary-500 mt-0.5 shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
        <p className="text-sm font-medium text-gray-900 break-words">{value}</p>
      </div>
    </div>
  );
}

function BidDetailContent({ bid, onClose, onStartTenderApply }) {
  const queryClient = useQueryClient();
  const { formatDate } = usePreferences();
  const [detail, setDetail] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [compliance, setCompliance] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState("");
  const [exporting, setExporting] = useState("");
  const [decision, setDecision] = useState(null);
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState("");
  const [showFullPdfText, setShowFullPdfText] = useState(false);
  const [showFullLinkedText, setShowFullLinkedText] = useState(false);
  const [expandedLinkedKey, setExpandedLinkedKey] = useState(null);
  const [priceComparison, setPriceComparison] = useState(null);
  const [detailTab, setDetailTab] = useState("Overview");

  const normalizeText = (value) => {
    if (!value) return "";
    let s = String(value);
    s = s.replace(/\(cid:\d+\)/g, ""); // remove PDF CID markers
    s = s.replace(/\s{2,}/g, " ").replace(/\s*-\s*/g, " - ").trim();
    return s;
  };

  const bidId = bid?._id;
  const [reviewedBids, setReviewedBids] = useState(() => {
    try { return JSON.parse(getItem(STORAGE_KEYS.GEM_BID_REVIEWED) || "null") || {}; } catch { return {}; }
  });
  const markAsReviewed = async () => {
    if (!bidId) return;
    try {
      const updated = await markBidAnalysisReviewed(bidId);
      setDetail(updated);
      setCompliance((prev) => prev ? { ...prev, status: "REVIEWED" } : prev);
      queryClient.invalidateQueries({ queryKey: ["bids"] });
      queryClient.invalidateQueries({ queryKey: ["analytics", "dashboard"] });
    } catch {
      setCompliance((prev) => prev ? { ...prev, status: "REVIEWED" } : prev);
      const next = { ...reviewedBids, [bidId]: true };
      setReviewedBids(next);
      setItem(STORAGE_KEYS.GEM_BID_REVIEWED, JSON.stringify(next));
      queryClient.invalidateQueries({ queryKey: ["bids"] });
      queryClient.invalidateQueries({ queryKey: ["analytics", "dashboard"] });
    }
  };
  const compStatus = (compliance?.status || "").toUpperCase();
  const isPendingReview = compStatus === "PENDING_REVIEW" || compStatus === "REVIEW" || compStatus === "NOT_CHECKED" || !compStatus;
  const isReviewed = compStatus === "REVIEWED" || (detail || bid)?.analysis_reviewed_at || reviewedBids[bidId];
  // "No analysis" placeholder has message; real analysis does not
  const hasRealAnalysis = analysis && !analysis.message;
  // Ensure key_requirements is always an array for safe display
  const keyReqs = Array.isArray(analysis?.key_requirements) ? analysis.key_requirements : [];
  const showPendingBanner = hasRealAnalysis && compliance && isPendingReview && !isReviewed;

  useEffect(() => {
    if (!bidId) return;
    let cancelled = false;
    (async () => {
      try {
        const [d, a, c] = await Promise.all([
          getBidById(bidId).catch(() => null),
          getBidAnalysis(bidId).catch(() => null),
          getBidCompliance(bidId).catch(() => null),
        ]);
        if (!cancelled) { setDetail(d); setAnalysis(a); setCompliance(c); }
      } catch { if (!cancelled) setDetail(bid); }
    })();
    getBidDecision(bidId).then((r) => { if (!cancelled && r?.decision) setDecision(r.decision); }).catch(() => {});
    getBidPriceComparison(bidId).then((r) => { if (!cancelled) setPriceComparison(r); }).catch(() => {});
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bidId]);

  const getApiError = (err, fallback) => {
    const d = err?.response?.data;
    if (!d) return fallback;
    const detail = d.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
    return d.message || fallback;
  };

  const handleAnalyze = async () => {
    if (!bidId) return;
    setAnalyzing(true);
    setAnalyzeError("");
    try {
      await analyzeBid(bidId);
      // Refetch from server to ensure we have the stored analysis/compliance (avoids any response shape mismatch)
      const [freshAnalysis, freshCompliance] = await Promise.all([
        getBidAnalysis(bidId).catch(() => null),
        getBidCompliance(bidId).catch(() => null),
      ]);
      if (freshAnalysis) setAnalysis(freshAnalysis);
      if (freshCompliance) setCompliance(freshCompliance);

      if (freshAnalysis?.error) {
        setAnalyzeError(freshAnalysis.error);
      } else {
        setAnalyzeError("");
      }

      const refreshed = await getBidById(bidId).catch(() => null);
      if (refreshed) setDetail(refreshed);
      queryClient.invalidateQueries({ queryKey: ["bids"] });
      queryClient.invalidateQueries({ queryKey: ["analytics", "dashboard"] });
    } catch (err) {
      const status = err?.response?.status;
      const isTimeout =
        err?.code === "ECONNABORTED" ||
        status === 504 ||
        err?.message?.toLowerCase().includes("timeout");
      const isNotConfigured = status === 503;
      const msg = isTimeout
        ? "Analysis timed out (takes 1–2 min). Please try again."
        : isNotConfigured
          ? "AI analysis is not configured. Set OPENAI_API_KEY in backend/.env and restart the server."
          : getApiError(err, "Analysis failed. Please try again.");
      setAnalyzeError(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const getBlobErrorDetail = async (err, fallback = "Operation failed") => {
    if (!err?.response?.data) return fallback;
    const d = err.response.data;
    if (d instanceof Blob) {
      try { const t = await d.text(); const p = JSON.parse(t); return p.detail || p.message || t || fallback; } catch { return fallback; }
    }
    return d?.detail || d?.message || fallback;
  };

  const downloadBlob = (data, filename) => {
    const url = window.URL.createObjectURL(new Blob([data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleExportDocx = async () => {
    setExporting("docx");
    try { const res = await exportBidDocx(bidId); downloadBlob(res.data, `bid_${bidId?.slice(0, 8)}.docx`); }
    catch (err) { alert(await getBlobErrorDetail(err, "DOCX export failed")); }
    finally { setExporting(""); }
  };
  const handleExportPdf = async () => {
    setExporting("pdf-export");
    try { const res = await exportBidPdf(bidId); downloadBlob(res.data, `bid_${bidId?.slice(0, 8)}.pdf`); }
    catch (err) { alert(await getBlobErrorDetail(err, "PDF export failed")); }
    finally { setExporting(""); }
  };
  const handleExportExcel = async () => {
    setExporting("excel");
    try { const res = await exportBidExcel(bidId); downloadBlob(res.data, `compliance_${bidId?.slice(0, 8)}.xlsx`); }
    catch (err) { alert(await getBlobErrorDetail(err, "Excel export failed")); }
    finally { setExporting(""); }
  };
  const handleExportVendorPack = async () => {
    setExporting("pack");
    try { const res = await exportVendorPack(bidId); downloadBlob(res.data, `vendor_pack_${bidId?.slice(0, 8)}.zip`); }
    catch (err) { alert(await getBlobErrorDetail(err, "Vendor pack download failed")); }
    finally { setExporting(""); }
  };

  const handleDecision = async () => {
    if (!bidId) return;
    setDecisionLoading(true);
    setDecisionError("");
    try {
      const res = await runBidDecision(bidId);
      if (res?.decision) setDecision(res.decision);
      queryClient.invalidateQueries({ queryKey: ["bids"] });
      queryClient.invalidateQueries({ queryKey: ["analytics", "dashboard"] });
    } catch (err) {
      setDecisionError(getApiError(err, "Failed to get decision"));
    } finally {
      setDecisionLoading(false);
    }
  };

  const handleDownloadPdf = async () => {
    const path = bid?.pdf_stored_path;
    if (!path) return;
    if (path.startsWith("http://") || path.startsWith("https://")) {
      setExporting("pdf");
      try { const { url } = await getBidPdfUrlFromApi(bidId); window.open(url, "_blank"); } catch { window.open(path, "_blank"); }
      finally { setExporting(""); }
      return;
    }
    const filename = path.split("/").pop();
    if (!filename) return;
    setExporting("pdf");
    try {
      const res = await downloadStoredPdf(filename);
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data]);
      if (blob.size === 0) { alert("PDF not available."); return; }
      downloadBlob(blob, filename);
    } catch (err) { alert(await getBlobErrorDetail(err, "PDF download failed")); }
    finally { setExporting(""); }
  };

  const b = detail || bid;
  const pdfUrl = getBidPdfUrl(b);
  const hasStoredPdf = !!b?.pdf_stored_path;
  const storedPdfIsS3 = hasStoredPdf && (b?.pdf_stored_path?.startsWith("http") || false);

  const hostnameOfUrl = (url) => {
    try {
      return new URL(url).hostname;
    } catch {
      return "Document";
    }
  };

  const hasLinkedDocMaterial =
    (Array.isArray(b?.linked_documents) && b.linked_documents.length > 0) ||
    (Array.isArray(b?.linked_document_urls) && b.linked_document_urls.length > 0) ||
    !!(b?.linked_document_text && String(b.linked_document_text).trim());

  const linkedRowsForDocuments = (() => {
    const raw = b?.linked_documents;
    if (Array.isArray(raw) && raw.length) return raw;
    const urls = b?.linked_document_urls || [];
    return urls
      .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u))
      .map((url) => ({
        url,
        title: hostnameOfUrl(url),
        text: "",
        ok: true,
        content_type: "",
        char_count: 0,
      }));
  })();

  const workspaceSteps = [
    { label: "Discover", done: true, tab: "Overview" },
    { label: "Analyze", done: !!hasRealAnalysis, tab: "Overview" },
    { label: "Quotes", done: !!decision, action: "quotes" },
    { label: "Pricing", done: !!priceComparison?.sources?.length, tab: "Pricing" },
    {
      label: "Documents",
      done: !!(b?.pdf_extracted_text) || hasLinkedDocMaterial,
      tab: "Documents",
    },
    { label: "Submit", done: false, action: "response" },
  ];
  const handleWorkspaceClick = (step) => {
    if (step.action === "quotes" && onStartTenderApply) {
      onClose();
      onStartTenderApply(bidId);
      return;
    }
    if (step.action === "response" && onStartTenderApply) {
      onClose();
      onStartTenderApply(bidId);
      return;
    }
    if (step.tab) setDetailTab(step.tab);
  };

  const checklist = [
    { label: "Read Bid Document", done: !!(b?.pdf_extracted_text) || hasLinkedDocMaterial },
    { label: "Verify Eligibility", done: hasRealAnalysis && !!compliance },
    { label: "Check Technical Specs", done: !!hasRealAnalysis },
    { label: "Download BOQ", done: false },
    { label: "Prepare Compliance", done: hasRealAnalysis && !!compliance },
    { label: "Gather Documents", done: hasLinkedDocMaterial },
  ];
  const checkDone = checklist.filter((i) => i.done).length;
  const checkPct = checklist.length ? Math.round((checkDone / checklist.length) * 100) : 0;

  return (
    <div className="min-h-full">
      <div className="bg-white w-full overflow-hidden flex flex-col min-h-full">
        {/* Header */}
        <div className="bg-gradient-to-r from-primary-600 via-primary-600 to-primary-700 text-white px-6 py-5 flex justify-between items-start gap-4 shrink-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold truncate leading-snug">{b?.title || b?.bid_title || "Bid Details"}</h2>
            <p className="text-primary-200 text-sm mt-1">Bid ID: {b?.bid_id || b?.id || "—"}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <DeadlineTimer deadline={b?.end_date || b?.deadline || b?.last_date} className="!bg-white/20 !text-white !rounded-lg" />
            <button onClick={onClose} className="flex items-center gap-2 p-2 rounded-lg hover:bg-white/20 transition-colors" aria-label="Back">
              <ArrowLeft className="h-5 w-5" />
              <span className="text-sm font-medium">Back</span>
            </button>
          </div>
        </div>

        {/* Key info bar */}
        <div className="bg-gray-50 border-b border-gray-200 px-6 py-3 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm shrink-0">
          <div>
            <span className="text-gray-500 text-xs block">Department</span>
            <span className="font-medium text-gray-900 truncate block">{b?.buyer_dept || b?.buyer_ministry || "—"}</span>
          </div>
          <div>
            <span className="text-gray-500 text-xs block">Category</span>
            <span className="font-medium text-gray-900 truncate block">{b?.category || "—"}</span>
          </div>
          <div>
            <span className="text-gray-500 text-xs block">Estimated Value</span>
            <span className="font-medium text-gray-900">{b?.value || b?.bid_value || b?.estimated_value ? `₹${Number(b?.value || b?.bid_value || b?.estimated_value).toLocaleString()}` : "—"}</span>
          </div>
          <div>
            <span className="text-gray-500 text-xs block">Location</span>
            <span className="font-medium text-gray-900">{b?.location || "—"}</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 px-6 gap-1 shrink-0 bg-white">
          {["Overview", "Requirements", "Documents", "Pricing"].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setDetailTab(tab)}
              className={`px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                detailTab === tab
                  ? "border-primary-500 text-primary-600"
                  : "border-transparent text-gray-500 hover:text-gray-900 hover:border-gray-300"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto flex-1 p-6 space-y-5">
          {/* Review banners */}
          {detailTab === "Overview" && showPendingBanner && (
            <section className="border border-amber-200 rounded-xl p-4 bg-amber-50/80 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  Pending for review
                </p>
                <p className="text-xs text-amber-800 mt-1">AI analysis needs your review. Check eligibility and deviations; then mark as reviewed.</p>
              </div>
              <button type="button" onClick={markAsReviewed} className="shrink-0 px-4 py-2 text-sm font-medium rounded-lg bg-amber-600 text-white hover:bg-amber-700">Mark as reviewed</button>
            </section>
          )}
          {detailTab === "Overview" && hasRealAnalysis && compliance && isReviewed && (
            <section className="border border-emerald-200 rounded-xl p-3 bg-emerald-50/50">
              <p className="text-sm font-medium text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" /> Reviewed – re-run AI analysis to refresh compliance.
              </p>
            </section>
          )}

          {/* Bid details: Submission deadline, Start date, Buyer dept, Ministry, Category, Quantity */}
          {detailTab === "Overview" && (
            <section className="border border-gray-200 rounded-xl p-5 bg-white">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">Bid details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <DetailRow
                  icon={Calendar}
                  label="Submission deadline"
                  value={formatDate(b?.end_date || b?.deadline || b?.last_date, { dateTime: true })}
                />
                <DetailRow icon={Calendar} label="Start date" value={formatDate(b?.start_date, { dateTime: true })} />
                <DetailRow icon={Building2} label="Buyer department" value={b?.buyer_dept || "—"} />
                <DetailRow icon={Building2} label="Buyer ministry" value={b?.buyer_ministry || "—"} />
                <DetailRow icon={Package} label="Category" value={b?.category || "—"} />
                <DetailRow icon={Package} label="Quantity" value={b?.quantity != null ? String(b.quantity) : "—"} />
              </div>
            </section>
          )}

          {/* === OVERVIEW === */}
          {detailTab === "Overview" && (
            <>
              {/* Bid Workspace – clickable stepper */}
              <section className="border border-gray-200 rounded-xl p-5 bg-white">
                <h3 className="text-sm font-semibold text-gray-900 mb-4">Bid Workspace</h3>
                <div className="flex items-center gap-0 overflow-x-auto pb-1">
                  {workspaceSteps.map((step, i) => (
                    <button
                      key={step.label}
                      type="button"
                      onClick={() => handleWorkspaceClick(step)}
                      className="flex items-center gap-1.5 group shrink-0"
                    >
                      <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-semibold transition-all ${
                        step.done
                          ? "bg-emerald-500 text-white shadow-sm"
                          : "bg-gray-100 text-gray-500 group-hover:bg-primary-100 group-hover:text-primary-700"
                      }`}>
                        {step.done ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                      </span>
                      <span className="text-sm font-medium text-gray-700 group-hover:text-primary-700">{step.label}</span>
                      {i < workspaceSteps.length - 1 && (
                        <span className={`mx-2 w-8 h-0.5 ${step.done ? "bg-emerald-300" : "bg-gray-200"}`} />
                      )}
                    </button>
                  ))}
                </div>
              </section>

              {/* Checklist with progress bar */}
              <section className="border border-gray-200 rounded-xl p-5 bg-white">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-gray-900">Checklist</h3>
                  <span className="text-sm font-semibold text-gray-700">{checkPct}% Complete</span>
                </div>
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mb-4">
                  <div className="h-full bg-emerald-500 rounded-full transition-all duration-500 ease-out" style={{ width: `${checkPct}%` }} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {checklist.map(({ label, done }) => (
                    <div key={label} className="flex items-center gap-2.5 py-1.5">
                      {done ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> : <Circle className="h-4 w-4 text-gray-300 shrink-0" />}
                      <span className={`text-sm ${done ? "text-gray-900" : "text-gray-500"}`}>{label}</span>
                      <span className={`text-xs font-medium ml-auto ${done ? "text-emerald-600" : "text-amber-600"}`}>{done ? "Completed" : "Pending"}</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Two-column: Technical + Commercial requirements */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <section className="border border-gray-200 rounded-xl p-5 bg-white">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Technical requirements</h3>
                  {keyReqs.length > 0 ? (
                    <ul className="space-y-2 text-sm">
                      {keyReqs.slice(0, 6).map((r, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span className="text-gray-800 flex-1">{String(r)}</span>
                          <span className="text-xs font-medium text-emerald-600 shrink-0">Checked</span>
                        </li>
                      ))}
                      {(compliance?.deviations || []).slice(0, 2).map((d, i) => (
                        <li key={`dev-${i}`} className="flex items-start gap-2">
                          <XCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                          <span className="text-gray-700 flex-1">{normalizeText(d)}</span>
                          <span className="text-xs font-medium text-amber-600 shrink-0">Pending</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-gray-500">Run AI Analysis to extract technical requirements.</p>
                  )}
                </section>
                <section className="border border-gray-200 rounded-xl p-5 bg-white">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Commercial requirements</h3>
                  <ul className="space-y-2 text-sm">
                    {(compliance?.eligibility_notes || []).length > 0 ? (
                      (compliance.eligibility_notes).slice(0, 4).map((n, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span className="text-gray-800 flex-1">{normalizeText(n)}</span>
                          <span className="text-xs font-medium text-emerald-600 shrink-0">Compliant</span>
                        </li>
                      ))
                    ) : (
                      <>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span className="text-gray-800 flex-1">Valid GST Registration</span>
                          <span className="text-xs font-medium text-emerald-600 shrink-0">Compliant</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span className="text-gray-800 flex-1">PAN Card</span>
                          <span className="text-xs font-medium text-emerald-600 shrink-0">Compliant</span>
                        </li>
                      </>
                    )}
                    {(compliance?.deviations || []).slice(0, 2).map((d, i) => (
                      <li key={`cdev-${i}`} className="flex items-start gap-2">
                        <XCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                        <span className="text-gray-700 flex-1">{normalizeText(d)}</span>
                        <span className="text-xs font-medium text-amber-600 shrink-0">Pending</span>
                      </li>
                    ))}
                    {!(compliance?.eligibility_notes || []).length && !(compliance?.deviations || []).length && (
                      <li className="flex items-center gap-2">
                        <Circle className="h-4 w-4 text-gray-300 shrink-0" />
                        <span className="text-gray-600 flex-1">Past performance proof</span>
                        <span className="text-xs font-medium text-amber-600 shrink-0">Pending</span>
                      </li>
                    )}
                  </ul>
                </section>
              </div>

              {/* Market price comparison */}
              {priceComparison?.sources?.length > 0 && (
                <section className="border border-teal-200 rounded-xl p-5 bg-teal-50/30">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <BarChart2 className="h-4 w-4 text-teal-600" />
                    Market price comparison (this product)
                  </h3>
                  <p className="text-xs text-gray-600 mb-3">GeM = this bid. Other rows use live shopping data when SerpAPI, Rainforest, or your webhook is configured; otherwise estimated benchmarks.</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="text-left py-2 font-medium text-gray-700">Source</th>
                          <th className="text-right py-2 font-medium text-gray-700">Price ({priceComparison.currency})</th>
                          <th className="text-left py-2 font-medium text-gray-700">Note</th>
                        </tr>
                      </thead>
                      <tbody>
                        {priceComparison.sources.map((s, i) => (
                          <tr key={i} className="border-b border-gray-100">
                            <td className="py-2 font-medium text-gray-900">{s.source}</td>
                            <td className="text-right py-2">{Number(s.avg_price).toLocaleString()}</td>
                            <td className="py-2 text-gray-600">{s.note}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Go / No-Go */}
              <section className="border border-gray-200 rounded-xl p-5 bg-white">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                  <p className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    Go / No-Go recommendation
                  </p>
                  <button type="button" onClick={handleDecision} disabled={decisionLoading} className="text-xs px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-70 font-medium">
                    {decisionLoading ? "Evaluating…" : decision ? "Re-evaluate" : "Evaluate"}
                  </button>
                </div>
                {decisionError && <p className="text-xs text-red-600 mb-2">{decisionError}</p>}
                {decision ? (
                  <div className="space-y-2">
                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold ${decision.label === "GO" ? "bg-emerald-100 text-emerald-800" : decision.label === "NO_GO" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
                      {decision.label === "NO_GO" ? "NO-GO" : decision.label}
                      {typeof decision.score === "number" && <span className="ml-1.5 text-xs opacity-90">({decision.score}/100)</span>}
                    </span>
                    {Array.isArray(decision.reasons) && decision.reasons.length > 0 && (
                      <ul className="text-sm text-gray-600 list-disc list-inside space-y-0.5">
                        {decision.reasons.map((r, i) => <li key={i}>{String(r)}</li>)}
                      </ul>
                    )}
                  </div>
                ) : <p className="text-sm text-gray-500">Run evaluation to get a Go/No-Go recommendation.</p>}
              </section>

              {/* Eligibility & certificates */}
              {hasRealAnalysis && compliance && (
                <section className="border border-emerald-200 rounded-xl p-5 bg-emerald-50/30">
                  <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                    <p className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                      <Award className="h-4 w-4 text-emerald-600" />
                      Eligibility &amp; Certificates
                    </p>
                    <StatusBadge status={compliance.status || "PENDING_REVIEW"} />
                  </div>

                  {(compliance.eligibility_notes || []).length > 0 && (
                    <div className="mb-4">
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Eligibility Notes</p>
                      <div className="space-y-2">
                        {compliance.eligibility_notes.flatMap((raw, idx) => {
                          const text = normalizeText(typeof raw === "string" ? raw : String(raw));
                          const parts = text.split(/(?:^|\n)\s*[-•]\s*\*\*|\n\s*\d+\.\s+/).filter(Boolean);
                          if (parts.length > 1) return parts.map((p, j) => ({ key: `${idx}-${j}`, text: p.replace(/\*\*/g, "").trim() }));
                          const singleParts = text.split(/\*\*([^*]+)\*\*:\s*/).filter(Boolean);
                          if (singleParts.length > 1) {
                            const items = [];
                            for (let k = 0; k < singleParts.length; k += 2) {
                              const title = singleParts[k];
                              const desc = singleParts[k + 1] || "";
                              items.push({ key: `${idx}-s${k}`, title: title.trim(), text: desc.replace(/^[-–]\s*/, "").trim() });
                            }
                            return items;
                          }
                          return [{ key: `${idx}`, text: text.replace(/\*\*/g, "").trim() }];
                        }).map((item) => (
                          <div key={item.key} className="bg-white border border-emerald-100 rounded-lg p-3">
                            {item.title && <p className="text-xs font-semibold text-emerald-800 mb-1">{item.title}</p>}
                            <p className="text-sm text-gray-700 leading-relaxed">{item.text}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(compliance.deviations || []).length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Deviations &amp; Gaps</p>
                      <div className="space-y-2">
                        {compliance.deviations.map((d, i) => {
                          const text = normalizeText(typeof d === "string" ? d.replace(/\*\*/g, "") : String(d));
                          return (
                            <div key={i} className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
                              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                              <p className="text-sm text-gray-700 leading-relaxed">{text}</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* AI Analysis CTA */}
              <div className="space-y-2">
                {!analyzing && (
                  <button onClick={handleAnalyze} className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 bg-primary-500 text-white rounded-xl font-medium hover:bg-primary-600 transition-colors shadow-sm">
                    <Sparkles className="h-4 w-4" /> {hasRealAnalysis ? "Re-run AI Analysis" : "Run AI Analysis"}
                  </button>
                )}
                {analyzing && (
                  <div className="flex items-center gap-3">
                    <div className="animate-spin h-5 w-5 border-2 border-primary-500 border-t-transparent rounded-full" />
                    <p className="text-sm text-gray-500">Analyzing bid and linked documents… This may take a minute.</p>
                  </div>
                )}
                {analyzeError && (
                  <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{analyzeError}</p>
                )}
              </div>

              {/* Next Actions */}
              <section className="border-t border-gray-200 pt-5">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Next Actions</p>
                <p className="text-xs text-gray-500 mb-3">Request quotes, generate compliance Excel, or start your bid response.</p>
                <div className="flex flex-wrap gap-2">
                  {onStartTenderApply && (
                    <button type="button" onClick={() => { onClose(); onStartTenderApply(bidId); }} className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700 shadow-sm">
                      <Rocket className="h-4 w-4" /> Start response
                    </button>
                  )}
                  <button onClick={handleExportExcel} disabled={exporting === "excel"} className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl text-sm font-medium hover:bg-primary-600 disabled:opacity-70">
                    <FileExcel className="h-4 w-4" /> {exporting === "excel" ? "Exporting…" : "Compliance Excel"}
                  </button>
                  {onStartTenderApply && (
                    <button type="button" onClick={() => { onClose(); onStartTenderApply(bidId); }} className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50">
                      <ShoppingCart className="h-4 w-4" /> Request quotes
                    </button>
                  )}
                  {pdfUrl && !hasStoredPdf && <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"><ExternalLink className="h-4 w-4" /> View PDF</a>}
                  {hasStoredPdf && <button onClick={handleDownloadPdf} disabled={exporting === "pdf" && !storedPdfIsS3} className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-70"><Download className="h-4 w-4" /> {exporting === "pdf" ? "Downloading…" : "Download PDF"}</button>}
                  <button onClick={handleExportDocx} disabled={exporting === "docx"} className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-70"><Download className="h-4 w-4" /> {exporting === "docx" ? "Exporting…" : "Export DOCX"}</button>
                  <button onClick={handleExportPdf} disabled={exporting === "pdf-export"} className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-70"><Download className="h-4 w-4" /> {exporting === "pdf-export" ? "Exporting…" : "Export PDF"}</button>
                  <button onClick={handleExportVendorPack} disabled={exporting === "pack"} className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-70" title="ZIP with Word + Excel"><Download className="h-4 w-4" /> {exporting === "pack" ? "Preparing…" : "Vendor pack"}</button>
                </div>
              </section>
            </>
          )}

          {/* === REQUIREMENTS === */}
          {detailTab === "Requirements" && (
            keyReqs.length > 0 ? (
              <section className="border-2 border-primary-200 rounded-xl p-5 bg-primary-50/50">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-3">
                  <ListChecks className="h-4 w-4 text-primary-600" /> Requirements
                </h3>
                {(() => {
                  const reqs = keyReqs.slice(0, 25);
                  const eligibility = (compliance?.eligibility_notes || []).map((n) => String(n).toLowerCase());
                  const deviations = (compliance?.deviations || []).map((d) => String(d).toLowerCase());
                  const hasCompliance = eligibility.length > 0 || deviations.length > 0;
                  const getStatus = (r) => {
                    if (!hasCompliance) return "neutral";
                    const s = String(r).toLowerCase();
                    if (eligibility.some((e) => e.includes(s) || s.includes(e))) return "met";
                    if (deviations.some((d) => d.includes(s) || s.includes(d))) return "gap";
                    return "neutral";
                  };
                  const statuses = reqs.map(getStatus);
                  const metCount = statuses.filter((x) => x === "met").length;
                  const gapCount = statuses.filter((x) => x === "gap").length;
                  const checkedCount = metCount + gapCount;
                  const totalReqs = keyReqs.length;
                return (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                      <p className="text-sm font-medium text-gray-700">
                        {totalReqs} requirement{totalReqs !== 1 ? "s" : ""} extracted
                      </p>
                      {hasCompliance && (
                        <div className="flex items-center gap-3">
                          <div className="flex-1 min-w-[120px] max-w-[200px]">
                            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                              <div className="h-full flex">
                                <div className="bg-emerald-500" style={{ width: `${(metCount / totalReqs) * 100}%` }} />
                                <div className="bg-amber-500" style={{ width: `${(gapCount / totalReqs) * 100}%` }} />
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-medium text-gray-600 whitespace-nowrap">
                            {checkedCount} with compliance checks
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {reqs.map((r, i) => {
                        const status = getStatus(r);
                        const borderClass =
                          status === "met"
                            ? "border-l-4 border-l-emerald-500 bg-emerald-50/50"
                            : status === "gap"
                            ? "border-l-4 border-l-amber-500 bg-amber-50/50"
                            : "border-l-4 border-l-gray-300 bg-white";
                        return (
                          <div
                            key={i}
                            className={`rounded-lg border border-gray-200 p-3 ${borderClass}`}
                          >
                            <div className="flex items-start gap-2">
                              <span className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold bg-primary-100 text-primary-700">
                                {i + 1}
                              </span>
                              <p className="text-sm text-gray-800 flex-1">{String(r)}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {keyReqs.length > 25 && (
                      <p className="text-xs text-gray-500 mt-3">… and {keyReqs.length - 25} more</p>
                    )}
                  </>
                );
                })()}
              </section>
            ) : (
              <section className="border-2 border-primary-200 rounded-xl p-5 bg-primary-50/50">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-3"><ListChecks className="h-4 w-4 text-primary-600" /> Requirements</h3>
                <p className="text-sm text-gray-500 mb-3">No requirements extracted yet.</p>
                {!analyzing ? (
                  <button onClick={handleAnalyze} className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl text-sm font-medium hover:bg-primary-600 transition-colors">
                    <Sparkles className="h-4 w-4" /> {hasRealAnalysis ? "Re-run AI Analysis" : "Run AI Analysis"}
                  </button>
                ) : (
                  <p className="text-sm text-gray-500 animate-pulse">Analyzing…</p>
                )}
              </section>
            )
          )}

          {/* === DOCUMENTS === */}
          {detailTab === "Documents" && (
            <section className="space-y-5">
              <div className="border border-indigo-100 rounded-xl p-5 bg-gradient-to-br from-indigo-50/80 to-white">
                <div className="flex gap-3">
                  <div className="shrink-0 w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center">
                    <Info className="h-5 w-5 text-indigo-600" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-gray-900">How documents are organized</h3>
                    <p className="text-sm text-gray-600 leading-relaxed mt-1">
                      The <strong>primary tender document</strong> is the main GeM bid PDF we store and use for AI analysis.
                      <strong> Annexures</strong> are extra files referenced inside that PDF (BOQ, drawings, corrigenda, e-procurement notices).
                      We extract text from each allowed link so you can skim them here; always confirm critical details on GeM before you commit.
                    </p>
                  </div>
                </div>
              </div>

              <BidDocumentCompatibilityPanel
                bidId={bidId}
                visible={detailTab === "Documents"}
                refreshKey={`${bidId}-${hasRealAnalysis}-${keyReqs.length}-${compStatus}`}
              />

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="border border-gray-200 rounded-xl p-4 bg-white">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Primary PDF</p>
                  <p className="text-lg font-bold text-gray-900 mt-1">{hasStoredPdf || pdfUrl ? "Available" : "—"}</p>
                  <p className="text-xs text-gray-500 mt-0.5">Official tender file</p>
                </div>
                <div className="border border-gray-200 rounded-xl p-4 bg-white">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Tender text</p>
                  <p className="text-lg font-bold text-gray-900 mt-1">
                    {b?.pdf_extracted_text ? `${(b.pdf_extracted_text.length / 1000).toFixed(1)}k` : "—"}
                    <span className="text-sm font-normal text-gray-600"> chars</span>
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">From main PDF</p>
                </div>
                <div className="border border-gray-200 rounded-xl p-4 bg-white">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Annexures</p>
                  <p className="text-lg font-bold text-gray-900 mt-1">{linkedRowsForDocuments.length}</p>
                  <p className="text-xs text-gray-500 mt-0.5">Linked files processed</p>
                </div>
                <div className="border border-gray-200 rounded-xl p-4 bg-white">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Linked text</p>
                  <p className="text-lg font-bold text-gray-900 mt-1">
                    {b?.linked_document_text ? `${(b.linked_document_text.length / 1000).toFixed(1)}k` : "—"}
                    <span className="text-sm font-normal text-gray-600"> chars</span>
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">Merged annexures</p>
                </div>
              </div>

              <div className="border border-gray-200 rounded-xl p-5 bg-white">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-2">
                  <FileText className="h-4 w-4 text-primary-600" /> Primary tender document
                </h3>
                <p className="text-sm text-gray-600 mb-4 leading-relaxed">
                  Open or download the official file for signatures and submission. The platform parses this PDF, then discovers
                  additional URLs from <strong>link annotations</strong> and <strong>plain text URLs</strong> on trusted procurement domains,
                  and downloads those annexures in parallel (subject to server limits).
                </p>
                <div className="flex flex-wrap gap-3">
                  {pdfUrl && !hasStoredPdf && (
                    <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-50 border border-primary-200 rounded-lg text-sm font-medium text-primary-700 hover:bg-primary-100 transition-colors">
                      <ExternalLink className="h-4 w-4" /> View on GeM
                    </a>
                  )}
                  {hasStoredPdf && (
                    <button type="button" onClick={handleDownloadPdf} disabled={exporting === "pdf" && !storedPdfIsS3} className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-50 border border-primary-200 rounded-lg text-sm font-medium text-primary-700 hover:bg-primary-100 disabled:opacity-70 transition-colors">
                      <Download className="h-4 w-4" /> {storedPdfIsS3 ? "Open stored PDF" : exporting === "pdf" ? "Downloading…" : "Download stored PDF"}
                    </button>
                  )}
                </div>
                {b?.pdf_extracted_text && (
                  <div className="mt-4 pt-4 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setShowFullPdfText((x) => !x)}
                      className="text-sm font-medium text-primary-600 hover:text-primary-700 inline-flex items-center gap-1"
                    >
                      {showFullPdfText ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      {showFullPdfText ? "Hide" : "Show"} full extracted text ({b.pdf_extracted_text.length.toLocaleString()} characters)
                    </button>
                    {showFullPdfText && (
                      <pre className="mt-2 p-4 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-800 whitespace-pre-wrap break-words max-h-[420px] overflow-y-auto font-sans leading-relaxed">
                        {normalizeText(b.pdf_extracted_text)}
                      </pre>
                    )}
                  </div>
                )}
              </div>

              {linkedRowsForDocuments.length > 0 && (
                <div className="border border-gray-200 rounded-xl p-5 bg-white">
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-2">
                    <Layers className="h-4 w-4 text-primary-600" /> Annexures and linked documents
                  </h3>
                  <p className="text-sm text-gray-600 mb-4 leading-relaxed">
                    Each row is a URL found inside the tender PDF. Where extraction succeeded, you can preview text without leaving this screen.
                    Failed fetches are still listed so you can open the original on GeM.
                  </p>
                  <div className="space-y-3">
                    {linkedRowsForDocuments.map((row, i) => {
                      const key = row.url || `idx-${i}`;
                      const isOpen = expandedLinkedKey === key;
                      const ct = (row.content_type || "").toLowerCase();
                      const kind = ct.includes("pdf") ? "PDF" : row.text ? "HTML / text" : "Link";
                      const ok = row.ok !== false && !row.error;
                      return (
                        <div key={key} className="border border-gray-200 rounded-lg overflow-hidden bg-gray-50/50">
                          <div className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="text-sm font-semibold text-gray-900 break-words">{row.title || hostnameOfUrl(row.url)}</span>
                                <span className="text-xs px-2 py-0.5 rounded-full bg-gray-200 text-gray-700">{kind}</span>
                                {!ok && (
                                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Needs manual open</span>
                                )}
                              </div>
                              <p className="text-xs text-gray-500 font-mono break-all">{row.url}</p>
                              <p className="text-xs text-gray-500 mt-1">
                                {row.char_count > 0 && (
                                  <span>{Number(row.char_count).toLocaleString()} characters extracted</span>
                                )}
                                {row.error && (
                                  <span className="text-amber-800 block sm:inline sm:ml-2">{row.error}</span>
                                )}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2 shrink-0">
                              <a
                                href={row.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-primary-700 hover:bg-primary-50"
                              >
                                <ExternalLink className="h-3.5 w-3.5" /> Open
                              </a>
                              {row.text ? (
                                <button
                                  type="button"
                                  onClick={() => setExpandedLinkedKey(isOpen ? null : key)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-100"
                                >
                                  {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                  {isOpen ? "Hide excerpt" : "Preview text"}
                                </button>
                              ) : null}
                            </div>
                          </div>
                          {isOpen && row.text && (
                            <div className="px-3 sm:px-4 pb-4">
                              <pre className="p-3 bg-white border border-gray-200 rounded-lg text-xs text-gray-800 whitespace-pre-wrap break-words max-h-72 overflow-y-auto font-sans leading-relaxed">
                                {normalizeText(row.text)}
                              </pre>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {b?.linked_document_text && String(b.linked_document_text).trim() && (
                <div className="border border-gray-200 rounded-xl p-5 bg-white">
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-2">
                    <Link2 className="h-4 w-4 text-primary-600" /> Combined text from annexures
                  </h3>
                  <p className="text-sm text-gray-600 mb-3 leading-relaxed">
                    This is the merged plain text from all linked files (what the analyzer sees). Very large tenders may be truncated on the server using
                    <code className="mx-1 text-xs bg-gray-100 px-1 rounded">GEM_PDF_MAX_LINKED_TEXT_TOTAL</code>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowFullLinkedText((x) => !x)}
                    className="text-sm font-medium text-primary-600 hover:text-primary-700 inline-flex items-center gap-1"
                  >
                    {showFullLinkedText ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    {showFullLinkedText ? "Hide" : "Show"} combined text ({b.linked_document_text.length.toLocaleString()} characters)
                  </button>
                  {showFullLinkedText && (
                    <pre className="mt-2 p-4 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-800 whitespace-pre-wrap break-words max-h-[480px] overflow-y-auto font-sans leading-relaxed">
                      {normalizeText(b.linked_document_text)}
                    </pre>
                  )}
                </div>
              )}

              {/* Extracted key information */}
              {b?.pdf_extracted_text && (() => {
                const text = b.pdf_extracted_text;
                const extract = (patterns) => {
                  for (const re of patterns) {
                    const m = text.match(re);
                    if (m) return m[1]?.trim();
                  }
                  return null;
                };
                const bidNum = extract([/Bid\s*Number[:\s]*([A-Z0-9/]+)/i, /GEM\/\d{4}\/[A-Z]\/\d+/]);
                const bidEndDate = extract([/Bid\s*End\s*Date[/\s]*Time[:\s]*([^\n]+)/i]);
                const bidOpening = extract([/Bid\s*Opening[:\s]*([^\n]+)/i]);
                const mseCategory = extract([/MSE\s*(?:Category|Exemption)[:\s]*([^\n]+)/i]);
                const startupExempt = extract([/Startup\s*Exemption[:\s]*([^\n]+)/i]);
                const emd = extract([/EMD[:\s]*(?:Rs\.?|INR)?\s*([\d,. ]+)/i, /Earnest\s*Money[:\s]*(?:Rs\.?|INR)?\s*([\d,. ]+)/i]);

                const certPatterns = [
                  /(?:ISO|BIS|FSSAI|GMP|NABL|CE|ISI|REACH|RoHS|ASTM|ANSI|TUV|UL)\s*(?:\d+[:\-]?\d*)?/gi,
                  /(?:certificate|certification|certified|registration)\s*(?:of|for|:)?\s*[^\n,]{3,50}/gi,
                ];
                const certs = new Set();
                for (const re of certPatterns) {
                  const matches = text.match(re) || [];
                  matches.forEach((m) => certs.add(m.trim()));
                }

                const eligPatterns = [
                  /eligib(?:le|ility)[:\s]+([^\n.]{10,200})/gi,
                  /(?:must have|should have|required to have|vendor must)[:\s]*([^\n.]{10,200})/gi,
                  /(?:qualification|pre-?qualification)\s*(?:criteria|requirement)[:\s]*([^\n.]{10,200})/gi,
                  /turnover[:\s]+([^\n.]{10,200})/gi,
                  /experience[:\s]+([^\n.]{10,200})/gi,
                ];
                const eligItems = [];
                for (const re of eligPatterns) {
                  let m;
                  while ((m = re.exec(text)) !== null && eligItems.length < 8) {
                    const val = m[1]?.trim();
                    if (val && val.length > 10 && val.length < 250 && !eligItems.some((e) => e === val)) {
                      eligItems.push(val);
                    }
                  }
                }

                const hasExtracted = bidNum || bidEndDate || emd || certs.size > 0 || eligItems.length > 0;
                if (!hasExtracted) return null;

                // Prefer AI compliance eligibility notes if available (cleaner sentences for UX)
                const aiEligibility = (compliance?.eligibility_notes || [])
                  .map((n) => normalizeText(n))
                  .filter((t) => t && t.length > 30);
                const finalElig = aiEligibility.length ? aiEligibility : eligItems;

                const infoItems = [
                  bidNum && { label: "Bid Number", value: bidNum },
                  bidEndDate && { label: "Bid End Date/Time", value: bidEndDate },
                  bidOpening && { label: "Bid Opening", value: bidOpening },
                  emd && { label: "EMD Amount", value: `₹${emd}` },
                  mseCategory && { label: "MSE Category", value: mseCategory },
                  startupExempt && { label: "Startup Exemption", value: startupExempt },
                ].filter(Boolean);

                return (
                  <div className="border border-blue-200 rounded-xl p-5 bg-blue-50/30">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Key Information from PDF</p>

                    {infoItems.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
                        {infoItems.map(({ label, value }, i) => (
                          <div key={i} className="bg-white border border-blue-100 rounded-lg p-3">
                            <p className="text-xs text-gray-500 mb-0.5">{label}</p>
                            <p className="text-sm font-medium text-gray-900">{value}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {certs.size > 0 && (
                      <div className="mb-4">
                        <p className="text-xs font-semibold text-gray-600 mb-2">Certifications Required</p>
                        <div className="flex flex-wrap gap-2">
                          {[...certs].slice(0, 10).map((c, i) => {
                            const raw = String(c);
                            const abbrev = raw.split(/[\s:]/)[0].toUpperCase();
                            const certLabels = {
                              ISO: "ISO – International Organization for Standardization",
                              BIS: "BIS – Bureau of Indian Standards",
                              FSSAI: "FSSAI – Food Safety and Standards Authority of India",
                              GMP: "GMP – Good Manufacturing Practice",
                              NABL: "NABL – National Accreditation Board for Testing and Calibration Laboratories",
                              CE: "CE – Conformité Européenne (EU safety marking)",
                              ISI: "ISI – Indian Standards Institute mark",
                              REACH: "REACH – Registration, Evaluation, Authorisation and Restriction of Chemicals",
                              ROHS: "RoHS – Restriction of Hazardous Substances",
                              ASTM: "ASTM – American Society for Testing and Materials",
                              ANSI: "ANSI – American National Standards Institute",
                              TUV: "TÜV – Technischer Überwachungsverein certification",
                              UL: "UL – Underwriters Laboratories certification",
                            };
                            const tooltip = certLabels[abbrev] || raw;
                            return (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-emerald-200 rounded-full text-xs font-medium text-emerald-800"
                                title={tooltip}
                                aria-label={tooltip}
                              >
                                <ShieldCheck className="h-3 w-3" />
                                {raw}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {finalElig.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-gray-600 mb-2">Eligibility / Qualification Criteria</p>
                        <div className="space-y-2">
                          {finalElig.map((item, i) => (
                            <div key={i} className="bg-white border border-blue-100 rounded-lg p-3 flex items-start gap-2">
                              <FileCheck className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
                              <p className="text-sm text-gray-700 leading-relaxed">{normalizeText(item)}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {!b?.pdf_extracted_text && linkedRowsForDocuments.length === 0 && !(b?.linked_document_text && String(b.linked_document_text).trim()) && (
                <div className="border border-gray-200 rounded-xl p-5 bg-gray-50/50">
                  <p className="text-sm font-medium text-gray-800 mb-1">No documents ingested yet</p>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    Run a GeM search or wait for the scheduled crawl with PDF download enabled in the backend. After the tender PDF is stored,
                    annexures are discovered from embedded links and visible URLs. Re-fetching a bid re-runs download and extraction if your deployment supports it.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* === PRICING === */}
          {detailTab === "Pricing" && (
            priceComparison?.sources?.length > 0 ? (
              <section className="border border-teal-200 rounded-xl p-5 bg-teal-50/30">
                <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2"><BarChart2 className="h-4 w-4 text-teal-600" /> Market price comparison</h3>
                <p className="text-xs text-gray-600 mb-3">GeM = this bid. Retail rows aggregate Google Shopping (SerpAPI), Amazon.in (Rainforest), or a custom webhook when configured; else estimated.</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b border-gray-200"><th className="text-left py-2 font-medium text-gray-700">Source</th><th className="text-right py-2 font-medium text-gray-700">Price ({priceComparison.currency})</th><th className="text-left py-2 font-medium text-gray-700">Note</th></tr></thead>
                    <tbody>
                      {priceComparison.sources.map((s, i) => (
                        <tr key={i} className="border-b border-gray-100"><td className="py-2 font-medium text-gray-900">{s.source}</td><td className="text-right py-2">{Number(s.avg_price).toLocaleString()}</td><td className="py-2 text-gray-600">{s.note}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <section className="border border-teal-200 rounded-xl p-5 bg-teal-50/30">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2"><BarChart2 className="h-4 w-4 text-teal-600" /> Pricing</h3>
                <p className="text-sm text-gray-500">Price comparison loads with bid data. Run AI Analysis from Overview if needed.</p>
              </section>
            )
          )}
        </div>
      </div>
    </div>
  );
}

export { BidDetailContent };

/** Query param `?status=` on /bids (dashboard alerts, deep links). */
const VALID_BIDS_STATUS_PARAMS = ["all", "New", "Analyzed", "Reviewed", "Open"];

export default function AllBids() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { itemsPerPage, formatDate, compactMode } = usePreferences();
  const urlQ = searchParams.get("q") ?? "";
  const [keyword, setKeyword] = useState(urlQ);
  const [fetchKeyword, setFetchKeyword] = useState(urlQ);
  const [filterText, setFilterText] = useState(urlQ);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");

  const bidsQuery = useQuery({
    queryKey: ["bids", "list", { keyword: fetchKeyword || null, limit: itemsPerPage }],
    queryFn: () => getBids({ keyword: fetchKeyword || undefined, limit: itemsPerPage }),
    staleTime: 20_000,
    placeholderData: (previousData) => previousData,
  });
  const bids = Array.isArray(bidsQuery.data) ? bidsQuery.data : [];
  const loading = bidsQuery.isPending;
  const statusParam = searchParams.get("status");
  const [statusFilter, setStatusFilter] = useState(() =>
    statusParam && VALID_BIDS_STATUS_PARAMS.includes(statusParam) ? statusParam : "all"
  );
  const [history, setHistory] = useState([]);
  const [activeTab, setActiveTab] = useState("bids"); // bids | history
  const [analyzingBidId, setAnalyzingBidId] = useState(null);
  const [analyzeAllProgress, setAnalyzeAllProgress] = useState(null); // { done, total, current }

  const getApiError = (err, fallback) => {
    const d = err?.response?.data;
    if (!d) return fallback;
    const detail = d.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
    return d.message || fallback;
  };

  const handleAnalyzeRow = async (row, e) => {
    e?.stopPropagation();
    const bidId = row._id || row.id;
    if (!bidId || analyzingBidId) return;
    setAnalyzingBidId(bidId);
    try {
      await analyzeBid(bidId);
      queryClient.invalidateQueries({ queryKey: ["bids"] });
      queryClient.invalidateQueries({ queryKey: ["analytics", "dashboard"] });
    } catch (err) {
      alert(getApiError(err, "Analysis failed. Please try again."));
    } finally {
      setAnalyzingBidId(null);
    }
  };

  const handleAnalyzeAll = async () => {
    const unanalyzed = filtered.filter((r) => (r.analysis_status || "New") !== "Analyzed" && (r.analysis_status || "New") !== "Reviewed");
    if (unanalyzed.length === 0) {
      alert("All bids are already analyzed.");
      return;
    }
    if (analyzeAllProgress) return;
    setAnalyzeAllProgress({ done: 0, total: unanalyzed.length, current: "" });
    for (let i = 0; i < unanalyzed.length; i++) {
      const row = unanalyzed[i];
      const bidId = row._id || row.id;
      setAnalyzeAllProgress((p) => ({ ...p, current: row.title || row.bid_title || `Bid ${i + 1}` }));
      try {
        await analyzeBid(bidId);
      } catch (err) {
        console.error("Analyze failed for", bidId, err);
      }
      setAnalyzeAllProgress((p) => ({ ...p, done: i + 1 }));
      if (i < unanalyzed.length - 1) await new Promise((r) => setTimeout(r, 3500)); // 3.5s between (rate limit: 20/min)
    }
    setAnalyzeAllProgress(null);
    queryClient.invalidateQueries({ queryKey: ["bids"] });
    queryClient.invalidateQueries({ queryKey: ["analytics", "dashboard"] });
  };

  // Sync URL ?q= param with fetchKeyword and filterText (from navbar search)
  useEffect(() => {
    const q = searchParams.get("q") ?? "";
    setFetchKeyword(q);
    setKeyword(q);
    setFilterText(q);
  }, [searchParams]);

  useEffect(() => {
    const s = searchParams.get("status");
    if (s && VALID_BIDS_STATUS_PARAMS.includes(s)) {
      setStatusFilter(s);
    }
  }, [searchParams]);

  useEffect(() => {
    if (bidsQuery.isError && bidsQuery.error) {
      const err = bidsQuery.error;
      const msg = err?.response?.data?.detail
        ? (Array.isArray(err.response.data.detail) ? err.response.data.detail[0]?.msg : err.response.data.detail)
        : err?.code === "ECONNABORTED" || err?.message?.includes("timeout")
        ? "Request timed out. Is the backend running?"
        : !err?.response
        ? "Backend not reachable."
        : "Failed to load bids";
      setError(msg);
    } else {
      setError("");
    }
  }, [bidsQuery.isError, bidsQuery.error]);

  const [fetchResult, setFetchResult] = useState(null);

  const handleFetchFromGem = async () => {
    setFetching(true);
    setError("");
    setFetchResult(null);
    try {
      const { data } = await API.post("/bids/search", { keyword: keyword || "", max_pages: 2 });
      setFetchResult(data);
      setFetchKeyword(keyword);
      setSearchParams(keyword.trim() ? { q: keyword.trim() } : {}, { replace: true });
      queryClient.invalidateQueries({ queryKey: ["bids"] });
      queryClient.invalidateQueries({ queryKey: ["analytics", "dashboard"] });
    } catch (err) {
      const msg = err?.code === "ECONNABORTED" || err?.message?.includes("timeout")
        ? "GeM fetch timed out (1–2 min). Try again."
        : err.response?.data?.detail || "Failed to fetch from GeM";
      setError(msg);
    } finally {
      setFetching(false);
    }
  };

  const statusTabs = [
    { key: "all", label: "All" },
    { key: "New", label: "New" },
    { key: "Analyzed", label: "Analyzed" },
    { key: "Reviewed", label: "Reviewed" },
    { key: "Open", label: "Open" },
  ];
  const filtered = bids.filter((b) => {
    const title = b.title || b.bid_title || b.tender_title || "";
    const bidNo = b.id || b.bid_id || b.tender_id || b.bidNo || "";
    const matchSearch =
      !filterText ||
      title.toLowerCase().includes(filterText.toLowerCase()) ||
      String(bidNo).toLowerCase().includes(filterText.toLowerCase());
    const status = (b.status || "Open").toLowerCase();
    const analysisStatus = (b.analysis_status || "New").toLowerCase();
    const filterKey = statusFilter.toLowerCase();
    const matchStatus =
      statusFilter === "all" ||
      status === filterKey ||
      analysisStatus === filterKey ||
      (statusFilter === "Open" && (status === "open" || status === "active"));
    return matchSearch && matchStatus;
  });

  return (
    <div className="min-h-full">
      {/* Page header – vendor-first */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
            Vendor bid desk
          </h1>
          <p className="mt-2 text-gray-600 max-w-2xl">
            Fetch GeM bids by keyword, run AI analysis, and prepare responses. History tab shows what you fetched recently.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-gray-200 bg-white p-0.5">
          {[
            { key: "bids", label: "Bids" },
            { key: "history", label: "History" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                activeTab === tab.key ? "bg-primary-500 text-white" : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "bids" && (
        <>
          {/* Search & fetch */}
          <div className="flex flex-col gap-4 mb-6">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="search"
                  placeholder="Keyword to fetch from GeM (e.g. laptop, pipe)"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 bg-white"
                />
              </div>
              <button
                type="button"
                onClick={handleFetchFromGem}
                disabled={fetching}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-primary-500 text-white rounded-xl font-medium hover:bg-primary-600 disabled:opacity-70 transition-colors"
              >
                <RefreshCw className={`h-4 w-4 ${fetching ? "animate-spin" : ""}`} />
                {fetching ? "Fetching…" : "Fetch from GeM"}
              </button>
            </div>
            {error && (
              <div className="flex items-center gap-2 text-red-600 text-sm">
                <span>{error}</span>
                <button type="button" onClick={() => bidsQuery.refetch()} className="font-medium underline hover:no-underline">
                  Retry
                </button>
              </div>
            )}
            {fetchResult && (
              <p className="text-sm text-emerald-600">
                New bids fetched: {fetchResult.stored} stored{fetchResult.keyword ? ` for keyword "${fetchResult.keyword}"` : ""}. Run AI Analysis per bid to extract requirements.
              </p>
            )}
            <HelpTip message="Click 'Analyze' to run AI extraction on a bid. Use 'View' to see full details and create a response." id="bids-tip" />
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="search"
                  placeholder="Filter bids by title or ID…"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl pl-10 pr-4 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 bg-white"
                />
              </div>
              <div className="flex rounded-xl border border-gray-200 bg-white p-0.5">
                {statusTabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.key);
                      const next = new URLSearchParams(searchParams);
                      if (tab.key === "all") next.delete("status");
                      else next.set("status", tab.key);
                      setSearchParams(next, { replace: true });
                    }}
                    className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                      statusFilter === tab.key
                        ? "bg-primary-500 text-white"
                        : "text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleAnalyzeAll}
                disabled={!!analyzeAllProgress || filtered.filter((r) => (r.analysis_status || "New") !== "Analyzed" && (r.analysis_status || "New") !== "Reviewed").length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 font-medium hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title="Run AI analysis on all unanalyzed bids (takes 1–2 min per bid)"
              >
                <Sparkles className="h-4 w-4" />
                {analyzeAllProgress
                  ? `Analyzing ${analyzeAllProgress.done}/${analyzeAllProgress.total}…`
                  : "Analyze all"}
              </button>
            </div>
          </div>

          {/* Bids table – compact, no horizontal scroll */}
          <Card className={`overflow-hidden p-0 border border-gray-200/80 shadow-sm ${compactMode ? "text-xs" : ""}`}>
            {loading ? (
              <div className="p-4">
                <TableSkeleton cols={8} rows={10} />
              </div>
            ) : (
            <div className="overflow-x-auto">
              <table className={`w-full text-left table-fixed ${compactMode ? "text-xs" : "text-sm"}`} style={{ tableLayout: "fixed" }}>
                <colgroup>
                  <col style={{ width: "7%" }} />
                  <col style={{ width: "24%" }} />
                  <col style={{ width: "16%" }} />
                  <col style={{ width: "9%" }} />
                  <col style={{ width: "7.5rem" }} />
                  <col style={{ width: "7.5rem" }} />
                  <col style={{ width: "7.5rem" }} />
                  <col style={{ width: "16%" }} />
                </colgroup>
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className={`px-2 font-semibold text-gray-700 ${compactMode ? "py-1.5" : "py-2.5"}`}>Bid No</th>
                    <th className={`px-2 font-semibold text-gray-700 ${compactMode ? "py-1.5" : "py-2.5"}`}>Title</th>
                    <th className={`px-2 font-semibold text-gray-700 ${compactMode ? "py-1.5" : "py-2.5"}`}>Category</th>
                    <th className={`px-2 font-semibold text-gray-700 ${compactMode ? "py-1.5" : "py-2.5"}`}>Deadline</th>
                    <th className={`px-3 font-semibold text-gray-700 ${compactMode ? "py-1.5" : "py-2.5"}`}>Status</th>
                    <th className={`px-3 font-semibold text-gray-700 ${compactMode ? "py-1.5" : "py-2.5"}`}>Analysis</th>
                    <th className={`px-3 font-semibold text-gray-700 ${compactMode ? "py-1.5" : "py-2.5"}`}>Compliance</th>
                    <th className={`px-2 font-semibold text-gray-700 text-right ${compactMode ? "py-1.5" : "py-2.5"}`}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-500">
                        <p className="font-medium text-gray-700">No bids match your filters</p>
                        <p className="text-sm mt-2 max-w-md mx-auto">
                          {bids.length === 0
                            ? "Use Fetch from GeM with a keyword above to load tenders into your workspace."
                            : "Try another status tab or clear the search box."}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((row, rowIdx) => (
                      <tr
                        key={row._id || row.id || row.bid_id || row.tender_id || `row-${rowIdx}`}
                        className="border-b border-gray-100 hover:bg-primary-50/30 transition-colors"
                      >
                        <td className={`px-2 text-gray-900 font-medium truncate ${compactMode ? "py-1" : "py-2"}`} title={row.bid_id || row.tender_id || row.id || row.bidNo || "—"}>
                          {row.bid_id || row.tender_id || row.id || row.bidNo || "—"}
                        </td>
                        <td className={`px-2 text-gray-900 min-w-0 ${compactMode ? "py-1" : "py-2"}`} title={row.title || row.bid_title || row.tender_title || ""}>
                          <span className="block truncate">{row.title || row.bid_title || row.tender_title || "—"}</span>
                        </td>
                        <td className={`px-2 text-gray-600 min-w-0 ${compactMode ? "py-1" : "py-2"}`} title={row.category || "—"}>
                          <span className="block truncate">{row.category || "—"}</span>
                        </td>
                        <td className={`px-2 text-gray-600 text-xs whitespace-nowrap ${compactMode ? "py-1" : "py-2"}`}>
                          {formatDate(row.end_date || row.deadline || row.last_date)}
                        </td>
                        <td className={`px-3 ${compactMode ? "py-1" : "py-2"}`}>
                          <StatusBadge status={row.status || "Open"} soft />
                        </td>
                        <td className={`px-3 ${compactMode ? "py-1" : "py-2"}`}>
                          <StatusBadge status={row.analysis_status || "New"} soft />
                        </td>
                        <td className={`px-3 ${compactMode ? "py-1" : "py-2"}`}>
                          {row.compliance_status ? (
                            <StatusBadge status={row.compliance_status} soft />
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </td>
                        <td className={`px-2 text-right ${compactMode ? "py-1" : "py-2"}`}>
                          <div className="flex items-center justify-end gap-1 flex-nowrap">
                            <button
                              type="button"
                              onClick={(e) => handleAnalyzeRow(row, e)}
                              disabled={!!analyzingBidId || (row.analysis_status || "New") === "Analyzed" || (row.analysis_status || "New") === "Reviewed"}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500 text-white text-xs font-medium hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
                              title={(row.analysis_status || "New") === "Analyzed" || (row.analysis_status || "New") === "Reviewed" ? "Already analyzed" : "Run AI analysis"}
                            >
                              {analyzingBidId === (row._id || row.id) ? (
                                <span className="animate-pulse">…</span>
                              ) : (
                                <>
                                  <Sparkles className="h-3 w-3 shrink-0" />
                                  <span>Analyze</span>
                                </>
                              )}
                            </button>
                            <button
                              onClick={() => navigate(`/bids/${row._id || row.id}`)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-primary-500 text-white text-xs font-medium hover:bg-primary-600 transition-colors shrink-0"
                            >
                              <FileText className="h-3 w-3" />
                              View
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            )}
          </Card>
        </>
      )}

      {activeTab === "history" && (
        <Card className={`p-0 border border-gray-200/80 shadow-sm ${compactMode ? "text-xs" : ""}`}>
          <div className={`border-b border-gray-100 flex items-center justify-between gap-3 ${compactMode ? "px-4 py-2" : "px-5 py-4"}`}>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Search history</h2>
              <p className="text-xs text-gray-500">Recent keywords you fetched from GeM and how many bids are stored.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const { data } = await API.get("/history/searches");
                    setHistory(Array.isArray(data) ? data : []);
                  } catch {
                    // ignore for now; keep existing history
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 text-gray-700 bg-white hover:bg-gray-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!history.length) return;
                  if (!window.confirm("Clear all search history? This will permanently delete all stored bids.")) return;
                  try {
                    const { data } = await API.delete("/history/searches");
                    setHistory([]);
                    setBids([]);
                    setFetchKeyword("");
                    setKeyword("");
                    alert(data?.message || "History cleared.");
                  } catch (err) {
                    alert(err?.response?.data?.detail || err?.message || "Failed to clear history.");
                  }
                }}
                disabled={!history.length}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 text-red-700 bg-red-50 hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear history
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className={`w-full text-left ${compactMode ? "text-xs" : "text-sm"}`}>
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className={`font-semibold text-gray-700 ${compactMode ? "p-2" : "p-3"}`}>Keyword</th>
                  <th className={`font-semibold text-gray-700 ${compactMode ? "p-2" : "p-3"}`}>Total bids stored</th>
                  <th className={`font-semibold text-gray-700 ${compactMode ? "p-2" : "p-3"}`}>Last fetched at</th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={3} className={`text-center text-gray-500 ${compactMode ? "p-4 text-xs" : "p-8 text-sm"}`}>
                      No history yet. Fetch bids from GeM to see your recent searches here.
                    </td>
                  </tr>
                ) : (
                  history.map((h, idx) => (
                    <tr
                      key={`${h.keyword}-${idx}`}
                      className="border-b border-gray-100 hover:bg-primary-50/30 transition-colors cursor-pointer"
                      onClick={() => {
                        const kw = h.keyword === "(all bids)" ? "" : h.keyword;
                        setKeyword(kw);
                        setFetchKeyword(kw);
                        setActiveTab("bids");
                      }}
                    >
                      <td className={`text-gray-900 ${compactMode ? "p-2 text-xs" : "p-3 text-sm"}`}>{h.keyword}</td>
                      <td className={`text-gray-700 ${compactMode ? "p-2 text-xs" : "p-3 text-sm"}`}>{h.bids_total}</td>
                      <td className={`text-gray-600 whitespace-nowrap ${compactMode ? "p-2 text-xs" : "p-3 text-xs"}`}>
                        {formatDate(h.last_scraped_at, { dateTime: true })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

    </div>
  );
}
