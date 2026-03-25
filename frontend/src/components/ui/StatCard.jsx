import { TrendingUp, TrendingDown, ArrowRight } from "lucide-react";

/**
 * KPI card with optional right-side chart. chartSlotClassName sizes the viz (default fits expressive mini charts).
 */
export default function StatCard({ title, value, color, hint, trend, chart, chartSlotClassName }) {
  const trendUp = trend && (String(trend).startsWith("+") || String(trend).includes("↑"));
  const trendDown = trend && (String(trend).startsWith("-") || String(trend).includes("↓"));
  const trendFlat = trend && (String(trend).startsWith("→") || (String(trend).includes("0") && !trendUp && !trendDown));

  const slotClass = chartSlotClassName || "h-[80px] w-[104px]";

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200/90 px-4 py-4 sm:px-5 relative overflow-hidden transition-shadow duration-200 hover:shadow-md hover:border-gray-300/90">
      <div className={`absolute inset-x-0 top-0 h-1 ${color}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[#616161] text-sm font-medium leading-snug">{title}</p>
          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <h2 className="text-3xl font-bold text-[#212121] tracking-tight tabular-nums">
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
          {hint && <p className="text-xs text-[#9E9E9E] mt-1.5 leading-relaxed">{hint}</p>}
        </div>
        {chart && (
          <div
            className={`flex-shrink-0 rounded-xl bg-gradient-to-b from-gray-50/90 to-white border border-gray-100/80 p-1 shadow-inner ${slotClass}`}
          >
            {chart}
          </div>
        )}
      </div>
    </div>
  );
}
