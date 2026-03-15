import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useAuth } from "../store/AuthContext";
import { getApiErrorMessage } from "../utils/errorHandler";
import { STORAGE_KEYS } from "../config/constants";
import { getItem, setItem, removeItem } from "../utils/safeStorage";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname || "/dashboard";

  const [email, setEmail] = useState(() => getItem(STORAGE_KEYS.SAVED_REGISTER_EMAIL) || "");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState(() => getItem(STORAGE_KEYS.SAVED_REGISTER_NAME) || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saveDetails, setSaveDetails] = useState(() => getItem(STORAGE_KEYS.SAVE_REGISTER_PREF) === "true");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!email || !password) {
      setError("Please enter email and password");
      return;
    }

    setLoading(true);

    try {
      await register(email, password, fullName || undefined);
      if (saveDetails) {
        setItem(STORAGE_KEYS.SAVED_REGISTER_EMAIL, email);
        setItem(STORAGE_KEYS.SAVED_REGISTER_NAME, fullName || "");
        setItem(STORAGE_KEYS.SAVE_REGISTER_PREF, "true");
      } else {
        removeItem(STORAGE_KEYS.SAVED_REGISTER_EMAIL);
        removeItem(STORAGE_KEYS.SAVED_REGISTER_NAME);
        removeItem(STORAGE_KEYS.SAVE_REGISTER_PREF);
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Registration failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen flex items-center justify-center bg-gray-50">
      <form
        onSubmit={handleSubmit}
        className="bg-white shadow-lg rounded-lg p-8 w-[380px]"
      >
        <h2 className="text-2xl font-semibold mb-6 text-center">Create account</h2>

        <input
          type="text"
          autoComplete="name"
          placeholder="Full name (optional)"
          className="w-full border border-gray-300 rounded-lg px-4 py-2 mb-4 text-sm"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />

        <input
          type="email"
          autoComplete="email"
          placeholder="Email"
          className="w-full border border-gray-300 rounded-lg px-4 py-2 mb-2 text-sm"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <p className="text-xs text-gray-500 mb-4">
          A welcome email will be sent here. Check spam; <strong>@eximatic.tech</strong> addresses get the most reliable delivery.
        </p>

        <input
          type="password"
          autoComplete="new-password"
          placeholder="Password"
          className="w-full border border-gray-300 rounded-lg px-4 py-2 mb-4 text-sm"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <label className="flex items-center gap-2 mb-4 cursor-pointer">
          <input
            type="checkbox"
            checked={saveDetails}
            onChange={(e) => setSaveDetails(e.target.checked)}
            className="w-4 h-4 rounded border-gray-300 text-primary-500 focus:ring-primary-500"
          />
          <span className="text-sm text-gray-600">Save email and name on this device</span>
        </label>

        {error && (
          <div className="text-sm text-red-600 mb-4 space-y-1">
            <p>{error}</p>
            {(error.toLowerCase().includes("already exists") || error.toLowerCase().includes("already registered")) && (
              <p className="text-gray-600">
                <Link to="/" className="text-primary-600 font-medium hover:underline">Log in</Link> with this email or use a different email to register.
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-primary-500 hover:bg-primary-700 text-white py-2 rounded-lg font-medium"
        >
          {loading ? "Creating account..." : "Register"}
        </button>

        <p className="text-sm text-center mt-4">
          Already have an account?{" "}
          <Link to="/" className="text-primary-700 font-medium">
            Login
          </Link>
        </p>
      </form>
    </div>
  );
}
