import { useState, useEffect } from "react";
import { useAuth } from "../store/AuthContext";
import * as profileService from "../services/profileService";
import Card from "../components/ui/Card";

export default function Profile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState({
    full_name: "",
    avatar_url: "",
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (user) {
      setProfile({
        full_name: user.full_name ?? user.name ?? "",
        avatar_url: user.avatar_url ?? "",
      });
    }
  }, [user]);

  const handleUpdate = async (e) => {
    e.preventDefault();
    setMessage("");
    setSaving(true);
    try {
      await profileService.updateProfile(profile);
      setMessage("Profile updated. Reload or re-login to see changes everywhere.");
    } catch (err) {
      setMessage(err.response?.data?.detail ?? err.message ?? "Update failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">My Profile</h1>
      <p className="text-gray-500 mb-8">
        Manage your account details. Data is synced with FastAPI backend.
      </p>

      <Card>
        <form onSubmit={handleUpdate} className="space-y-6">
          <div className="flex gap-8 items-start">
            <img
              src={profile.avatar_url || "/avatar.png"}
              alt="Avatar"
              className="w-28 h-28 rounded-full border-2 border-gray-200 object-cover shrink-0"
            />
            <div className="flex-1 min-w-0">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Image URL
              </label>
              <input
                type="url"
                placeholder="https://..."
                className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                value={profile.avatar_url}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, avatar_url: e.target.value }))
                }
              />
              <p className="text-xs text-gray-500 mt-1">
                Or use a file upload when the backend supports it.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Full name
            </label>
            <input
              type="text"
              placeholder="Full name"
              className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              value={profile.full_name}
              onChange={(e) =>
                setProfile((p) => ({ ...p, full_name: e.target.value }))
              }
            />
          </div>

          {user?.email && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <p className="text-sm text-gray-600">{user.email}</p>
              <p className="text-xs text-gray-500">Email is managed by the backend.</p>
            </div>
          )}

          <div className="border-t border-gray-100 pt-4">
            <h2 className="text-lg font-medium text-gray-900 mb-2">Organization</h2>
            <p className="text-sm text-gray-600">
              Switch organization from the dropdown in the top navbar. Organization
              profile is available from there.
            </p>
          </div>

          {message && (
            <p
              className={`text-sm ${message.startsWith("Profile") ? "text-green-600" : "text-red-600"}`}
              role="alert"
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="bg-primary-500 hover:bg-primary-700 text-white px-6 py-2 rounded-lg font-medium disabled:opacity-70 transition"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </form>
      </Card>
    </div>
  );
}
