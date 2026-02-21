export default function StatCard({ title, value, color, hint }) {
  return (
    <div className="bg-white rounded-lg shadow p-5 relative overflow-hidden">
      {/* top color strip */}
      <div className={`absolute top-0 left-0 h-1 w-full ${color}`} />

      <p className="text-gray-500 text-sm">{title}</p>

      <div className="flex items-center justify-between mt-3">
        <h2 className="text-3xl font-bold">{value}</h2>

        {/* graph placeholder */}
        <div className="w-20 h-10 bg-gray-100 rounded flex items-center justify-center text-xs text-gray-400">
          chart
        </div>
      </div>

      {hint && <p className="text-xs text-gray-400 mt-2">{hint}</p>}
    </div>
  );
}
