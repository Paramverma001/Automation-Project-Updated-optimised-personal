import { TrendingUp, TrendingDown, ArrowRight } from "lucide-react";

export default function StatCard({ title, value, color, hint, trend, chart }) {
  const trendUp = trend && (String(trend).startsWith("+") || String(trend).includes("↑"));
  const trendDown = trend && (String(trend).startsWith("-") || String(trend).includes("↓"));
  const trendFlat = trend && (String(trend).startsWith("→") || (String(trend).includes("0") && !trendUp && !trendDown));

  return (
    <div className="bg-white rounded-lg shadow-sm border border-[#E0E0E0] px-5 py-4 relative overflow-hidden">
      <div className={`absolute inset-x-0 top-0 h-1 ${color}`} />
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[#616161] text-sm font-medium">{title}</p>
          <div className="mt-2 flex items-baseline gap-2">
            <h2 className="text-3xl font-bold text-[#212121] tracking-tight">
              {value}
            </h2>
            {trend && (
              <span
                className={`flex items-center gap-0.5 text-sm font-medium ${
                  trendUp ? "text-[#4CAF50]" : trendDown ? "text-[#F44336]" : "text-[#9E9E9E]"
                }`}
              >
                {trendUp && <TrendingUp className="h-4 w-4" />}
                {trendDown && <TrendingDown className="h-4 w-4" />}
                {trendFlat && <ArrowRight className="h-4 w-4" />}
                {trend}
              </span>
            )}
          </div>
          {hint && <p className="text-xs text-[#9E9E9E] mt-1">{hint}</p>}
        </div>
        {chart && (
          <div className="h-14 w-20 flex-shrink-0">
            {chart}
          </div>
        )}
      </div>
    </div>
  );
}
