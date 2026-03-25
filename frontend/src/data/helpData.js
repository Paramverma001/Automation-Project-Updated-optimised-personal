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

/**
 * In-app destinations for common workflows (tender vault, org, responses).
 * Shown on the Help page under “Quick links”.
 */
export const HELP_APP_LINKS = [
  {
    id: "tender-documents",
    title: "Tender documents",
    description: "Upload GST, PAN, registrations, and other files by category before you apply to a bid.",
    path: "/tender-documents",
    icon: "FolderOpen",
  },
  {
    id: "all-bids",
    title: "All Bids",
    description: "Fetch tenders from GeM, run analysis, and open a bid to start your response.",
    path: "/bids",
    icon: "FileText",
  },
  {
    id: "responses",
    title: "Responses",
    description: "Complete compliance, quotes, generated documents, and tender attachments for each response.",
    path: "/responses",
    icon: "Send",
  },
  {
    id: "organization",
    title: "Organizations",
    description: "Create or switch workspace; bids and vault files are scoped to the active organization.",
    path: "/organization",
    icon: "Building2",
  },
  {
    id: "settings",
    title: "Settings",
    description: "Default organization, notifications, keywords, and preferences for lists and drafts.",
    path: "/settings",
    icon: "Settings",
  },
  {
    id: "profile",
    title: "Profile",
    description: "Your account details; use the profile menu to open Tender documents quickly.",
    path: "/profile",
    icon: "User",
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
    answer: "Open a bid (View), then click Start response (or use the Bid Workspace Submit / Quotes steps). A dialog opens: select one or more files from your Tender documents vault. The platform creates the response and attaches copies of those files. You are then taken to Responses to complete compliance, vendor quotes, and generated documents. You cannot skip the vault step for this apply flow—upload documents under Profile → Tender documents (or /tender-documents) first.",
  },
  {
    id: "what-is-tender-vault",
    question: "What is the Tender documents vault?",
    answer: "It is your private library of application files (GST certificate, PAN, company registration, MSME, bank proof, financials, DSC, technical brochures, etc.), stored per user and per active organization. Files are categorized when you upload them from your device. They are saved in the database with metadata and on server storage. When you apply to a bid, you pick from this vault only—attachments are copied onto the response record as tender application attachments.",
  },
  {
    id: "how-to-upload-tender-documents",
    question: "How do I upload tender documents?",
    answer: "Go to Profile → Tender documents, or open Help → Quick links → Tender documents. Choose a category that matches the file type, add optional notes (e.g. financial year), then Choose file from your computer. Supported types typically include PDF, images, Word, and Excel up to the server limit. Your list is grouped by category; you can download or remove files from the vault.",
  },
  {
    id: "why-vault-only-for-apply",
    question: "Why do I have to pick documents from the vault when I apply?",
    answer: "So every application uses a consistent, auditable set of files: nothing is uploaded ad hoc on the bid page. That keeps categories clear, avoids duplicate scattered uploads, and ties attachments to the same documents you maintain for all tenders.",
  },
  {
    id: "what-are-tender-attachments-on-response",
    question: "What are “Tender application attachments” on a response?",
    answer: "When you apply, the platform copies the selected vault files into a response-specific store and lists them on the Responses page. You can download those copies there. They are separate from generated documents (technical bid DOCX, compliance Excel), which you create later in the workflow.",
  },
  {
    id: "organization-workspace-scoping",
    question: "How does my organization affect bids and tender documents?",
    answer: "The active organization (navbar or Settings default) scopes what you see: stored bids, bid responses, and your tender document vault are tied to that workspace. Switching organization switches context. If you use a personal workspace, data is kept under your user scope. Team features use the shared organization id sent with API requests.",
  },
  {
    id: "tender-checklist-vs-upload",
    question: "What is the checklist on the Tender documents page?",
    answer: "It is an indicative list of document types commonly asked for on Indian government e-tenders (GeM / CPPP style)—for example GST, PAN, registration, financials, DSC, OEM authorization, EMD. It is guidance only, not legal advice; always read the specific bid document for exact requirements.",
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
    answer: "Ensure the bid has a PDF or extracted text. Analysis may fail for large documents or unsupported formats. Try again or contact support. You can still start a response from the bid view once your tender vault has the documents you need; analysis helps but is not required to open the apply dialog.",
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
      { key: "Open / Active", desc: "Bid is still open for submission; you can analyze, start a response (with vault documents), and export documents." },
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
      { key: "Draft", desc: "Response is being prepared; tender application attachments are fixed when you applied from the vault. Add vendor quotes, run compliance, generate documents. Not yet submitted." },
      { key: "Submitted", desc: "Response has been submitted to the buyer." },
      { key: "Won / Lost", desc: "Outcome after evaluation (when tracked)." },
    ],
  },
  {
    title: "Tender vault & application files",
    subtitle: "Library vs. copies on a response",
    items: [
      { key: "Vault document", desc: "A categorized file you uploaded under Tender documents; shared across bids in the same organization workspace until you delete it." },
      { key: "Tender application attachment", desc: "A copy made when you applied to a specific bid; listed on that response with download links. Does not replace GeM portal submission." },
      { key: "Generated document", desc: "Technical bid DOCX, financial bid, or compliance Excel created from the Responses workflow (Draft / Approved)." },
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
  "Create or join an organization in Organizations and set your default organization in Settings.",
  "Open Profile → Tender documents (or Quick links here) and upload common application files by category (GST, PAN, registration, bank proof, etc.).",
  "Go to All Bids, fetch tenders from GeM with a keyword, then open a bid with View.",
  "Run AI Analysis when you want extracted requirements and a compliance-oriented summary.",
  "Click Start response (or the workspace Submit / Quotes step), select vault documents to attach, then continue on the Responses page.",
  "Add vendor quotes, run compliance check, generate technical / financial / Excel outputs, and approve documents before you treat the package as ready for the buyer portal.",
];
