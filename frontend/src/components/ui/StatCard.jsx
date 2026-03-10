export default function StatCard({ title, value, color, hint }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 relative overflow-hidden transition-all hover:shadow-md hover:border-gray-200">
      <div className={`absolute top-0 left-0 right-0 h-1 ${color}`} />
      <p className="text-gray-500 text-sm font-medium">{title}</p>
      <div className="mt-3 flex items-baseline gap-2">
        <h2 className="text-3xl font-bold text-gray-900 tracking-tight">{value}</h2>
      </div>
      {hint && <p className="text-xs text-gray-400 mt-2">{hint}</p>}
    </div>
  );
}
