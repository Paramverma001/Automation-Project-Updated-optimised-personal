import { useState } from "react";
import { Link } from "react-router-dom";
import { requestPasswordReset } from "../services/authService";
import { getApiErrorMessage } from "../utils/errorHandler";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess(false);

    if (!email) {
      setError("Please enter your email address");
      return;
    }

    setLoading(true);

    try {
      await requestPasswordReset(email);
      setSuccess(true);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to send reset email"));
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
        <h2 className="text-2xl font-semibold mb-2 text-center">
          Forgot Password
        </h2>
        <p className="text-sm text-gray-600 mb-6 text-center">
          Enter your email address and we'll send you a password reset link.
        </p>
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mb-4 text-center">
          Use your <strong>@eximatic.tech</strong> email to receive the reset link (required for current email setup).
        </p>

        {!success ? (
          <>
            <input
              type="email"
              autoComplete="email"
              placeholder="Email"
              className="w-full border border-gray-300 rounded p-2 mb-4"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
              {loading ? "Sending..." : "Send Reset Link"}
            </button>
          </>
        ) : (
          <div className="bg-green-50 border border-green-200 rounded p-4 mb-4">
            <p className="text-sm text-green-800">
              Password reset link has been sent to your email. Please check your inbox and spam folder.
            </p>
            <p className="text-xs text-green-700 mt-2">Using an address other than @eximatic.tech? You won't receive the email—use your @eximatic.tech account.</p>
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
