import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  FolderOpen,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { getBidDocumentReadiness } from "../../services/bidService";

/**
 * Bid Documents tab: AI-derived document requirements vs user's tender vault.
 */
export default function BidDocumentCompatibilityPanel({ bidId, visible, refreshKey }) {
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!bidId || !visible) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    getBidDocumentReadiness(bidId)
      .then((res) => {
        if (!cancelled) setPayload(res?.data ?? null);
      })
      .catch((err) => {
        if (!cancelled) {
          const msg = err?.response?.data?.detail || err?.message || "Could not load document readiness";
          setError(typeof msg === "string" ? msg : "Could not load document readiness");
          setPayload(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bidId, visible, refreshKey]);

  if (!visible || !bidId) return null;

  const summary = payload?.summary;
  const items = payload?.items || [];
  const vaultCounts = payload?.vault_category_counts || {};

  return (
    <div className="border-2 border-violet-200 rounded-xl overflow-hidden bg-gradient-to-br from-violet-50/90 via-white to-indigo-50/40 shadow-sm">
      <div className="px-4 py-3 sm:px-5 sm:py-4 border-b border-violet-100 flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
          <Sparkles className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-gray-900">Document compatibility intelligence</h3>
          <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
            Inferred from this bid&apos;s AI analysis, compliance notes, and tender text—compared with files in your{" "}
            <Link to="/tender-documents" className="text-violet-700 font-medium hover:underline inline-flex items-center gap-0.5">
              tender document vault <ChevronRight className="h-3 w-3" />
            </Link>
            .
          </p>
        </div>
        {loading && (
          <span className="inline-flex items-center gap-1.5 text-xs text-violet-600">
            <Loader2 className="h-4 w-4 animate-spin" /> Analyzing…
          </span>
        )}
      </div>

      <div className="px-4 py-4 sm:px-5 sm:py-5 space-y-4">
        {error && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
        )}

        {!loading && payload && !payload.has_analysis && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-3 text-sm text-amber-900">
            <p className="font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {payload.message || "Run AI analysis first."}
            </p>
            <p className="text-xs text-amber-800/90 mt-2">
              After analysis, we scan requirements for phrases like GST, PAN, EMD, ISO, experience, and match them to your
              vault categories.
            </p>
          </div>
        )}

        {!loading && payload?.has_analysis && payload.message && items.length === 0 && (
          <p className="text-sm text-gray-600">{payload.message}</p>
        )}

        {!loading && payload?.has_analysis && items.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2 min-w-[140px]">
                <span className="text-2xl font-bold text-gray-900 tabular-nums">
                  {summary?.coverage_percent ?? 0}%
                </span>
                <span className="text-xs text-gray-500 leading-tight">
                  vault match
                  <br />
                  (detected types)
                </span>
              </div>
              <div className="flex-1 min-w-[200px] h-2 rounded-full bg-gray-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, summary?.coverage_percent ?? 0))}%` }}
                />
              </div>
              <div className="text-xs text-gray-600 space-y-0.5">
                <p>
                  <span className="font-semibold text-gray-800">{summary?.covered_count ?? 0}</span> of{" "}
                  <span className="font-semibold text-gray-800">{summary?.required_count ?? 0}</span> detected types in
                  vault
                </p>
                <p className="text-amber-700">
                  <span className="font-semibold">{summary?.missing_count ?? 0}</span> missing uploads
                </p>
              </div>
            </div>

            {payload.disclaimer && (
              <p className="text-xs text-gray-500 border-l-2 border-violet-200 pl-3">{payload.disclaimer}</p>
            )}

            <div className="rounded-lg border border-gray-200 bg-white/80 overflow-hidden">
              <div className="px-3 py-2 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-violet-600" />
                <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
                  Required for this bid (detected) vs your vault
                </span>
              </div>
              <ul className="divide-y divide-gray-100 max-h-[min(420px,55vh)] overflow-y-auto">
                {items.map((row) => (
                  <li key={row.category} className="px-3 py-3 sm:px-4 flex flex-col sm:flex-row sm:items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {row.status === "covered" ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" aria-hidden />
                        )}
                        <span className="text-sm font-semibold text-gray-900">{row.label}</span>
                        <span
                          className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${
                            row.status === "covered" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {row.status === "covered" ? "In vault" : "Upload needed"}
                        </span>
                        <span className="text-[10px] text-gray-400 uppercase">{row.confidence} signal</span>
                      </div>
                      {row.evidence && (
                        <p className="text-xs text-gray-600 mt-1.5 pl-6 leading-relaxed border-l-2 border-violet-100 ml-1">
                          {row.evidence}
                        </p>
                      )}
                      {row.signals_matched?.length > 0 && (
                        <p className="text-[11px] text-gray-500 mt-1 pl-6">
                          Matched: {row.signals_matched.join(", ")}
                        </p>
                      )}
                      {row.status === "covered" && row.vault_files?.length > 0 && (
                        <ul className="text-xs text-emerald-800 mt-2 pl-6 space-y-0.5">
                          {row.vault_files.map((f) => (
                            <li key={f.id} className="truncate">
                              ✓ {f.original_filename || f.id}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {row.status === "missing" && (
                      <Link
                        to="/tender-documents"
                        className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900 px-2 py-1 rounded-lg hover:bg-violet-50"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Add to vault
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        {!loading && payload && Object.keys(vaultCounts).length > 0 && (
          <div className="text-xs text-gray-500">
            <span className="font-medium text-gray-600">Vault summary:</span>{" "}
            {Object.entries(vaultCounts)
              .map(([k, n]) => `${k.replace(/_/g, " ")} (${n})`)
              .join(" · ")}
          </div>
        )}
      </div>
    </div>
  );
}
