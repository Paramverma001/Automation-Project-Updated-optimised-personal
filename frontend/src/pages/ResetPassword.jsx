import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { resetPassword } from "../services/authService";
import { getApiErrorMessage } from "../utils/errorHandler";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!token) {
      setError("Invalid or missing reset token");
      return;
    }

    if (!password) {
      setError("Please enter a new password");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long");
      return;
    }

    setLoading(true);

    try {
      await resetPassword(token, password);
      setSuccess(true);
      setTimeout(() => {
        navigate("/");
      }, 2000);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to reset password"));
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white shadow-lg rounded-lg p-8 w-[380px]">
          <h2 className="text-2xl font-semibold mb-4 text-center text-red-600">
            Invalid Reset Link
          </h2>
          <p className="text-sm text-gray-600 mb-6 text-center">
            This password reset link is invalid or has expired.
          </p>
          <Link
            to="/forgot-password"
            className="block w-full bg-primary-500 hover:bg-primary-700 text-white p-2 rounded text-center transition"
          >
            Request New Link
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex items-center justify-center bg-gray-50">
      <form
        onSubmit={handleSubmit}
        className="bg-white shadow-lg rounded-lg p-8 w-[380px]"
      >
        <h2 className="text-2xl font-semibold mb-2 text-center">
          Reset Password
        </h2>
        <p className="text-sm text-gray-600 mb-6 text-center">
          Enter your new password below.
        </p>

        {!success ? (
          <>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="New Password"
              className="w-full border border-gray-300 rounded p-2 mb-4"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <input
              type="password"
              autoComplete="new-password"
              placeholder="Confirm Password"
              className="w-full border border-gray-300 rounded p-2 mb-4"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />

            {error && (
              <p className="text-sm text-red-600 mb-4" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary-500 hover:bg-primary-700 text-white p-2 rounded transition disabled:opacity-70"
            >
              {loading ? "Resetting..." : "Reset Password"}
            </button>
          </>
        ) : (
          <div className="bg-green-50 border border-green-200 rounded p-4 mb-4">
            <p className="text-sm text-green-800">
              Password reset successful! Redirecting to login...
            </p>
          </div>
        )}

        <p className="text-sm text-center mt-4">
          <Link to="/" className="text-primary-700 font-medium">
            Back to Login
          </Link>
        </p>
      </form>
    </div>
  );
}
