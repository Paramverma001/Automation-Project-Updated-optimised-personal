import { useState } from "react";
import Card from "../components/ui/Card";

export default function Settings() {
  const [notifications, setNotifications] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(true);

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
              checked={notifications}
              onChange={(e) => setNotifications(e.target.checked)}
              className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
          </label>
          <label className="flex items-center justify-between py-2 cursor-pointer">
            <span className="text-sm text-gray-700">Email alerts for new bids</span>
            <input
              type="checkbox"
              checked={emailAlerts}
              onChange={(e) => setEmailAlerts(e.target.checked)}
              className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
          </label>
        </Card>

        <Card>
          <h2 className="text-lg font-medium text-gray-900 mb-4">Preferences</h2>
          <p className="text-sm text-gray-500">
            Additional settings will be connected to the backend when available.
          </p>
        </Card>
      </div>
    </div>
  );
}
