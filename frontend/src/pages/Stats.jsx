export default function Stats() {
  return (
    <div>
      <h1 className="text-3xl font-semibold mb-8">Analytics & Stats</h1>

      <div className="grid grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded shadow">
          <p className="text-gray-500">Bids matched today</p>
          <h2 className="text-3xl font-bold mt-2">56</h2>
        </div>

        <div className="bg-white p-6 rounded shadow">
          <p className="text-gray-500">Keywords hit</p>
          <h2 className="text-3xl font-bold mt-2">18</h2>
        </div>

        <div className="bg-white p-6 rounded shadow">
          <p className="text-gray-500">PDFs downloaded</p>
          <h2 className="text-3xl font-bold mt-2">240</h2>
        </div>
      </div>
    </div>
  );
}
