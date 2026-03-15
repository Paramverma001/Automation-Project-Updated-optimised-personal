const variants = {
  default: "bg-[#E0E0E0] text-[#616161]",
  success: "bg-[#4CAF50] text-white",
  warning: "bg-[#FF9800] text-white",
  error: "bg-[#F44336] text-white",
  info: "bg-[#2196F3] text-white",
};

export default function Badge({ children, variant = "default", className = "" }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium ${variants[variant] ?? variants.default} ${className}`}
    >
      {children}
    </span>
  );
}
