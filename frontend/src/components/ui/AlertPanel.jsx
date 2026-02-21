const variants = {
  error: "bg-red-50 border-red-200 text-red-800",
  warning: "bg-amber-50 border-amber-200 text-amber-800",
  info: "bg-blue-50 border-blue-200 text-blue-800",
  success: "bg-green-50 border-green-200 text-green-800",
};

export default function AlertPanel({
  title,
  description,
  variant = "info",
  className = "",
}) {
  return (
    <div
      className={`flex gap-3 p-4 rounded-lg border ${variants[variant]} ${className}`}
      role="alert"
    >
      <div
        className={`h-3 w-3 mt-0.5 rounded-full shrink-0 ${
          variant === "error"
            ? "bg-red-500"
            : variant === "warning"
              ? "bg-amber-500"
              : variant === "success"
                ? "bg-green-500"
                : "bg-blue-500"
        }`}
      />
      <div className="min-w-0">
        {title && (
          <p className="font-semibold text-sm">{title}</p>
        )}
        {description && (
          <p className="text-xs opacity-90 mt-0.5">{description}</p>
        )}
      </div>
    </div>
  );
}
