import { useState } from "react";
import { Lightbulb, X } from "lucide-react";
import { usePreferences } from "../../store/PreferencesContext";

/**
 * Contextual help tip. Only renders when show_help_tips is enabled in settings.
 * @param {string} message - Tip text
 * @param {string} [id] - Unique id to remember dismissal (stored in localStorage)
 * @param {string} [className] - Additional classes
 */
export default function HelpTip({ message, id, className = "" }) {
  const { showHelpTips } = usePreferences();
  const [dismissed, setDismissed] = useState(() => {
    if (!id) return false;
    try {
      return localStorage.getItem(`help_tip_dismissed_${id}`) === "1";
    } catch {
      return false;
    }
  });

  const handleDismiss = () => {
    setDismissed(true);
    if (id) {
      try {
        localStorage.setItem(`help_tip_dismissed_${id}`, "1");
      } catch {}
    }
  };

  if (!showHelpTips || !message || dismissed) return null;

  return (
    <div
      className={`flex items-start gap-3 p-3 rounded-lg bg-primary-50 border border-primary-100 text-sm text-primary-800 ${className}`}
      role="status"
    >
      <Lightbulb className="h-4 w-4 text-primary-600 shrink-0 mt-0.5" />
      <p className="flex-1 min-w-0">{message}</p>
      <button
        type="button"
        onClick={handleDismiss}
        className="shrink-0 p-1 rounded hover:bg-primary-100 text-primary-600"
        aria-label="Dismiss tip"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
