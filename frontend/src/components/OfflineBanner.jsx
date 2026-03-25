import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/**
 * Non-blocking banner when the browser reports offline (reliability / trust).
 */
export default function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  if (online) return null;

  return (
    <div
      className="shrink-0 flex items-center justify-center gap-2 px-4 py-2 bg-amber-600 text-white text-sm font-medium text-center z-[var(--z-toast)]"
      role="status"
      aria-live="polite"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
      You are offline. Actions that need the server will fail until connection returns.
    </div>
  );
}
