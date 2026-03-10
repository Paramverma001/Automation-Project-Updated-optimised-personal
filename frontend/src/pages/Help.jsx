import Card from "../components/ui/Card";

export default function Help() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">Help</h1>
      <p className="text-gray-500 mb-8">
        Documentation and support for the GeM Bid Automation platform.
      </p>

      <Card className="max-w-2xl mb-6">
        <h2 className="text-lg font-medium text-gray-900 mb-3">Getting started</h2>
        <p className="text-sm text-gray-600 mb-4">
          Use the Dashboard to see active bids, responses in progress, deadlines, and win rate. Use Bids to search and filter tenders, view details in tabs (Overview, Requirements, Documents, Pricing), and run AI analysis. Responses hold your vendor quotes and generated documents (technical bid, compliance Excel) with draft/approved status.
        </p>
        <h2 className="text-lg font-medium text-gray-900 mb-3">Support</h2>
        <p className="text-sm text-gray-600">
          Contact your administrator for organization-specific access and support.
        </p>
      </Card>

      <Card className="max-w-2xl">
        <h2 className="text-lg font-medium text-gray-900 mb-3">Status guide</h2>
        <p className="text-sm text-gray-600 mb-4">
          How bid, response, and document statuses work so you can track progress and what needs review.
        </p>

        <h3 className="text-sm font-semibold text-gray-800 mb-2">Bid statuses (Bids list)</h3>
        <ul className="text-sm text-gray-600 space-y-1 mb-4 list-disc list-inside">
          <li><strong>Open / Active</strong> – Bid is still open for submission; you can analyze, create a response, and export documents.</li>
          <li><strong>In Progress</strong> – Bid is being processed or you have started work on it.</li>
          <li><strong>Closed</strong> – Submission deadline has passed or the bid is no longer accepting responses.</li>
        </ul>

        <h3 className="text-sm font-semibold text-gray-800 mb-2">Response statuses (Responses page)</h3>
        <ul className="text-sm text-gray-600 space-y-1 mb-4 list-disc list-inside">
          <li><strong>Draft</strong> – Response is being prepared; you can add vendor quotes, run compliance, and generate documents. Not yet submitted.</li>
          <li><strong>Submitted</strong> – Response has been submitted to the buyer.</li>
          <li><strong>Won / Lost</strong> – Outcome after evaluation (when tracked).</li>
        </ul>

        <h3 className="text-sm font-semibold text-gray-800 mb-2">Document statuses (generated documents)</h3>
        <ul className="text-sm text-gray-600 space-y-1 mb-4 list-disc list-inside">
          <li><strong>Draft</strong> – Document has been generated (e.g. technical bid DOCX, compliance Excel) but not yet approved for submission. You can still edit or regenerate.</li>
          <li><strong>Approved</strong> – Document has been reviewed and marked ready; use this when the content is final for this response.</li>
        </ul>

        <h3 className="text-sm font-semibold text-gray-800 mb-2">Pending review</h3>
        <p className="text-sm text-gray-600">
          “Pending review” or “Pending” usually means an item needs your action: e.g. a compliance check that has not been run, or a document still in Draft that should be reviewed and approved. Use the checklist and document list on the bid and response views to see what is completed vs pending.
        </p>
      </Card>
    </div>
  );
}
