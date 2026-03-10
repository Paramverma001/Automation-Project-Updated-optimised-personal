import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../store/AuthContext";
import * as profileService from "../services/profileService";
import Card from "../components/ui/Card";

const FIELDS = [
  { key: "first_name", label: "First name", placeholder: "Sneha", maxLength: 100 },
  { key: "last_name", label: "Last name", placeholder: "Garg", maxLength: 100 },
  { key: "phone", label: "Phone", placeholder: "+91 98765 43210", maxLength: 20 },
  { key: "designation", label: "Designation", placeholder: "Senior Developer", maxLength: 100 },
  { key: "department", label: "Department", placeholder: "Engineering", maxLength: 100 },
];

const INITIAL = {
  first_name: "",
  last_name: "",
  phone: "",
  designation: "",
  department: "",
  avatar_url: "",
};

export default function Profile() {
  const { user } = useAuth();
  const [form, setForm] = useState(INITIAL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const loadProfile = useCallback(async () => {
    try {
      const data = await profileService.getProfile();
      setForm({
        first_name: data.first_name ?? "",
        last_name: data.last_name ?? "",
        phone: data.phone ?? "",
        designation: data.designation ?? "",
        department: data.department ?? "",
        avatar_url: data.avatar_url ?? "",
      });
    } catch {
      setForm((prev) => ({
        ...prev,
        first_name: user?.full_name?.split(" ")[0] ?? "",
        last_name: user?.full_name?.split(" ").slice(1).join(" ") ?? "",
      }));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleChange = (key) => (e) => {
    setForm((p) => ({ ...p, [key]: e.target.value }));
    setMessage({ type: "", text: "" });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: "", text: "" });
    try {
      const payload = {};
      for (const f of FIELDS) {
        const val = form[f.key]?.trim();
        if (val) payload[f.key] = val;
        else payload[f.key] = null;
      }
      if (form.avatar_url?.trim()) payload.avatar_url = form.avatar_url.trim();
      else payload.avatar_url = null;

      await profileService.updateProfile(payload);
      setMessage({ type: "success", text: "Profile saved successfully." });
    } catch (err) {
      const detail = err.response?.data?.detail;
      setMessage({
        type: "error",
        text: typeof detail === "string" ? detail : "Failed to save profile. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin h-8 w-8 border-4 border-primary-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  const initials = [form.first_name, form.last_name]
    .filter(Boolean)
    .map((n) => n[0]?.toUpperCase())
    .join("") || (user?.email?.[0]?.toUpperCase() ?? "U");

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">My Profile</h1>
      <p className="text-gray-500 mb-8">Manage your account details.</p>

      <Card>
        <form onSubmit={handleSave} className="space-y-6">
          {/* Avatar row */}
          <div className="flex gap-6 items-center">
            {form.avatar_url ? (
              <img
                src={form.avatar_url}
                alt="Avatar"
                className="w-20 h-20 rounded-full border-2 border-gray-200 object-cover shrink-0"
                onError={(e) => { e.target.style.display = "none"; }}
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-primary-100 text-primary-700 font-bold text-xl flex items-center justify-center shrink-0 border-2 border-primary-200">
                {initials}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <label className="block text-sm font-medium text-gray-700 mb-1">Avatar URL</label>
              <input
                type="url"
                placeholder="https://example.com/photo.jpg"
                className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 bg-gray-50 focus:bg-white"
                value={form.avatar_url}
                onChange={handleChange("avatar_url")}
              />
            </div>
          </div>

          {/* Editable fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {FIELDS.map((f) => (
              <div key={f.key}>
                <label className="block text-sm font-medium text-gray-700 mb-1">{f.label}</label>
                <input
                  type="text"
                  placeholder={f.placeholder}
                  maxLength={f.maxLength}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 bg-gray-50 focus:bg-white"
                  value={form[f.key]}
                  onChange={handleChange(f.key)}
                />
              </div>
            ))}
          </div>

          {/* Email (read-only) */}
          {user?.email && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <p className="text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-4 py-2">
                {user.email}
              </p>
              <p className="text-xs text-gray-400 mt-1">Email cannot be changed here.</p>
            </div>
          )}

          {/* Message */}
          {message.text && (
            <div
              role="alert"
              className={`text-sm rounded-lg px-4 py-2 ${
                message.type === "success"
                  ? "text-green-700 bg-green-50 border border-green-200"
                  : "text-red-700 bg-red-50 border border-red-200"
              }`}
            >
              {message.text}
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="bg-primary-500 hover:bg-primary-600 text-white px-6 py-2.5 rounded-lg font-medium disabled:opacity-70 transition-colors"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
