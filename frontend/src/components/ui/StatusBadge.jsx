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

const statusLabels = {
  pending_review: "Pending Review",
  not_checked: "Not Checked",
  "pdf extracted": "PDF Extracted",
  pass: "Compliant",
  fail: "Non-Compliant",
  review: "Needs Review",
};

export default function StatusBadge({ status }) {
  const s = (status ?? "").toLowerCase().trim();
  const variant = statusVariant[s] ?? "default";
  const display = statusLabels[s] || status || "—";
  return <Badge variant={variant}>{display}</Badge>;
}
