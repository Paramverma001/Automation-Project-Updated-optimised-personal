import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  HelpCircle,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  UserPlus,
  Store,
  BookOpen,
  MessageCircleQuestion,
  Rocket,
  Info,
  CheckCircle2,
  FolderOpen,
  FileText,
  Send,
  Building2,
  Settings,
  User,
  LayoutGrid,
} from "lucide-react";
import Card from "../components/ui/Card";
import {
  HELP_LINKS,
  HELP_APP_LINKS,
  FAQS,
  STATUS_GUIDE,
  GETTING_STARTED,
} from "../data/helpData";

const ICON_MAP = {
  ExternalLink,
  UserPlus,
  Store,
  HelpCircle,
  FolderOpen,
  FileText,
  Send,
  Building2,
  Settings,
  User,
};

function FaqItem({ item, isOpen, onToggle }) {
  return (
    <div className="border-b border-gray-100 last:border-b-0">
      <button
        type="button"
        onClick={() => onToggle(item.id)}
        className="flex w-full items-center justify-between gap-4 py-4 text-left hover:bg-emerald-50/50 transition-colors px-1 -mx-1 rounded"
      >
        <span className="font-medium text-gray-900">{item.question}</span>
        {isOpen ? (
          <ChevronDown className="h-5 w-5 text-gray-400 shrink-0" />
        ) : (
          <ChevronRight className="h-5 w-5 text-gray-400 shrink-0" />
        )}
      </button>
      {isOpen && (
        <div className="pb-4 pt-0 pl-0 pr-0">
          <p className="text-sm text-gray-600 leading-relaxed">{item.answer}</p>
        </div>
      )}
    </div>
  );
}

function LinkCard({ item, navigate }) {
  const Icon = ICON_MAP[item.icon] || ExternalLink;
  const isExternal = item.external ?? !!item.url;
  const href = item.url || item.path;
  const onClick = () => {
    if (isExternal && href) {
      window.open(href, "_blank", "noopener,noreferrer");
    } else if (href) {
      navigate(href);
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
        className="flex items-start gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-primary-400 hover:bg-gradient-to-br hover:from-primary-50 hover:to-blue-50/50 transition-all text-left group w-full shadow-sm hover:shadow-md"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-100 text-primary-600 group-hover:bg-primary-200 group-hover:text-primary-700">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-900 group-hover:text-primary-700">
            {item.title}
          </span>
          {isExternal && (
            <ExternalLink className="h-4 w-4 text-gray-400 shrink-0" />
          )}
        </div>
        <p className="text-sm text-gray-500 mt-0.5">{item.description}</p>
      </div>
    </button>
  );
}

export default function Help() {
  const navigate = useNavigate();
  const [openFaqId, setOpenFaqId] = useState(FAQS[0]?.id || null);

  const toggleFaq = (id) => {
    setOpenFaqId((prev) => (prev === id ? null : id));
  };

  const externalLinks = HELP_LINKS.filter((l) => l.external);

  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header - distinct hero section with graphics, no gradient */}
      <div className="relative overflow-hidden rounded-lg border border-primary-200/60 bg-primary-600 shadow-lg">
        {/* Graphics - geometric shapes */}
        <div className="absolute inset-0 pointer-events-none">
          <svg className="absolute top-0 right-0 w-64 h-full opacity-15" viewBox="0 0 200 200" fill="none">
            <circle cx="180" cy="40" r="60" stroke="white" strokeWidth="1" />
            <circle cx="160" cy="80" r="40" stroke="white" strokeWidth="0.5" />
          </svg>
          <svg className="absolute bottom-0 left-0 w-48 h-32 opacity-10" viewBox="0 0 100 100" fill="none">
            <rect x="10" y="60" width="30" height="30" stroke="white" strokeWidth="1" transform="rotate(-15 25 75)" />
            <rect x="50" y="70" width="20" height="20" stroke="white" strokeWidth="0.5" transform="rotate(10 60 80)" />
          </svg>
          <div className="absolute top-1/2 right-20 w-2 h-24 bg-white/10 rounded-full -rotate-12" />
          <div className="absolute bottom-8 left-24 w-3 h-16 bg-white/10 rounded-full rotate-45" />
        </div>
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 px-8 py-7">
          <div className="flex items-center gap-5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white/20 text-white border border-white/30">
              <HelpCircle className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">Help & Support</h1>
              <p className="text-primary-100 mt-1 text-sm">
                Documentation, FAQs, quick links, and resources—including tender documents, organizations, and responses.
              </p>
            </div>
          </div>
          <nav className="flex flex-wrap gap-2 sm:justify-end">
            {[
              { id: "external-resources", label: "Resources" },
              { id: "quick-links", label: "Quick links" },
              { id: "getting-started", label: "Getting Started" },
              { id: "faqs", label: "FAQs" },
              { id: "status-guide", label: "Status Guide" },
              { id: "support", label: "Support" },
            ].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollToSection(id)}
                className="px-4 py-2 text-xs font-medium bg-white/90 hover:bg-white text-primary-700 rounded border border-white/40 hover:border-white transition-colors shadow-sm"
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* External Resources */}
      <section id="external-resources">
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-100 text-primary-600">
            <ExternalLink className="h-4 w-4" />
          </span>
          External Resources
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {externalLinks.map((item) => (
            <LinkCard key={item.id} item={item} navigate={navigate} />
          ))}
        </div>
      </section>

      {/* In-app quick links */}
      <section id="quick-links">
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-600">
            <LayoutGrid className="h-4 w-4" />
          </span>
          Quick links
        </h2>
        <p className="text-sm text-gray-600 mb-4">
          Jump to the main areas of the app: tender document vault, bids, responses, organization, settings, and profile.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {HELP_APP_LINKS.map((item) => (
            <LinkCard key={item.id} item={item} navigate={navigate} />
          ))}
        </div>
      </section>

      {/* Getting Started */}
      <Card id="getting-started" className="overflow-hidden border-l-4 border-l-primary-500 bg-gradient-to-r from-white to-primary-50/30 shadow-md">
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
            <Rocket className="h-4 w-4" />
          </span>
          Getting Started
        </h2>
        <p className="text-sm text-gray-600 mb-4">
          Follow these steps to start using the platform effectively.
        </p>
        <ol className="space-y-3">
          {GETTING_STARTED.map((step, i) => (
            <li key={i} className="flex items-start gap-3 p-3 rounded-lg hover:bg-white/60 transition-colors">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary-500 to-primary-600 text-white text-sm font-bold shadow-sm">
                {i + 1}
              </span>
              <span className="text-sm text-gray-700">{step}</span>
            </li>
          ))}
        </ol>
      </Card>

      {/* FAQs */}
      <Card id="faqs" className="overflow-hidden border-l-4 border-l-emerald-500 bg-gradient-to-r from-white to-emerald-50/20 shadow-md">
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600">
            <MessageCircleQuestion className="h-4 w-4" />
          </span>
          Frequently Asked Questions
        </h2>
        <p className="text-sm text-gray-600 mb-6">
          Find answers about bids, AI analysis, the tender document vault, applying to tenders, organizations, responses,
          exports, analytics, and notifications.
        </p>
        <div className="divide-y divide-gray-100">
          {FAQS.map((item) => (
            <FaqItem
              key={item.id}
              item={item}
              isOpen={openFaqId === item.id}
              onToggle={toggleFaq}
            />
          ))}
        </div>
      </Card>

      {/* Status Guide */}
      <Card id="status-guide" className="overflow-hidden border-l-4 border-l-indigo-500 bg-gradient-to-r from-white to-indigo-50/20 shadow-md">
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
            <Info className="h-4 w-4" />
          </span>
          Status Guide
        </h2>
        <p className="text-sm text-gray-600 mb-6">
          Understand bid, response, and document statuses to track progress.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {STATUS_GUIDE.map((section) => (
            <div key={section.title} className="space-y-3">
              <h3 className="font-semibold text-gray-900">{section.title}</h3>
              <p className="text-xs text-gray-500">{section.subtitle}</p>
              <ul className="space-y-2">
                {section.items.map((item) => (
                  <li key={item.key} className="flex gap-2 p-2 rounded-lg hover:bg-indigo-50/50 transition-colors">
                    <CheckCircle2 className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-sm font-medium text-gray-800">
                        {item.key}
                      </span>
                      <span className="text-sm text-gray-600"> – {item.desc}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      {/* Support */}
      <Card id="support" className="overflow-hidden border-2 border-primary-200 bg-gradient-to-br from-primary-50 to-blue-50/50 shadow-lg">
        <h2 className="text-xl font-bold text-gray-900 mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-200 text-primary-700">
            <BookOpen className="h-4 w-4" />
          </span>
          Support
        </h2>
        <p className="text-sm text-gray-600 mb-4">
          Contact your organization administrator for platform access and support.
          For GeM-related queries, visit the{" "}
          <button
            type="button"
            onClick={() => window.open("https://gem.gov.in/help", "_blank")}
            className="text-primary-600 font-medium hover:underline"
          >
            official GeM Help portal
          </button>
          .
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate("/tender-documents")}
            className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-lg text-sm font-medium hover:from-emerald-600 hover:to-emerald-700 shadow-md hover:shadow-lg transition-all"
          >
            Tender documents
          </button>
          <button
            type="button"
            onClick={() => navigate("/settings")}
            className="px-5 py-2.5 bg-gradient-to-r from-primary-500 to-primary-600 text-white rounded-lg text-sm font-medium hover:from-primary-600 hover:to-primary-700 shadow-md hover:shadow-lg transition-all"
          >
            Go to Settings
          </button>
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="px-5 py-2.5 bg-white border-2 border-primary-200 text-primary-700 rounded-lg text-sm font-medium hover:bg-primary-50 hover:border-primary-300 transition-all"
          >
            Back to Dashboard
          </button>
        </div>
      </Card>
    </div>
  );
}
