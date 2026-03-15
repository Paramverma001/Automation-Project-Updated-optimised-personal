/**
 * Help page content - FAQs, links, and information.
 * Edit this file to add or update help content.
 */

export const HELP_LINKS = [
  {
    id: "gem-portal",
    title: "GeM Portal",
    description: "Official Government e-Marketplace for tenders",
    url: "https://gem.gov.in",
    icon: "ExternalLink",
    external: true,
  },
  {
    id: "gem-buyer",
    title: "GeM Buyer Registration",
    description: "Register as a buyer on GeM",
    url: "https://gem.gov.in/buyer-registration",
    icon: "UserPlus",
    external: true,
  },
  {
    id: "gem-seller",
    title: "GeM Seller Registration",
    description: "Register as a seller on GeM",
    url: "https://gem.gov.in/seller-registration",
    icon: "Store",
    external: true,
  },
  {
    id: "gem-help",
    title: "GeM Help & Support",
    description: "Official GeM help center",
    url: "https://gem.gov.in/help",
    icon: "HelpCircle",
    external: true,
  },
];

export const FAQS = [
  {
    id: "what-is-gem",
    question: "What is GeM Bid Automation?",
    answer: "GeM Bid Automation is a platform that helps you discover, analyze, and respond to tenders from the Government e-Marketplace (GeM). It fetches bids from GeM, runs AI-powered analysis to extract requirements, and streamlines compliance checks, vendor quotes, and document generation for your responses.",
  },
  {
    id: "how-to-fetch-bids",
    question: "How do I fetch bids from GeM?",
    answer: "Go to All Bids, enter a keyword (e.g. laptop, pipe, server) in the search box, and click 'Fetch from GeM'. The platform will search GeM and store matching tenders. You can then filter, analyze, and create responses from the list.",
  },
  {
    id: "what-is-ai-analysis",
    question: "What does AI Analysis do?",
    answer: "AI Analysis extracts key requirements, eligibility criteria, and technical specifications from the bid document. It helps you quickly understand what the buyer needs and generates a compliance checklist. Run it from the bid detail view or the Analyze button in the bids table.",
  },
  {
    id: "how-to-create-response",
    question: "How do I create a response to a bid?",
    answer: "Open a bid (click View), then click 'Create Response' or use the Submit step in the Bid Workspace. You'll be taken to the Responses page where you complete Compliance, Technical, Financial, and Documents steps. Add vendor quotes, run compliance check, and generate documents before submission.",
  },
  {
    id: "what-is-compliance-check",
    question: "What is the compliance check?",
    answer: "The compliance check validates your organization's profile against the bid's eligibility requirements. It identifies deviations and notes what needs attention. Run it from the Responses page before generating technical or financial documents.",
  },
  {
    id: "how-to-export-documents",
    question: "How do I export documents?",
    answer: "From the bid detail view, use the Export menu to download DOCX, PDF, or Excel. From Responses, generate Technical Bid (DOCX) and Compliance Excel. Documents start as Draft; approve them when ready for submission.",
  },
  {
    id: "what-are-alert-keywords",
    question: "What are alert keywords?",
    answer: "In Settings > Notifications, you can add alert keywords (e.g. laptop, server). When new bids matching these keywords are fetched, you'll receive email alerts. Leave empty to get alerts for all new bids.",
  },
  {
    id: "how-to-set-default-org",
    question: "How do I set my default organization?",
    answer: "Go to Settings > Default Organization and select your organization from the dropdown. This organization will be used when creating new bids and responses. Create an organization first in Organizations if needed.",
  },
  {
    id: "what-if-analysis-fails",
    question: "What if AI analysis fails?",
    answer: "Ensure the bid has a PDF or extracted text. Analysis may fail for large documents or unsupported formats. Try again or contact support. You can still create a response manually without analysis.",
  },
  {
    id: "how-to-track-win-loss",
    question: "How do I track win/loss for responses?",
    answer: "Update the response status to Won or Lost from the Responses page after evaluation. This helps the Analytics dashboard show your win rate and performance over time.",
  },
  {
    id: "what-is-pending-review",
    question: "What does 'Pending review' mean?",
    answer: "It means an item needs your action: e.g. AI analysis results need review, or a document is in Draft and should be approved. Use the checklist and document list to see what's complete vs pending.",
  },
  {
    id: "how-to-get-support",
    question: "How do I get support?",
    answer: "Contact your organization administrator for access and platform-specific help. For GeM-related issues, visit the official GeM Help portal. Check the External Resources section for useful links.",
  },
  {
    id: "how-to-export-reports",
    question: "How do I export reports?",
    answer: "Go to Reports, enter an optional keyword to filter, set the limit (default 100 bids), and click Download. You'll get an Excel file with bid summaries including title, department, deadline, and status.",
  },
  {
    id: "what-is-analytics",
    question: "What does the Analytics page show?",
    answer: "Analytics displays your win/loss summary, response trends, and category insights. Update response status to Won or Lost to see accurate win rates. Use it to track performance over time.",
  },
  {
    id: "what-are-keywords",
    question: "What are Keywords used for?",
    answer: "Keywords are terms you've used to fetch bids from GeM. The Keywords/History section shows fetch history and bid counts per keyword. Use it to track what you've searched and re-fetch with the same keyword.",
  },
  {
    id: "can-i-edit-profile",
    question: "Can I edit my profile anytime?",
    answer: "Profile edits have a 48-hour cooldown to prevent frequent changes. If locked, you'll see when you can edit again. Avatar upload follows the same rule.",
  },
];

export const STATUS_GUIDE = [
  {
    title: "Bid statuses",
    subtitle: "Status of tenders in the system",
    items: [
      { key: "Open / Active", desc: "Bid is still open for submission; you can analyze, create a response, and export documents." },
      { key: "In Progress", desc: "Bid is being processed or you have started work on it." },
      { key: "Closed", desc: "Submission deadline has passed or the bid is no longer accepting responses." },
    ],
  },
  {
    title: "Analysis status",
    subtitle: "AI analysis state for a bid",
    items: [
      { key: "New", desc: "No AI analysis has been run yet." },
      { key: "Analyzed", desc: "AI has extracted requirements and compliance criteria." },
      { key: "Reviewed", desc: "You have reviewed and approved the analysis." },
    ],
  },
  {
    title: "Response statuses",
    subtitle: "Status of your bid responses",
    items: [
      { key: "Draft", desc: "Response is being prepared; add vendor quotes, run compliance, generate documents. Not yet submitted." },
      { key: "Submitted", desc: "Response has been submitted to the buyer." },
      { key: "Won / Lost", desc: "Outcome after evaluation (when tracked)." },
    ],
  },
  {
    title: "Document statuses",
    subtitle: "Generated documents (technical bid, compliance Excel)",
    items: [
      { key: "Draft", desc: "Document generated but not yet approved. You can still edit or regenerate." },
      { key: "Approved", desc: "Document reviewed and marked ready for submission." },
    ],
  },
];

export const GETTING_STARTED = [
  "Create or join an organization in Organizations.",
  "Set your default organization in Settings.",
  "Go to All Bids and fetch bids from GeM using a keyword.",
  "Run AI Analysis on bids to extract requirements.",
  "Create a response, add vendor quotes, run compliance check, and generate documents.",
  "Review and approve documents before submission.",
];
