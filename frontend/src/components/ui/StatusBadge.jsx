import Badge from "./Badge";

const statusVariant = {
  open: "info",
  closed: "default",
  "in progress": "warning",
  won: "success",
  lost: "error",
};

export default function StatusBadge({ status }) {
  const s = (status ?? "").toLowerCase();
  const variant = statusVariant[s] ?? "default";
  return <Badge variant={variant}>{status ?? "—"}</Badge>;
}
