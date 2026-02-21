import { useState } from "react";
import Card from "../components/ui/Card";

export default function Keywords() {
  const [keyword, setKeyword] = useState("");

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">Keywords</h1>
      <p className="text-gray-500 mb-8">
        Manage keywords to match relevant GeM bids. Data will sync with FastAPI.
      </p>

      <Card className="max-w-xl">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Add keyword
        </label>
        <div className="flex gap-3">
          <input
            type="text"
            placeholder="e.g. Laptop, Software, Hardware"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="flex-1 border border-gray-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
          <button
            type="button"
            className="bg-primary-500 hover:bg-primary-700 text-white px-4 py-2 rounded-lg font-medium text-sm shrink-0"
          >
            Add Keyword
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-3">
          Keyword list will be loaded from the backend when connected.
        </p>
      </Card>
    </div>
  );
}
