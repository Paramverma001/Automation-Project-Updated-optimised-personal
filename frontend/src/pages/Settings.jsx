import { useState, useEffect } from "react";
import Card from "../components/ui/Card";
import { getPreferences, updatePreferences } from "../services/notificationService";

export default function Settings() {
  const [prefs, setPrefs] = useState(null);
  const [keywordInput, setKeywordInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const fetchPrefs = async () => {
      try {
        setLoading(true);
        const data = await getPreferences();
        if (cancelled) return;
        setPrefs(data);
        setKeywordInput((data.alert_keywords ?? []).join(", "));
      } catch {
        if (cancelled) return;
        setPrefs({
          in_app_notifications: true,
          email_alerts_new_bids: true,
          alert_keywords: [],
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchPrefs();
    return () => { cancelled = true; };
  }, []);

  const save = async (patch) => {
    setSaving(true);
    setSaved(false);
    setSaveError(null);
    try {
      const data = await updatePreferences(patch);
      setPrefs(data);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setSaveError("Failed to save preferences. Please try again.");
      setTimeout(() => setSaveError(null), 4000);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = (field) => (e) => {
    const value = e.target.checked;
    setPrefs((p) => ({ ...p, [field]: value }));
    save({ [field]: value });
  };

  const handleKeywordBlur = () => {
    const keywords = keywordInput
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 20);
    setKeywordInput(keywords.join(", "));
    save({ alert_keywords: keywords });
  };

  if (loading || !prefs) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin h-8 w-8 border-4 border-primary-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">Settings</h1>
      <p className="text-gray-500 mb-8">
        Manage your account and application preferences.
      </p>

      <div className="space-y-6 max-w-2xl">
        <Card>
          <h2 className="text-lg font-medium text-gray-900 mb-4">Notifications</h2>

          <label className="flex items-center justify-between py-2 cursor-pointer">
            <span className="text-sm text-gray-700">In-app notifications</span>
            <input
              type="checkbox"
              checked={prefs.in_app_notifications}
              onChange={handleToggle("in_app_notifications")}
              disabled={saving}
              className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
          </label>

          <label className="flex items-center justify-between py-2 cursor-pointer">
            <span className="text-sm text-gray-700">Email alerts for new bids</span>
            <input
              type="checkbox"
              checked={prefs.email_alerts_new_bids}
              onChange={handleToggle("email_alerts_new_bids")}
              disabled={saving}
              className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
          </label>
        </Card>

        <Card>
          <h2 className="text-lg font-medium text-gray-900 mb-4">Alert Keywords</h2>
          <p className="text-sm text-gray-500 mb-3">
            Comma-separated keywords to match new bids. Leave empty to receive alerts for all bids.
          </p>
          <input
            type="text"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onBlur={handleKeywordBlur}
            placeholder="e.g. laptop, server, networking"
            disabled={saving}
            className="w-full border border-gray-200 rounded-lg px-4 py-2 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
          />
          <p className="text-xs text-gray-400 mt-1">Max 20 keywords, 100 chars each.</p>
        </Card>

        {saved && (
          <div className="text-sm text-green-600 bg-green-50 border border-green-200 rounded-lg px-4 py-2">
            Preferences saved successfully.
          </div>
        )}
        {saveError && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
            {saveError}
          </div>
        )}
      </div>
    </div>
  );
}
