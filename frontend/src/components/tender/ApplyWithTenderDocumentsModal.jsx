import { useCallback, useEffect, useMemo, useState } from "react";
import { X, FileCheck, FolderOpen, Loader2, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import * as tenderVaultService from "../../services/tenderVaultService";
import { useResponses } from "../../store/ResponseContext";
import { getApiErrorMessage } from "../../utils/errorHandler";

function categoryLabel(checklist, categoryId) {
  const row = (checklist || []).find((c) => c.id === categoryId);
  return row?.label || categoryId?.replace(/_/g, " ") || "Other";
}

/**
 * Apply to a bid: pick documents from the tender vault only; creates response with copies attached.
 */
export default function ApplyWithTenderDocumentsModal({ open, bidId, bidTitle, onClose, onSuccess }) {
  const { createResponse } = useResponses();
  const [checklist, setChecklist] = useState([]);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [showGuide, setShowGuide] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cRes, dRes] = await Promise.all([
        tenderVaultService.getTenderChecklist(),
        tenderVaultService.listTenderVaultDocuments(),
      ]);
      setChecklist(cRes?.categories || []);
      setDocs(Array.isArray(dRes?.data) ? dRes.data : []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load tender documents"));
      setChecklist([]);
      setDocs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && bidId) {
      load();
      setSelected(new Set());
    }
  }, [open, bidId, load]);

  const byCategory = useMemo(() => {
    const m = new Map();
    for (const d of docs) {
      const k = d.category || "other";
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(d);
    }
    return m;
  }, [docs]);

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!bidId) return;
    const ids = [...selected];
    if (ids.length === 0) {
      setError("Select at least one document from your tender vault. Upload documents under Profile → Tender documents first.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await createResponse(bidId, { vault_document_ids: ids, status: "draft", notes: "" });
      onSuccess?.();
      onClose?.();
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to create response"));
    } finally {
      setSubmitting(false);
    }
  };

  if (!open || !bidId) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/40"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col rounded-2xl border border-gray-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <FileCheck className="h-5 w-5 text-emerald-600 shrink-0" />
              Apply with tender documents
            </h2>
            <p className="text-sm text-gray-500 mt-1 line-clamp-2">
              {bidTitle ? `Bid: ${bidTitle}` : `Bid ID: ${bidId.slice(0, 12)}…`}
            </p>
            <p className="text-xs text-gray-500 mt-2">
              Submissions use copies from your vault only.{" "}
              <Link
                to="/tender-documents"
                className="text-primary-600 font-medium hover:underline inline-flex items-center gap-0.5"
                onClick={onClose}
              >
                Manage vault <ExternalLink className="h-3 w-3" />
              </Link>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <button
            type="button"
            onClick={() => setShowGuide((s) => !s)}
            className="text-xs font-medium text-primary-600 hover:text-primary-700"
          >
            {showGuide ? "Hide" : "Show"} typical document checklist (GeM / CPPP)
          </button>
          {showGuide && (
            <ul className="text-xs text-gray-600 space-y-2 border border-gray-100 rounded-xl p-3 bg-slate-50/80 max-h-40 overflow-y-auto">
              {checklist.map((c) => (
                <li key={c.id}>
                  <span className="font-medium text-gray-800">{c.label}</span>
                  {c.typical_formats ? (
                    <span className="text-gray-400"> · {c.typical_formats}</span>
                  ) : null}
                  {c.description ? <p className="text-gray-500 mt-0.5">{c.description}</p> : null}
                </li>
              ))}
            </ul>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-gray-500">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading your vault…
            </div>
          ) : docs.length === 0 ? (
            <div className="text-center py-10 px-4 rounded-xl border border-dashed border-gray-200 bg-gray-50">
              <FolderOpen className="h-10 w-10 text-gray-300 mx-auto mb-3" />
              <p className="text-sm text-gray-700 font-medium">No documents in your vault</p>
              <p className="text-xs text-gray-500 mt-1 mb-4">Upload categorized files before applying.</p>
              <Link
                to="/tender-documents"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700"
              >
                Open tender documents
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {[...byCategory.entries()]
                .sort(([a], [b]) => categoryLabel(checklist, a).localeCompare(categoryLabel(checklist, b)))
                .map(([cat, items]) => (
                  <div key={cat}>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                      {categoryLabel(checklist, cat)}
                    </p>
                    <ul className="space-y-2">
                      {items.map((d) => (
                        <li key={d.id}>
                          <label className="flex items-start gap-3 p-3 rounded-xl border border-gray-100 hover:border-primary-200 cursor-pointer bg-white">
                            <input
                              type="checkbox"
                              className="mt-1 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                              checked={selected.has(d.id)}
                              onChange={() => toggle(d.id)}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="text-sm font-medium text-gray-900 block truncate">
                                {d.original_filename || "Document"}
                              </span>
                              {d.notes ? (
                                <span className="text-xs text-gray-500 block mt-0.5">{d.notes}</span>
                              ) : null}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
          )}

          {error ? (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-100 bg-gray-50/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || loading || docs.length === 0}
            onClick={handleSubmit}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Create response & attach
          </button>
        </div>
      </div>
    </div>
  );
}
