import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Building2,
  ChevronRight,
  Loader2,
  Check,
  AlertCircle,
  LayoutGrid,
  Mail,
  Settings2,
  Lightbulb,
  Sliders,
} from "lucide-react";
import Card from "../components/ui/Card";
import {
  getPreferences,
  getPreferencesSchema,
  updatePreferences,
} from "../services/settingsService";
import { getProfile, updateProfile } from "../services/profileService";
import { getOrganizations } from "../services/organisationService";
import { usePreferences } from "../store/PreferencesContext";
import { STORAGE_KEYS } from "../config/constants";
import { setItem, removeItem } from "../utils/safeStorage";

const TOAST_DURATION = 3000;
const ICON_MAP = {
  bell: Bell,
  layout: LayoutGrid,
  mail: Mail,
  settings: Settings2,
};

const FALLBACK_SCHEMA = {
  categories: [
    { id: "notifications", label: "Notifications", icon: "bell", description: "Control how and when you receive alerts", fields: [
      { key: "in_app_notifications", type: "toggle", label: "In-app notifications", description: "Show notifications in the app header", default: true },
      { key: "email_alerts_new_bids", type: "toggle", label: "Email alerts for new bids", description: "Receive email when new bids match your keywords", default: true },
      { key: "email_deadline_reminder", type: "toggle", label: "Deadline reminders", description: "Email reminder for upcoming bid deadlines", default: true },
      { key: "alert_keywords", type: "keywords", label: "Alert keywords", description: "Comma-separated. Leave empty for all bids.", placeholder: "e.g. laptop, server, networking", maxItems: 20 },
    ]},
    { id: "display", label: "Display", icon: "layout", description: "Customize how data is shown", fields: [
      { key: "items_per_page", type: "select", label: "Items per page", description: "Rows shown in bids and responses lists", options: [{ value: 10, label: "10" }, { value: 25, label: "25" }, { value: 50, label: "50" }], default: 25 },
      { key: "date_format", type: "select", label: "Date format", description: "How dates are displayed", options: [{ value: "DD/MM/YYYY", label: "DD/MM/YYYY (e.g. 15/03/2025)" }, { value: "MM/DD/YYYY", label: "MM/DD/YYYY (e.g. 03/15/2025)" }], default: "DD/MM/YYYY" },
      { key: "compact_mode", type: "toggle", label: "Compact mode", description: "Denser tables for more data on screen", default: false },
    ]},
    { id: "email", label: "Email", icon: "mail", description: "Email notification preferences", fields: [
      { key: "email_digest", type: "select", label: "Digest frequency", description: "When to receive email notifications", options: [{ value: "immediate", label: "Immediate (as alerts occur)" }, { value: "daily", label: "Daily digest" }], default: "immediate" },
    ]},
    { id: "general", label: "General", icon: "settings", description: "Application behavior", fields: [
      { key: "show_help_tips", type: "toggle", label: "Show help tips", description: "Display contextual tips when using the platform", default: true },
      { key: "auto_save_drafts", type: "toggle", label: "Auto-save drafts", description: "Automatically save response drafts as you type", default: true },
    ]},
  ],
};

function Toggle({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? "bg-primary-500" : "bg-gray-200"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition ${
          checked ? "translate-x-5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

function SettingField({ field, value, displayValue, onChange, onBlur, saving }) {
  const { key, type, label, description, options, placeholder, maxItems } = field;
  const inputVal = type === "keywords" ? (displayValue ?? (Array.isArray(value) ? value.join(", ") : value || "")) : (value ?? field.default);

  if (type === "toggle") {
    return (
      <div className="flex items-start justify-between gap-4 py-4 border-b border-gray-100 last:border-b-0">
        <div className="min-w-0">
          <p className="font-medium text-gray-900">{label}</p>
          {description && (
            <p className="text-sm text-gray-500 mt-0.5">{description}</p>
          )}
        </div>
        <Toggle
          checked={!!value}
          onChange={onChange}
          disabled={saving}
        />
      </div>
    );
  }

  if (type === "select") {
    return (
      <div className="py-4 border-b border-gray-100 last:border-b-0">
        <label className="block">
          <p className="font-medium text-gray-900 mb-1">{label}</p>
          {description && (
            <p className="text-sm text-gray-500 mb-2">{description}</p>
          )}
          <select
            value={String(inputVal)}
            onChange={(e) => {
              const opt = options?.find((o) => String(o.value) === e.target.value);
              onChange(opt ? opt.value : e.target.value);
            }}
            disabled={saving}
            className="w-full max-w-xs border border-gray-200 rounded-lg px-4 py-2.5 text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
          >
            {options?.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    );
  }

  if (type === "keywords") {
    return (
      <div className="py-4 border-b border-gray-100 last:border-b-0">
        <label className="block">
          <p className="font-medium text-gray-900 mb-1">{label}</p>
          {description && (
            <p className="text-sm text-gray-500 mb-2">{description}</p>
          )}
          <input
            type="text"
            value={inputVal}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            placeholder={placeholder}
            disabled={saving}
            className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm bg-white text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
          />
          {maxItems && (
            <p className="text-xs text-gray-400 mt-1">Max {maxItems} keywords</p>
          )}
        </label>
      </div>
    );
  }

  return null;
}

function SettingsSection({ category, prefs, keywordInputs, setKeywordInputs, onUpdate, saving }) {
  const Icon = ICON_MAP[category.icon] || Settings2;

  const handleToggle = (key) => (checked) => {
    onUpdate({ [key]: checked });
  };

  const handleSelect = (key) => (val) => {
    onUpdate({ [key]: val });
  };

  const handleKeywordsChange = (key) => (str) => {
    setKeywordInputs((prev) => ({ ...prev, [key]: str }));
  };

  const handleKeywordsBlur = (key) => () => {
    const str = keywordInputs[key] ?? (Array.isArray(prefs[key]) ? prefs[key].join(", ") : "");
    const keywords = str
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 20);
    setKeywordInputs((prev) => ({ ...prev, [key]: keywords.join(", ") }));
    onUpdate({ [key]: keywords });
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-4 pb-4 border-b border-gray-200">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{category.label}</h2>
          {category.description && (
            <p className="text-sm text-gray-500 mt-0.5">{category.description}</p>
          )}
        </div>
      </div>
      <div className="pt-2">
        {category.fields.map((field) => (
          <SettingField
            key={field.key}
            field={field}
            value={prefs[field.key]}
            displayValue={field.type === "keywords" ? keywordInputs[field.key] : undefined}
            onChange={
              field.type === "toggle"
                ? handleToggle(field.key)
                : field.type === "keywords"
                ? handleKeywordsChange(field.key)
                : handleSelect(field.key)
            }
            onBlur={
              field.type === "keywords" ? handleKeywordsBlur(field.key) : undefined
            }
            saving={saving}
          />
        ))}
      </div>
    </Card>
  );
}

export default function Settings() {
  const navigate = useNavigate();
  const { refresh } = usePreferences();
  const [schema, setSchema] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [profile, setProfile] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [keywordInputs, setKeywordInputs] = useState({});
  const [activeCategory, setActiveCategory] = useState("notifications");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [error, setError] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), TOAST_DURATION);
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [schemaRes, prefsRes, profileRes, orgsRes] = await Promise.allSettled([
          getPreferencesSchema(),
          getPreferences(),
          getProfile(),
          getOrganizations(),
        ]);
        if (cancelled) return;

        if (schemaRes.status === "fulfilled" && schemaRes.value?.categories?.length) {
          setSchema(schemaRes.value);
        } else {
          setSchema(FALLBACK_SCHEMA);
        }

        if (prefsRes.status === "fulfilled") {
          const p = prefsRes.value;
          setPrefs(p);
          const kw = {};
          const schemaData = schemaRes.status === "fulfilled" && schemaRes.value?.categories?.length
            ? schemaRes.value
            : FALLBACK_SCHEMA;
          (schemaData.categories || []).forEach((cat) => {
            cat.fields?.forEach((f) => {
              if (f.type === "keywords") {
                kw[f.key] = Array.isArray(p[f.key]) ? p[f.key].join(", ") : (p[f.key] || "");
              }
            });
          });
          if (Object.keys(kw).length === 0 && p.alert_keywords) {
            kw.alert_keywords = Array.isArray(p.alert_keywords) ? p.alert_keywords.join(", ") : p.alert_keywords;
          }
          setKeywordInputs(kw);
        } else {
          setPrefs({
            in_app_notifications: true,
            email_alerts_new_bids: true,
            email_deadline_reminder: true,
            alert_keywords: [],
            items_per_page: 25,
            date_format: "DD/MM/YYYY",
            email_digest: "immediate",
            show_help_tips: true,
            auto_save_drafts: true,
            compact_mode: false,
          });
        }

        if (profileRes.status === "fulfilled") {
          setProfile(profileRes.value);
        }

        if (orgsRes.status === "fulfilled") {
          setOrganizations(Array.isArray(orgsRes.value) ? orgsRes.value : []);
        }
      } catch (err) {
        if (!cancelled) setError("Failed to load settings. Please refresh.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const cats = schema?.categories ?? [];
    if (cats.length && !cats.some((c) => c.id === activeCategory)) {
      setActiveCategory(cats[0].id);
    }
  }, [schema, activeCategory]);

  const savePrefs = async (patch) => {
    const normalized = { ...patch };
    if ("items_per_page" in normalized && normalized.items_per_page != null) {
      normalized.items_per_page = parseInt(normalized.items_per_page, 10) || 25;
    }
    setSaving(true);
    setError(null);
    try {
      const data = await updatePreferences(normalized);
      setPrefs(data);
      await refresh();
      showToast("Preferences saved");
    } catch {
      setError("Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDefaultOrgChange = async (orgId) => {
    setSaving(true);
    setError(null);
    try {
      const data = await updateProfile({ default_organization_id: orgId || null });
      setProfile(data);
      if (orgId) {
        setItem(STORAGE_KEYS.ORGANIZATION_ID, String(orgId));
      } else {
        removeItem(STORAGE_KEYS.ORGANIZATION_ID);
      }
      showToast("Default organization updated");
    } catch {
      setError("Failed to update default organization.");
    } finally {
      setSaving(false);
    }
  };

  const TIPS = [
    { title: "Bids", text: "Use the search bar to find bids by keyword. Add alert keywords in Notifications to get email alerts for matching bids." },
    { title: "AI Analysis", text: "Click \"Analyze\" on a bid to get AI-powered insights and compliance check. Review before submission." },
    { title: "Responses", text: "Complete each step (Compliance, Technical, Financial, Documents) before submission. Add vendor quotes for better comparison." },
    { title: "Organizations", text: "Optional: create an organization for a shared team workspace. Without one, your data stays in a private workspace only you can see." },
    { title: "Reports", text: "Export bid summaries to Excel from the Reports page. Filter by keyword for targeted reports." },
  ];

  if (loading || !prefs) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-primary-500" />
          <p className="text-sm text-gray-500">Loading settings...</p>
        </div>
      </div>
    );
  }

  const categories = schema?.categories ?? [];
  const currentCategory = categories.find((c) => c.id === activeCategory) ?? categories[0];

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="relative overflow-hidden rounded-lg border border-primary-200/60 bg-primary-600 shadow-lg mb-8">
        <div className="absolute inset-0 pointer-events-none opacity-10">
          <div className="absolute top-0 right-0 w-48 h-48 rounded-full bg-white -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-32 h-32 rounded-full bg-white -translate-x-1/2 translate-y-1/2" />
        </div>
        <div className="relative flex items-center gap-5 px-8 py-6">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white border border-white/30">
            <Sliders className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Settings</h1>
            <p className="text-primary-100 mt-1 text-sm">
              Manage notifications, display, and application preferences.
            </p>
          </div>
        </div>
      </div>

      {/* Toast & Error */}
      {error && (
        <div className="flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 mb-6">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {toast && (
        <div
          className={`flex items-center gap-2 p-4 rounded-lg text-sm mb-6 ${
            toast.type === "success"
              ? "bg-green-50 border border-green-200 text-green-700"
              : "bg-amber-50 border border-amber-200 text-amber-700"
          }`}
        >
          <Check className="h-4 w-4 shrink-0" />
          {toast.message}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar nav */}
        <nav className="lg:w-56 shrink-0">
          <div className="flex lg:flex-col gap-2 overflow-x-auto pb-2 lg:pb-0 lg:overflow-visible lg:sticky lg:top-24 lg:space-y-1">
            {categories.map((cat) => {
              const Icon = ICON_MAP[cat.icon] || Settings2;
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`shrink-0 lg:w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors whitespace-nowrap ${
                    isActive
                      ? "bg-primary-50 text-primary-700 font-medium"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{cat.label}</span>
                  <ChevronRight className={`h-4 w-4 ml-auto shrink-0 ${isActive ? "text-primary-500" : "text-gray-400"}`} />
                </button>
              );
            })}
          </div>
        </nav>

        {/* Main content */}
        <div className="flex-1 min-w-0 space-y-6">
          {currentCategory && (
            <SettingsSection
              category={currentCategory}
              prefs={prefs}
              keywordInputs={keywordInputs}
              setKeywordInputs={setKeywordInputs}
              onUpdate={savePrefs}
              saving={saving}
            />
          )}

          {/* Default Organization - always visible */}
          <Card className="overflow-hidden">
            <div className="flex items-center gap-4 pb-4 border-b border-gray-200">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Default Organization</h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  Optional: pick a default organization for team bids and responses. Leave empty to keep a private-only workspace.
                </p>
              </div>
            </div>
            <div className="pt-4">
              <select
                value={profile?.default_organization_id ? String(profile.default_organization_id) : ""}
                onChange={(e) => handleDefaultOrgChange(e.target.value || null)}
                disabled={saving}
                className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              >
                <option value="">None</option>
                {organizations.map((org) => {
                  const id = org.id ?? org.organisation_id;
                  return (
                    <option key={id} value={id}>
                      {org.name || org.organization_type || "Organization"}
                    </option>
                  );
                })}
              </select>
              {organizations.length === 0 && (
                <p className="text-xs text-gray-500 mt-2">
                  No organizations yet.{" "}
                  <button
                    type="button"
                    onClick={() => navigate("/organization")}
                    className="text-primary-600 hover:underline"
                  >
                    Create one
                  </button>
                </p>
              )}
            </div>
          </Card>

          {/* Quick Tips */}
          <Card className="overflow-hidden">
            <div className="flex items-center gap-4 pb-4 border-b border-gray-200">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Lightbulb className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Quick Tips</h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  Get the most out of the GeM Bid Automation platform.
                </p>
              </div>
            </div>
            <ul className="space-y-4 pt-2">
              {TIPS.map((tip) => (
                <li key={tip.title} className="flex gap-3">
                  <span className="shrink-0 w-2 h-2 rounded-full bg-primary-400 mt-2" />
                  <div>
                    <strong className="text-gray-900">{tip.title}:</strong>{" "}
                    <span className="text-gray-600">{tip.text}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
