import Card from "../components/ui/Card";

export default function Help() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">Help</h1>
      <p className="text-gray-500 mb-8">
        Documentation and support for the GeM Bid Aggregation Platform.
      </p>
      <Card className="max-w-2xl">
        <h2 className="text-lg font-medium text-gray-900 mb-3">Getting started</h2>
        <p className="text-sm text-gray-600 mb-4">
          Use the Dashboard to see active bids and alerts. Use Bids to search and filter
          tenders and view PDFs. Keywords help match relevant opportunities. Reports and
          Analytics will show aggregated data once connected to the backend.
        </p>
        <h2 className="text-lg font-medium text-gray-900 mb-3">Support</h2>
        <p className="text-sm text-gray-600">
          Contact your administrator for organization-specific access and support.
        </p>
      </Card>
    </div>
  );
}
