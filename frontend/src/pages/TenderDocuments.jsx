import { useCallback, useEffect, useMemo, useState } from "react";
import { FileStack, Upload, Trash2, Download, Loader2, ChevronDown, ChevronUp, Info } from "lucide-react";
import * as tenderVaultService from "../services/tenderVaultService";
import { getApiErrorMessage } from "../utils/errorHandler";
import { usePreferences } from "../store/PreferencesContext";

function labelFor(checklist, categoryId) {
  const row = (checklist || []).find((c) => c.id === categoryId);
  return row?.label || categoryId?.replace(/_/g, " ") || "Other";
}

export default function TenderDocuments() {
  const { formatDate } = usePreferences();
  const [checklist, setChecklist] = useState([]);
  const [categories, setCategories] = useState([]);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState("");
  const [notes, setNotes] = useState("");
  const [guideOpen, setGuideOpen] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cRes, catRes, dRes] = await Promise.all([
        tenderVaultService.getTenderChecklist(),
        tenderVaultService.getTenderVaultCategoryKeys(),
        tenderVaultService.listTenderVaultDocuments(),
      ]);
      setChecklist(cRes?.categories || []);
      const vals = catRes?.values;
      setCategories(Array.isArray(vals) ? vals : []);
      setDocs(Array.isArray(dRes?.data) ? dRes.data : []);
      setCategory((c) => {
        if (c && vals?.includes(c)) return c;
        return vals?.[0] || "";
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load data"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const grouped = useMemo(() => {
    const m = new Map();
    for (const d of docs) {
      const k = d.category || "other";
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(d);
    }
    return m;
  }, [docs]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !category) return;
    setUploading(true);
    setMessage("");
    setError("");
    try {
      await tenderVaultService.uploadTenderVaultDocument(file, category, notes);
      setNotes("");
      setMessage("File uploaded.");
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, "Upload failed"));
    } finally {
      setUploading(false);
    }
  };

  const onDelete = async (id) => {
    if (!window.confirm("Remove this document from your vault?")) return;
    setError("");
    try {
      await tenderVaultService.deleteTenderVaultDocument(id);
      setMessage("Removed.");
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, "Delete failed"));
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-6 px-4 sm:px-6">
      <div className="flex items-start gap-3 mb-6">
        <div className="p-2.5 rounded-xl bg-primary-50 text-primary-600">
          <FileStack className="h-7 w-7" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Tender documents</h1>
          <p className="text-sm text-gray-600 mt-1 max-w-2xl">
            Store certificates and KYC files by category. When you apply to a bid, you attach copies from this vault
            only—nothing is uploaded ad hoc on the bid page.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden mb-6">
        <button
          type="button"
          onClick={() => setGuideOpen((o) => !o)}
          className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-gray-50"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
            <Info className="h-4 w-4 text-primary-500" />
            Typical documents for Indian e-tenders (indicative)
          </span>
          {guideOpen ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />}
        </button>
        {guideOpen && (
          <div className="px-5 pb-5 border-t border-gray-100">
            <ul className="mt-4 space-y-3 text-sm">
              {checklist.map((c) => (
                <li key={c.id} className="border-l-2 border-primary-200 pl-3">
                  <span className="font-medium text-gray-900">{c.label}</span>
                  {c.typical_formats ? (
                    <span className="text-gray-400 text-xs ml-2">({c.typical_formats})</span>
                  ) : null}
                  <p className="text-gray-600 text-xs mt-0.5">{c.description}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-5 sm:p-6 mb-8">
        <h2 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Upload className="h-4 w-4" />
          Upload from this device
        </h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 bg-white"
              disabled={loading || !categories.length}
            >
              {categories.map((v) => (
                <option key={v} value={v}>
                  {labelFor(checklist, v)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Notes (optional)</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value.slice(0, 500))}
              placeholder="e.g. FY 2023–24"
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="mt-4">
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 cursor-pointer disabled:opacity-50">
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? "Uploading…" : "Choose file"}
            <input type="file" className="hidden" disabled={uploading || loading || !category} onChange={onFile} />
          </label>
          <p className="text-xs text-gray-500 mt-2">PDF, images, Word, or Excel up to the server limit (typically 25 MB).</p>
        </div>
      </div>

      {error ? (
        <p className="mb-4 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
      ) : null}
      {message ? (
        <p className="mb-4 text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">{message}</p>
      ) : null}

      <h2 className="text-sm font-semibold text-gray-900 mb-3">Your vault (by category)</h2>
      {loading ? (
        <div className="flex items-center gap-2 text-gray-500 py-12 justify-center">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading…
        </div>
      ) : docs.length === 0 ? (
        <p className="text-sm text-gray-500 py-8 text-center border border-dashed border-gray-200 rounded-xl">
          No files yet. Upload using the form above.
        </p>
      ) : (
        <div className="space-y-6">
          {[...grouped.entries()]
            .sort(([a], [b]) => labelFor(checklist, a).localeCompare(labelFor(checklist, b)))
            .map(([cat, items]) => (
              <div key={cat} className="rounded-xl border border-gray-200 bg-white overflow-hidden">
                <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                  {labelFor(checklist, cat)}
                </div>
                <ul className="divide-y divide-gray-100">
                  {items.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-gray-900 truncate">{d.original_filename}</p>
                        <p className="text-xs text-gray-500">
                          {d.created_at ? formatDate(d.created_at) : ""}
                          {d.notes ? ` · ${d.notes}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => tenderVaultService.downloadVaultFile(d.storage_key, d.original_filename)}
                          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"
                          title="Download"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(d.id)}
                          className="p-2 rounded-lg text-red-600 hover:bg-red-50"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
