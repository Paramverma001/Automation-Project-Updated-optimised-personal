import { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import Card from "../components/ui/Card";
import { downloadSummaryReport } from "../services/reportService";

export default function Reports() {
  const [keyword, setKeyword] = useState("");
  const [limit, setLimit] = useState(100);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  const handleDownload = async () => {
    setDownloading(true);
    setError("");
    try {
      const res = await downloadSummaryReport({ keyword: keyword.trim() || undefined, limit });
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data]);
      const contentDisposition = res.headers?.["content-disposition"];
      let filename = "bid_summary_report.xlsx";
      if (contentDisposition) {
        const match = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(contentDisposition);
        if (match?.[1]) {
          filename = match[1].replace(/['"]/g, "");
        }
      }
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      let msg = "Report download failed";
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          msg = parsed.detail || msg;
        } catch {
          // keep default
        }
      } else if (err?.response?.data?.detail) {
        msg = err.response.data.detail;
      }
      setError(msg);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">Reports</h1>
      <p className="text-gray-500 mb-8">
        Generate and download bid summary reports in Excel format.
      </p>

      <Card className="max-w-xl">
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Keyword filter (optional)
            </label>
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="e.g. laptop, computer"
              className="w-full border border-gray-200 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Max bids to include
            </label>
            <select
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="w-full border border-gray-200 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            >
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
              <option value={500}>500</option>
            </select>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary-500 text-white rounded-lg font-medium hover:bg-primary-600 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            <Download className="h-5 w-5" />
            {downloading ? "Generating..." : "Download Excel Report"}
          </button>
        </div>
      </Card>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-green-100 rounded-lg">
              <FileSpreadsheet className="h-8 w-8 text-green-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 mb-1">Bid Summary Report</h3>
              <p className="text-sm text-gray-500">
                Excel file with all bids: Bid ID, Title, Value, Deadline, Status, Analyzed.
                Filter by keyword to narrow results.
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
