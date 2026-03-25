import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileText,
  CheckCircle,
  Plus,
  Download,
  ChevronRight,
  DollarSign,
  AlertCircle,
  FileCheck,
  Pencil,
  User,
  ShieldCheck,
  ShoppingCart,
  ClipboardList,
  Sparkles,
  ChevronLeft,
  Save,
  Circle,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import Card from "../components/ui/Card";
import HelpTip from "../components/ui/HelpTip";
import { useResponses } from "../store/ResponseContext";
import { usePreferences } from "../store/PreferencesContext";
import * as tenderVaultService from "../services/tenderVaultService";

const STEPS = [
  { id: "compliance", label: "Compliance", icon: ShieldCheck },
  { id: "technical", label: "Technical", icon: FileText },
  { id: "financial", label: "Financial", icon: DollarSign },
  { id: "documents", label: "Documents", icon: FileCheck },
  { id: "review", label: "Review", icon: ClipboardList },
];

function StepperBar({ activeIdx, stepDone }) {
  return (
    <div className="flex items-center justify-between w-full">
      {STEPS.map((step, idx) => {
        const done = stepDone[idx];
        const active = idx === activeIdx;
        return (
          <div key={step.id} className="flex items-center flex-1 last:flex-initial">
            <div className="flex flex-col items-center">
              <span
                className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold transition-all ${
                  done
                    ? "bg-emerald-500 text-white"
                    : active
                    ? "bg-primary-500 text-white ring-4 ring-primary-100"
                    : "bg-gray-200 text-gray-500"
                }`}
              >
                {done ? <CheckCircle className="h-5 w-5" /> : idx + 1}
              </span>
              <span className={`mt-1.5 text-xs font-medium ${active ? "text-primary-700" : done ? "text-emerald-700" : "text-gray-500"}`}>
                Step {idx + 1}
              </span>
              <span className={`text-xs ${active ? "text-primary-600 font-medium" : "text-gray-500"}`}>{step.label}</span>
            </div>
            {idx < STEPS.length - 1 && (
              <div className={`flex-1 h-0.5 mx-2 mt-[-18px] ${done ? "bg-emerald-400" : "bg-gray-200"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function Responses() {
  const navigate = useNavigate();
  const {
    responses,
    currentResponse,
    vendorQuotes,
    complianceReport,
    responseDocuments,
    loading,
    error,
    fetchResponses,
    fetchResponseDetails,
    fetchVendorQuotes,
    fetchComplianceReport,
    fetchResponseDocuments,
    setDocumentStatus,
    addVendorQuote,
    clearCurrentResponse,
    checkCompliance,
    generateTechnicalBid,
    generateFinancialBid,
    generateComplianceExcel,
  } = useResponses();
  const { itemsPerPage } = usePreferences();

  const [selectedId, setSelectedId] = useState(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [addQuoteOpen, setAddQuoteOpen] = useState(false);
  const [quoteForm, setQuoteForm] = useState({ vendor_name: "", amount: "", currency: "INR", validity_days: "", notes: "" });

  const stepDone = currentResponse
    ? [
        !!complianceReport,
        !!currentResponse?.technical_bid_generated,
        !!currentResponse?.final_pricing || vendorQuotes.length >= 1,
        responseDocuments.length >= 1,
        false,
      ]
    : [false, false, false, false, false];

  const complianceItems = complianceReport
    ? [
        ...(complianceReport.eligibility_notes || []).map((n) => ({ label: typeof n === "string" ? n : String(n), status: "compliant" })),
        ...(complianceReport.deviations || []).map((d) => ({ label: typeof d === "string" ? d : String(d), status: "pending" })),
      ]
    : [
        { label: "Past Performance", status: "pending" },
        { label: "Turnover", status: "pending" },
        { label: "Certifications (ISO 9001 valid)", status: "pending" },
        { label: "OEM Authorization", status: "pending" },
      ];
  const complianceCompliant = complianceItems.filter((c) => c.status === "compliant").length;
  const compliancePct = complianceItems.length ? Math.round((complianceCompliant / complianceItems.length) * 100) : 0;

  const aiSuggestions = [];
  if (selectedId && currentResponse) {
    const allDone = stepDone.slice(0, 4).every(Boolean);
    if (allDone) {
      aiSuggestions.push({ text: "Response looks complete. Review and submit when ready.", confidence: 95 });
    } else {
      if (!complianceReport) aiSuggestions.push({ text: "Run compliance check before submission.", confidence: 92 });
      if (vendorQuotes.length < 2) aiSuggestions.push({ text: "Add at least 2 vendor quotes for better comparison.", confidence: 85 });
      if (responseDocuments.length === 0) aiSuggestions.push({ text: "Generate compliance Excel for your records.", confidence: 88 });
      if (complianceReport && vendorQuotes.length >= 1 && responseDocuments.length >= 1) aiSuggestions.push({ text: "Review documents and approve before final submit.", confidence: 90 });
    }
  }

  useEffect(() => { fetchResponses({ limit: itemsPerPage }); }, [fetchResponses, itemsPerPage]);

  useEffect(() => {
    if (selectedId) {
      fetchResponseDetails(selectedId).then(() => {
        fetchVendorQuotes(selectedId);
        fetchComplianceReport(selectedId);
        fetchResponseDocuments(selectedId);
      });
      setActiveStepIdx(0);
    } else { clearCurrentResponse(); }
  }, [selectedId, fetchResponseDetails, fetchVendorQuotes, fetchComplianceReport, fetchResponseDocuments, clearCurrentResponse]);

  const handleAddQuote = async (e) => {
    e.preventDefault();
    if (!selectedId) return;
    const payload = {
      vendor_name: quoteForm.vendor_name,
      amount: quoteForm.amount ? parseFloat(quoteForm.amount) : null,
      currency: quoteForm.currency,
      validity_days: quoteForm.validity_days ? parseInt(quoteForm.validity_days, 10) : null,
      notes: quoteForm.notes,
    };
    try {
      await addVendorQuote(selectedId, payload);
      setQuoteForm({ vendor_name: "", amount: "", currency: "INR", validity_days: "", notes: "" });
      setAddQuoteOpen(false);
    } catch (_) {}
  };

  const handleGenerateTechnical = async () => {
    if (!selectedId) return;
    try {
      const res = await generateTechnicalBid(selectedId);
      if (res?.url) window.open(res.url, "_blank");
    } catch (_) {}
  };

  const handleGenerateFinancial = async () => { if (selectedId) try { await generateFinancialBid(selectedId); } catch (_) {} };
  const handleGenerateComplianceExcel = async () => { if (selectedId) try { await generateComplianceExcel(selectedId); } catch (_) {} };
  const handleCheckCompliance = async () => { if (selectedId) await checkCompliance(selectedId); };

  const renderStepContent = () => {
    const step = STEPS[activeStepIdx];

    if (step.id === "compliance") {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary-500" /> Compliance Check
            </h3>
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Overall compliance</span>
                <span className="text-sm font-semibold text-gray-900">{compliancePct}%</span>
              </div>
              <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${compliancePct}%` }} />
              </div>
            </div>
            <ul className="space-y-3">
              {complianceItems.map((item, i) => (
                <li key={i} className="flex items-center gap-2.5">
                  {item.status === "compliant" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="h-4 w-4 text-amber-500 shrink-0" />
                  )}
                  <span className="text-sm text-gray-800 flex-1">{item.label}</span>
                  <span className={`text-xs font-semibold uppercase ${item.status === "compliant" ? "text-emerald-600" : "text-amber-600"}`}>
                    {item.status === "compliant" ? "Compliant" : "Pending"}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-gray-500 mt-4 flex items-center gap-1">
              Overall <span className="font-bold text-emerald-700">{compliancePct}% Compliant</span>
            </p>
            <button type="button" onClick={handleCheckCompliance} className="mt-3 px-4 py-2 text-sm bg-primary-500 text-white rounded-lg hover:bg-primary-600 w-full">
              {complianceReport ? "Re-check compliance" : "Check compliance"}
            </button>
          </Card>
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary-500" /> Technical Compliance
            </h3>
            <p className="text-sm text-gray-500 mb-4">Technical specifications extracted from bid analysis. Values will be populated after AI analysis.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-2 font-medium text-gray-700">Specification</th>
                    <th className="text-left py-2 font-medium text-gray-700">Required</th>
                    <th className="text-left py-2 font-medium text-gray-700">Offered</th>
                    <th className="text-center py-2 font-medium text-gray-700">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { spec: "GST Registration", required: "Valid", offered: "Valid" },
                    { spec: "PAN Card", required: "Required", offered: "Provided" },
                    { spec: "Quality Cert", required: "ISO 9001", offered: "ISO 9001" },
                    { spec: "Past Performance", required: "3 orders", offered: complianceReport ? "Verified" : "—" },
                  ].map((row, i) => (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="py-2.5 text-gray-900">{row.spec}</td>
                      <td className="py-2.5 text-gray-600">{row.required}</td>
                      <td className="py-2.5 text-gray-700 font-medium">{row.offered}</td>
                      <td className="py-2.5 text-center">
                        {row.offered !== "—" ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 mx-auto" />
                        ) : (
                          <Circle className="h-4 w-4 text-gray-300 mx-auto" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={handleGenerateTechnical} className="mt-4 w-full px-4 py-2.5 text-sm bg-primary-500 text-white rounded-lg hover:bg-primary-600 flex items-center justify-center gap-2">
              <Sparkles className="h-4 w-4" /> Generate Technical Bid using AI
            </button>
          </Card>
        </div>
      );
    }

    if (step.id === "technical") {
      return (
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Technical Bid</h3>
          <p className="text-sm text-gray-500 mb-4">
            Generate a technical bid document from the bid requirements and your organization profile.
          </p>
          <button type="button" onClick={handleGenerateTechnical} className="px-5 py-2.5 bg-primary-500 text-white rounded-lg hover:bg-primary-600 text-sm font-medium flex items-center gap-2">
            <Download className="h-4 w-4" /> Generate Technical Bid (DOCX)
          </button>
          {currentResponse?.technical_bid_generated && (
            <p className="mt-3 text-sm text-emerald-700 flex items-center gap-2"><CheckCircle className="h-4 w-4" /> Technical bid generated.</p>
          )}
        </Card>
      );
    }

    if (step.id === "financial") {
      return (
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Vendor Quote Matrix</h3>
              <button type="button" onClick={() => setAddQuoteOpen(true)} className="flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700 font-medium">
                <Plus className="h-4 w-4" /> Add quote
              </button>
            </div>
            {vendorQuotes.length === 0 ? (
              <p className="text-gray-500 text-sm py-4">No vendor quotes yet. Add one to compare.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-2 font-medium text-gray-700">Vendor</th>
                      <th className="text-right py-2 font-medium text-gray-700">Amount</th>
                      <th className="text-left py-2 font-medium text-gray-700">Currency</th>
                      <th className="text-left py-2 font-medium text-gray-700">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendorQuotes.map((q) => (
                      <tr key={q.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-2.5 font-medium text-gray-900">{q.vendor_name || "-"}</td>
                        <td className="text-right py-2.5">{q.amount != null ? `₹${Number(q.amount).toLocaleString()}` : "-"}</td>
                        <td className="py-2.5">{q.currency || "INR"}</td>
                        <td className="py-2.5 truncate max-w-[150px] text-gray-600">{q.notes || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Financial Bid</h3>
            <p className="text-sm text-gray-500 mb-4">Generate a financial bid from your vendor quotes and pricing.</p>
            <button type="button" onClick={handleGenerateFinancial} className="px-5 py-2.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm font-medium flex items-center gap-2">
              <DollarSign className="h-4 w-4" /> Generate Financial Bid
            </button>
          </Card>
        </div>
      );
    }

    if (step.id === "documents") {
      return (
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <FileCheck className="h-5 w-5 text-primary-500" /> Documents
          </h3>
          <p className="text-xs text-gray-500 mb-4">Generate and manage documents for this response.</p>
          <div className="flex flex-wrap gap-2 mb-6">
            <button type="button" onClick={handleGenerateTechnical} className="flex items-center gap-2 px-4 py-2 text-sm bg-primary-500 text-white rounded-lg hover:bg-primary-600">
              <Download className="h-4 w-4" /> Technical bid (DOCX)
            </button>
            <button type="button" onClick={handleGenerateFinancial} className="flex items-center gap-2 px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200">
              <DollarSign className="h-4 w-4" /> Financial bid
            </button>
            <button type="button" onClick={handleGenerateComplianceExcel} className="flex items-center gap-2 px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200">
              <CheckCircle className="h-4 w-4" /> Compliance Excel
            </button>
          </div>
          {responseDocuments.length === 0 ? (
            <p className="text-gray-500 text-sm">No documents yet. Generate one above.</p>
          ) : (
            <ul className="space-y-2">
              {responseDocuments.map((doc, idx) => {
                const status = doc.doc_status || "draft";
                const label = doc.type || doc.doc_type || doc.path || doc.filename || `Document ${idx + 1}`;
                const subLabel = (doc.path || doc.filename) && doc.path !== label && doc.filename !== label ? (doc.path || doc.filename) : null;
                return (
                  <li key={idx} className="flex items-center justify-between gap-2 py-2.5 px-4 rounded-lg bg-gray-50 border border-gray-100">
                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-medium text-gray-900 truncate block">{label}</span>
                      {subLabel && <span className="text-xs text-gray-500 truncate block">{subLabel}</span>}
                    </div>
                    <span className={`shrink-0 px-2 py-0.5 rounded text-xs font-medium capitalize ${status === "approved" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                      {status}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" title="Edit (coming soon)" disabled className="p-1.5 rounded text-gray-400 cursor-not-allowed" aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                      {status === "draft" ? (
                        <button type="button" onClick={async () => { try { await setDocumentStatus(selectedId, idx, "approved"); } catch (_) {} }} className="px-2 py-1 text-xs font-medium rounded bg-emerald-600 text-white hover:bg-emerald-700">Approve</button>
                      ) : (
                        <button type="button" onClick={async () => { try { await setDocumentStatus(selectedId, idx, "draft"); } catch (_) {} }} className="px-2 py-1 text-xs font-medium rounded bg-gray-200 text-gray-700 hover:bg-gray-300">Set draft</button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      );
    }

    if (step.id === "review") {
      const allDone = stepDone.slice(0, 4).every(Boolean);
      return (
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-primary-500" /> Review &amp; Submit
          </h3>
          <div className="space-y-3 mb-6">
            {STEPS.slice(0, 4).map((s, i) => (
              <div key={s.id} className="flex items-center gap-3">
                {stepDone[i] ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Circle className="h-5 w-5 text-gray-300" />}
                <span className={`text-sm font-medium ${stepDone[i] ? "text-gray-900" : "text-gray-500"}`}>{s.label}</span>
                <span className={`text-xs font-semibold ml-auto ${stepDone[i] ? "text-emerald-600" : "text-amber-600"}`}>{stepDone[i] ? "Complete" : "Incomplete"}</span>
              </div>
            ))}
          </div>
          {allDone ? (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
              <p className="text-sm text-emerald-800 font-medium flex items-center gap-2"><CheckCircle className="h-4 w-4" /> Response looks complete. Review documents and submit when ready.</p>
            </div>
          ) : (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <p className="text-sm text-amber-800">Complete all steps above before submitting your response.</p>
            </div>
          )}
        </Card>
      );
    }

    return null;
  };

  return (
    <div className="space-y-6">
      <div className="pb-2">
        <h1 className="text-2xl font-bold text-gray-900">Bid Responses</h1>
        <p className="text-gray-500 text-sm mt-1">Manage responses, vendor quote matrix, and compliance documents</p>
      </div>
      <HelpTip message="Complete each step: Compliance, Technical, Financial, Documents. Add vendor quotes for better comparison before submission." id="responses-tip" />

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <p className="text-red-700">{error}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1">
          <Card className="p-4">
            <h2 className="font-semibold text-gray-900 mb-3 pb-2 border-b border-gray-100">All Responses</h2>
            {loading && !currentResponse ? (
              <p className="text-sm text-gray-500">Loading...</p>
            ) : (
              <ul className="space-y-1">
                {responses.length === 0 ? (
                  <li className="text-sm text-gray-500">No responses yet. Create one from a bid.</li>
                ) : (
                  responses.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(r.id)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm flex items-center justify-between ${selectedId === r.id ? "bg-primary-50 text-primary-700 font-medium" : "hover:bg-gray-50"}`}
                      >
                        <span className="truncate">Bid {r.bid_id?.slice(0, 8)}…</span>
                        <ChevronRight className="h-4 w-4 shrink-0 ml-1" />
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
            <p className="text-xs text-gray-400 mt-2">Create a response from the Bids page.</p>
          </Card>
        </div>

        <div className="lg:col-span-3">
          {selectedId && currentResponse ? (
            <div className="space-y-5">
              {/* Title */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Create Bid Response – {currentResponse.bid_id?.slice(0, 16)}
                  </h2>
                </div>
                <span className="px-3 py-1 rounded-lg text-xs font-medium bg-gray-100 text-gray-700 capitalize">{currentResponse.status}</span>
              </div>

              {Array.isArray(currentResponse.tender_attachments) &&
                currentResponse.tender_attachments.length > 0 && (
                  <Card className="p-4">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Tender application attachments</h3>
                    <p className="text-xs text-gray-500 mb-3">
                      Copies stored when you applied from your tender document vault.
                    </p>
                    <ul className="space-y-2">
                      {currentResponse.tender_attachments.map((a, i) => (
                        <li
                          key={`${a.response_attachment_path || i}-${i}`}
                          className="flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="text-gray-700 truncate min-w-0">
                            {a.original_filename || "File"}
                            {a.category ? (
                              <span className="text-gray-400 text-xs ml-1">({a.category})</span>
                            ) : null}
                          </span>
                          {a.response_attachment_path ? (
                            <button
                              type="button"
                              onClick={() =>
                                tenderVaultService.downloadResponseTenderAttachment(
                                  a.response_attachment_path,
                                  a.original_filename
                                )
                              }
                              className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}

              {/* Stepper */}
              <Card className="p-5">
                <StepperBar activeIdx={activeStepIdx} stepDone={stepDone} />
              </Card>

              {/* Step content + AI panel */}
              <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
                <div className="xl:col-span-3">
                  {renderStepContent()}
                </div>
                <div className="xl:col-span-1">
                  <Card className="p-4 xl:sticky xl:top-20">
                    <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-amber-500" /> AI Suggestions
                    </h3>
                    {aiSuggestions.length === 0 ? (
                      <p className="text-sm text-gray-500">Select a response to see suggestions.</p>
                    ) : (
                      <ul className="space-y-2">
                        {aiSuggestions.map((s, i) => (
                          <li key={i} className="text-sm text-gray-700 flex items-start gap-2">
                            <span className="text-amber-500 mt-0.5">•</span>
                            <span>{s.text}{s.confidence != null && <span className="text-gray-400 ml-1">({s.confidence}%)</span>}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                </div>
              </div>

              {/* Navigation: Previous / Save Draft / Next */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                  disabled={activeStepIdx === 0}
                  className="inline-flex items-center gap-2 px-5 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </button>
                <div className="flex items-center gap-3">
                  <button type="button" className="inline-flex items-center gap-2 px-5 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50">
                    <Save className="h-4 w-4" /> Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
                    disabled={activeStepIdx === STEPS.length - 1}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-500 text-white rounded-lg text-sm font-medium hover:bg-primary-600 disabled:opacity-50"
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <Card className="p-8 text-center text-gray-500">
              <FileText className="h-12 w-12 mx-auto mb-2 text-gray-300" />
              <p>Select a response from the list or create one from a bid.</p>
              <button type="button" onClick={() => navigate("/bids")} className="mt-3 text-primary-600 hover:text-primary-700 text-sm font-medium">Go to Bids →</button>
            </Card>
          )}
        </div>
      </div>

      {addQuoteOpen && (
        <>
          <div className="fixed inset-0 bg-black/30 z-[60]" aria-hidden onClick={() => setAddQuoteOpen(false)} />
          <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white rounded-xl shadow-xl z-[70] p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Add vendor quote</h3>
            <form onSubmit={handleAddQuote} className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Vendor name</label>
                <input type="text" value={quoteForm.vendor_name} onChange={(e) => setQuoteForm((f) => ({ ...f, vendor_name: e.target.value }))} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="Vendor name" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Amount</label>
                <input type="number" step="any" value={quoteForm.amount} onChange={(e) => setQuoteForm((f) => ({ ...f, amount: e.target.value }))} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="0" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
                <select value={quoteForm.currency} onChange={(e) => setQuoteForm((f) => ({ ...f, currency: e.target.value }))} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                  <option value="INR">INR</option><option value="USD">USD</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <input type="text" value={quoteForm.notes} onChange={(e) => setQuoteForm((f) => ({ ...f, notes: e.target.value }))} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="Optional" />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setAddQuoteOpen(false)} className="flex-1 px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-2 text-sm bg-primary-500 text-white rounded-lg hover:bg-primary-600">Add quote</button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
