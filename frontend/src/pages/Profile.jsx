import { useRef, useState, useEffect, useCallback } from "react";
import { useAuth } from "../store/AuthContext";
import { usePreferences } from "../store/PreferencesContext";
import * as profileService from "../services/profileService";
import {
  User,
  Mail,
  Phone,
  Briefcase,
  Building2,
  CheckCircle2,
  AlertCircle,
  Upload,
  X,
} from "lucide-react";

const FIELDS = [
  { key: "first_name", label: "First name", placeholder: "Enter first name", maxLength: 100, icon: User },
  { key: "last_name", label: "Last name", placeholder: "Enter last name", maxLength: 100, icon: User },
  { key: "phone", label: "Phone", placeholder: "+91 98765 43210", maxLength: 20, icon: Phone },
  { key: "designation", label: "Designation", placeholder: "e.g. Senior Developer", maxLength: 100, icon: Briefcase },
  { key: "department", label: "Department", placeholder: "e.g. Engineering", maxLength: 100, icon: Building2 },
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
  const { user, refreshUser } = useAuth();
  const { formatDate } = usePreferences();
  const [form, setForm] = useState(INITIAL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });
  const fileInputRef = useRef(null);

  const [profileMeta, setProfileMeta] = useState({ can_edit: true, next_editable_at: null });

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
      setProfileMeta({
        can_edit: data.can_edit !== false,
        next_editable_at: data.next_editable_at ?? null,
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
      const data = await profileService.updateProfile(payload);
      setProfileMeta({
        can_edit: data.can_edit !== false,
        next_editable_at: data.next_editable_at ?? null,
      });
      setMessage({ type: "success", text: "Profile updated successfully. Editing is locked for 48 hours." });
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

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!allowed.includes(file.type)) {
      setMessage({ type: "error", text: "Please choose a JPEG, PNG, GIF, or WebP image." });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMessage({ type: "error", text: "Image must be under 2MB." });
      return;
    }
    setUploading(true);
    setMessage({ type: "", text: "" });
    e.target.value = "";
    try {
      const data = await profileService.uploadAvatar(file);
      setForm((p) => ({ ...p, avatar_url: data.avatar_url ?? "" }));
      setProfileMeta({
        can_edit: data.can_edit !== false,
        next_editable_at: data.next_editable_at ?? null,
      });
      await refreshUser?.();
      setMessage({ type: "success", text: "Profile photo updated. Editing is locked for 48 hours." });
    } catch (err) {
      const detail = err.response?.data?.detail;
      setMessage({
        type: "error",
        text: typeof detail === "string" ? detail : "Failed to upload photo. Please try again.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploading(true);
    setMessage({ type: "", text: "" });
    try {
      const data = await profileService.updateProfile({ avatar_url: null });
      setForm((p) => ({ ...p, avatar_url: "" }));
      setProfileMeta({
        can_edit: data.can_edit !== false,
        next_editable_at: data.next_editable_at ?? null,
      });
      await refreshUser?.();
      setMessage({ type: "success", text: "Profile photo removed. Editing is locked for 48 hours." });
    } catch {
      setMessage({ type: "error", text: "Failed to remove photo." });
    } finally {
      setUploading(false);
    }
  };

  const avatarDisplayUrl = profileService.getAvatarUrl(form.avatar_url);
  const isLocked = !profileMeta.can_edit;
  const nextEditableStr = profileMeta.next_editable_at
    ? formatDate(profileMeta.next_editable_at, { dateTime: true })
    : null;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin h-10 w-10 border-2 border-primary-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  const fullName = [form.first_name, form.last_name].filter(Boolean).join(" ") || user?.full_name || "User";
  const initials = [form.first_name, form.last_name]
    .filter(Boolean)
    .map((n) => n[0]?.toUpperCase())
    .join("") || (user?.email?.[0]?.toUpperCase() ?? "U");

  return (
    <div className="max-w-4xl mx-auto">
      {/* Cover / Header */}
      <div className="relative h-32 sm:h-40 rounded-t-xl bg-gradient-to-br from-primary-500 via-primary-600 to-primary-900 overflow-hidden">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23ffffff\' fill-opacity=\'0.05\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E')] opacity-60" />
      </div>

      {/* Profile card - overlaps cover */}
      <div className="relative px-6 sm:px-8 -mt-16 sm:-mt-20">
        <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
          {/* Avatar + name row */}
          <div className="px-6 sm:px-8 pt-6 pb-4 border-b border-gray-100">
            <div className="flex flex-col sm:flex-row sm:items-end gap-6">
              <div className="relative shrink-0 group">
                {avatarDisplayUrl ? (
                  <img
                    src={avatarDisplayUrl}
                    alt="Profile"
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-white shadow-md object-cover ring-2 ring-gray-100"
                    onError={(e) => {
                      e.target.style.display = "none";
                      e.target.nextElementSibling?.classList.remove("hidden");
                    }}
                  />
                ) : null}
                <div
                  className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-white shadow-md flex items-center justify-center text-2xl sm:text-3xl font-bold text-primary-700 bg-primary-50 ring-2 ring-gray-100 ${avatarDisplayUrl ? "hidden" : ""}`}
                >
                  {initials}
                </div>
              </div>
              <div className="flex-1 min-w-0 pb-1">
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900 truncate">{fullName}</h1>
                {form.designation && (
                  <p className="text-sm text-gray-600 mt-0.5">{form.designation}</p>
                )}
                {form.department && (
                  <p className="text-sm text-gray-500">{form.department}</p>
                )}
                {user?.email && (
                  <div className="flex items-center gap-2 mt-2 text-sm text-gray-500">
                    <Mail className="h-4 w-4 shrink-0" />
                    <span className="truncate">{user.email}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Form sections */}
          <form onSubmit={handleSave} className="divide-y divide-gray-100">
            {isLocked && nextEditableStr && (
              <div className="px-6 sm:px-8 py-4 bg-amber-50 border-b border-amber-200">
                <p className="text-sm text-amber-800 font-medium">
                  Profile editing is locked for 48 hours after each save. You can edit again after{" "}
                  <span className="font-semibold">{nextEditableStr}</span>.
                </p>
              </div>
            )}
            {/* Personal Information */}
            <div className="px-6 sm:px-8 py-6">
              <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">
                Personal Information
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {FIELDS.map((f) => {
                  const Icon = f.icon;
                  return (
                    <div key={f.key}>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        {f.label}
                      </label>
                      <div className="relative">
                        <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                          type="text"
                          placeholder={f.placeholder}
                          maxLength={f.maxLength}
                          disabled={isLocked}
                          className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-gray-100"
                          value={form[f.key]}
                          onChange={handleChange(f.key)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Profile photo */}
            <div className="px-6 sm:px-8 py-6">
              <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">
                Profile Photo
              </h2>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  className="hidden"
                  onChange={handleAvatarUpload}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || isLocked}
                  className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-60 transition-colors disabled:cursor-not-allowed"
                >
                  <Upload className="h-4 w-4" />
                  {uploading ? "Uploading..." : "Upload from device"}
                </button>
                {form.avatar_url && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={uploading || isLocked}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-60 transition-colors disabled:cursor-not-allowed"
                  >
                    <X className="h-4 w-4" />
                    Remove photo
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-2">
                JPEG, PNG, GIF, or WebP. Max 2MB. Photo updates in navbar immediately.
              </p>
            </div>

            {/* Account (read-only) */}
            {user?.email && (
              <div className="px-6 sm:px-8 py-6 bg-gray-50/50">
                <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">
                  Account
                </h2>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Email address</label>
                  <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-gray-200 text-gray-600">
                    <Mail className="h-4 w-4 text-gray-400 shrink-0" />
                    <span>{user.email}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1.5">
                    Email is managed through your account settings and cannot be changed here.
                  </p>
                </div>
              </div>
            )}

            {/* Message + Actions */}
            <div className="px-6 sm:px-8 py-6">
              {message.text && (
                <div
                  role="alert"
                  className={`flex items-center gap-2 mb-4 px-4 py-3 rounded-lg text-sm ${
                    message.type === "success"
                      ? "text-green-800 bg-green-50 border border-green-200"
                      : "text-red-800 bg-red-50 border border-red-200"
                  }`}
                >
                  {message.type === "success" ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                  ) : (
                    <AlertCircle className="h-5 w-5 shrink-0" />
                  )}
                  {message.text}
                </div>
              )}
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving || isLocked}
                  className="px-6 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-lg shadow-sm hover:shadow transition-all disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
                <button
                  type="button"
                  onClick={() => loadProfile()}
                  disabled={saving || isLocked}
                  className="px-4 py-2.5 text-gray-600 hover:text-gray-900 font-medium rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
