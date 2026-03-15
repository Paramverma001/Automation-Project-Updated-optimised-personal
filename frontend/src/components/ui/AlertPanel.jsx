import { Bell, AlertTriangle, Info, CheckCircle2 } from "lucide-react";

const iconStyles = {
  error: { icon: Bell, color: "text-[#F44336]" },
  warning: { icon: AlertTriangle, color: "text-[#FF9800]" },
  info: { icon: Info, color: "text-[#2196F3]" },
  success: { icon: CheckCircle2, color: "text-[#4CAF50]" },
};

export default function AlertPanel({
  title,
  description,
  variant = "info",
  actionLabel,
  onAction,
  className = "",
}) {
  const { icon: Icon, color } = iconStyles[variant] ?? iconStyles.info;

  return (
    <div
      className={`flex gap-3 rounded-lg bg-white shadow-sm border border-[#E0E0E0] p-4 ${className}`}
      role="alert"
    >
      <div className="shrink-0">
        <Icon className={`h-6 w-6 ${color}`} />
      </div>
      <div className="min-w-0 flex-1">
        {title && (
          <p className="font-semibold text-sm text-[#212121]">{title}</p>
        )}
        {description && (
          <p className="text-sm text-[#616161] mt-0.5">{description}</p>
        )}
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="mt-3 px-4 py-2 rounded bg-[#616161] text-white text-sm font-medium hover:bg-[#616161]/90"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
