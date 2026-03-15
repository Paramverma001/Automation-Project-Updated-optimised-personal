import Badge from "./Badge";

const statusVariant = {
  open: "success",
  closed: "default",
  "in progress": "warning",
  active: "success",
  draft: "warning",
  submitted: "info",
  "pending review": "warning",
  "pending_review": "warning",
  "not_checked": "warning",
  pending: "warning",
  compliant: "success",
  completed: "success",
  eligible: "success",
  optional: "default",
  won: "success",
  lost: "error",
  approved: "success",
  reviewed: "success",
  analyzed: "info",
  "pdf extracted": "default",
  new: "warning",
  review: "warning",
  pass: "success",
  fail: "error",
};

// Soft pastel variants for bids table (pill-shaped badges)
const softVariant = {
  open: "soft-blue",
  closed: "soft-gray",
  "in progress": "soft-amber",
  active: "soft-green",
  draft: "soft-amber",
  submitted: "soft-blue",
  "pending review": "soft-amber",
  "pending_review": "soft-amber",
  "not_checked": "soft-amber",
  pending: "soft-amber",
  compliant: "soft-green",
  completed: "soft-green",
  eligible: "soft-green",
  optional: "soft-gray",
  won: "soft-green",
  lost: "soft-red",
  approved: "soft-green",
  reviewed: "soft-blue",
  analyzed: "soft-blue",
  "pdf extracted": "soft-blue",
  new: "soft-amber",
  review: "soft-amber",
  pass: "soft-green",
  fail: "soft-red",
};

const statusLabels = {
  pending_review: "Pending Review",
  not_checked: "Not Checked",
  "pdf extracted": "PDF Extracted",
  pass: "Compliant",
  fail: "Non-Compliant",
  review: "Needs Review",
  reviewed: "Reviewed",
};

export default function StatusBadge({ status, soft = false }) {
  const s = (status ?? "").toLowerCase().trim();
  const variant = soft ? (softVariant[s] ?? "soft-gray") : (statusVariant[s] ?? "default");
  const display = statusLabels[s] || status || "—";
  return <Badge variant={variant}>{display}</Badge>;
}
