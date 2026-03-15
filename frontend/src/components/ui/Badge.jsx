const variants = {
  default: "bg-[#E0E0E0] text-[#616161] rounded",
  success: "bg-[#4CAF50] text-white rounded",
  warning: "bg-[#FF9800] text-white rounded",
  error: "bg-[#F44336] text-white rounded",
  info: "bg-[#2196F3] text-white rounded",
  // Soft pastel variants for bids table (pill-shaped, light bg + darker text)
  "soft-blue": "bg-blue-100 text-blue-700 rounded-full",
  "soft-green": "bg-emerald-100 text-emerald-700 rounded-full",
  "soft-amber": "bg-amber-100 text-amber-700 rounded-full",
  "soft-gray": "bg-gray-100 text-gray-600 rounded-full",
  "soft-red": "bg-red-100 text-red-700 rounded-full",
};

export default function Badge({ children, variant = "default", className = "" }) {
  const isSoft = variant?.startsWith("soft-");
  return (
    <span
      className={`inline-flex items-center justify-center px-2.5 py-0.5 text-xs font-medium ${isSoft ? "whitespace-nowrap w-[7rem]" : ""} ${variants[variant] ?? variants.default} ${className}`}
    >
      {children}
    </span>
  );
}
