import { useState, useEffect } from "react";
import { Clock } from "lucide-react";

/**
 * Shows countdown to a bid deadline. Updates every second.
 * Use for bid detail header so vendors see time left at a glance.
 */
export default function DeadlineTimer({ deadline, compact = false, className = "" }) {
  const [left, setLeft] = useState(null);

  useEffect(() => {
    if (!deadline) {
      setLeft(null);
      return;
    }
    const parse = () => {
      const end = new Date(deadline);
      if (Number.isNaN(end.getTime())) return null;
      const now = new Date();
      const ms = end - now;
      if (ms < 0) return { overdue: true, ms: Math.abs(ms) };
      return { overdue: false, ms };
    };

    const update = () => setLeft(parse());
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [deadline]);

  if (left === null) return null;

  if (left.overdue) {
    const days = Math.floor(left.ms / (24 * 60 * 60 * 1000));
    const label = days >= 1 ? `Overdue by ${days} day(s)` : "Overdue";
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium bg-red-100 text-red-800 ${className}`}>
        <Clock className="h-4 w-4 shrink-0" />
        {compact ? "Overdue" : label}
      </span>
    );
  }

  const totalSec = Math.floor(left.ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const parts = [];
  if (days > 0) parts.push(`${days} Day${days !== 1 ? "s" : ""}`);
  parts.push(`${String(hours).padStart(2, "0")} Hrs`);
  parts.push(`${String(mins).padStart(2, "0")} Mins`);
  if (days === 0) parts.push(`${String(secs).padStart(2, "0")} Secs`);

  const label = compact ? (days > 0 ? `${days}d ${hours}h` : `${hours}h ${mins}m`) : `Deadline in: ${parts.join(" ")}`;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium bg-primary-100 text-primary-800 ${className}`}>
      <Clock className="h-4 w-4 shrink-0" />
      {label}
    </span>
  );
}
