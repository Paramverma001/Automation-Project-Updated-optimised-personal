import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useAuth } from "../store/AuthContext";
import * as organisationService from "../services/organisationService";
import { getApiErrorMessage } from "../utils/errorHandler";
import { User, Building2, ArrowLeft, Eye, EyeOff } from "lucide-react";

import { STORAGE_KEYS } from "../config/constants";
import { getItem, setItem, removeItem } from "../utils/safeStorage";

const LOGIN_AS_USER = "user";
const LOGIN_AS_ORGANIZATION = "organization";

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname || "/dashboard";

  const [loginAs, setLoginAs] = useState(LOGIN_AS_USER);
  const [showOrgRegistration, setShowOrgRegistration] = useState(false);
  const [email, setEmail] = useState(() => getItem(STORAGE_KEYS.SAVED_EMAIL) || "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saveEmail, setSaveEmail] = useState(() => getItem(STORAGE_KEYS.SAVE_EMAIL_PREF) === "true");

  const [registering, setRegistering] = useState(false);
  const [orgFormData, setOrgFormData] = useState({
    name: "",
    organization_type: "PRIVATE",
    email: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    country: "India",
    phone: "",
    website: "",
    registration_number: "",
    gstin: "",
    pan: "",
    is_msme: false,
    msme_certificate_number: "",
    is_startup: false,
    dpiit_number: "",
    annual_turnover: "",
    year_of_establishment: "",
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(email, password);
      if (saveEmail && email) {
        setItem(STORAGE_KEYS.SAVED_EMAIL, email);
        setItem(STORAGE_KEYS.SAVE_EMAIL_PREF, "true");
      } else {
        removeItem(STORAGE_KEYS.SAVED_EMAIL);
        removeItem(STORAGE_KEYS.SAVE_EMAIL_PREF);
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Login failed"));
    } finally {
      setLoading(false);
    }
  };

  const handleOrgRegistration = async (e) => {
    e.preventDefault();
    setError("");
    setRegistering(true);

    try {
      if (!user) {
        setError("Please login first to register an organization");
        setShowOrgRegistration(false);
        return;
      }

      const payload = {
        name: orgFormData.name,
        organization_type: orgFormData.organization_type,
        country: orgFormData.country || "India",
      };

      if (orgFormData.email) payload.email = orgFormData.email;
      if (orgFormData.address) payload.address = orgFormData.address;
      if (orgFormData.city) payload.city = orgFormData.city;
      if (orgFormData.state) payload.state = orgFormData.state;
      if (orgFormData.pincode) payload.pincode = orgFormData.pincode;
      if (orgFormData.phone) payload.phone = orgFormData.phone;
      if (orgFormData.website) payload.website = orgFormData.website;
      if (orgFormData.registration_number) payload.registration_number = orgFormData.registration_number;
      if (orgFormData.gstin) payload.gstin = orgFormData.gstin;
      if (orgFormData.pan) payload.pan = orgFormData.pan;
      if (orgFormData.is_msme) {
        payload.is_msme = true;
        if (orgFormData.msme_certificate_number) payload.msme_certificate_number = orgFormData.msme_certificate_number;
      }
      if (orgFormData.is_startup) {
        payload.is_startup = true;
        if (orgFormData.dpiit_number) payload.dpiit_number = orgFormData.dpiit_number;
      }
      if (orgFormData.annual_turnover) payload.annual_turnover = parseFloat(orgFormData.annual_turnover);
      if (orgFormData.year_of_establishment) payload.year_of_establishment = parseInt(orgFormData.year_of_establishment);

      await organisationService.createOrganization(payload);
      navigate("/organization", { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to register organization"));
    } finally {
      setRegistering(false);
    }
  };

  // Show organization registration form when Organization is selected or Register Organization is clicked
  if (showOrgRegistration || loginAs === LOGIN_AS_ORGANIZATION) {
    return (
      <div className="min-h-screen bg-gray-50 py-8 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="bg-white shadow-lg rounded-lg p-6 md:p-8">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-2xl font-semibold text-gray-900">Register Your Organization</h1>
                <p className="text-sm text-gray-500 mt-1">Fill in your organization details to get started</p>
              </div>
              <button
                onClick={() => {
                  setShowOrgRegistration(false);
                  setLoginAs(LOGIN_AS_USER);
                  setError("");
                }}
                className="text-gray-400 hover:text-gray-600 transition"
                title="Back to Login"
              >
                <ArrowLeft size={24} />
              </button>
            </div>

            {!user && (
              <div className="mb-6 p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-sm">
                <p className="font-medium">Login Required</p>
                <p className="mt-1">Please login first to register an organization.</p>
                <button
                  onClick={() => {
                    setShowOrgRegistration(false);
                    setLoginAs(LOGIN_AS_USER);
                  }}
                  className="mt-2 text-primary-600 hover:underline font-medium"
                >
                  Go to Login →
                </button>
              </div>
            )}

            <form onSubmit={handleOrgRegistration} className="space-y-6">
              {/* Required Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Organization Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={orgFormData.name}
                    onChange={(e) => setOrgFormData({ ...orgFormData, name: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    placeholder="e.g. Acme Corporation Pvt Ltd"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Organization Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={orgFormData.organization_type}
                    onChange={(e) => setOrgFormData({ ...orgFormData, organization_type: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  >
                    <option value="PRIVATE">Private Limited</option>
                    <option value="PUBLIC">Public Limited</option>
                    <option value="PARTNERSHIP">Partnership</option>
                    <option value="PROPRIETORSHIP">Proprietorship</option>
                    <option value="MSE">Micro/Small Enterprise</option>
                    <option value="STARTUP">Startup</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                  <input
                    type="text"
                    value={orgFormData.country}
                    onChange={(e) => setOrgFormData({ ...orgFormData, country: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
              </div>

              {/* Contact Information */}
              <div className="border-t pt-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Contact Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                    <input
                      type="email"
                      value={orgFormData.email}
                      onChange={(e) => setOrgFormData({ ...orgFormData, email: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="contact@example.com"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                    <input
                      type="tel"
                      value={orgFormData.phone}
                      onChange={(e) => setOrgFormData({ ...orgFormData, phone: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="+91 1234567890"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Website</label>
                    <input
                      type="url"
                      value={orgFormData.website}
                      onChange={(e) => setOrgFormData({ ...orgFormData, website: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="https://www.example.com"
                    />
                  </div>
                </div>
              </div>

              {/* Address */}
              <div className="border-t pt-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Address</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Street Address</label>
                    <textarea
                      value={orgFormData.address}
                      onChange={(e) => setOrgFormData({ ...orgFormData, address: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      rows="2"
                      placeholder="Street address"
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                      <input
                        type="text"
                        value={orgFormData.city}
                        onChange={(e) => setOrgFormData({ ...orgFormData, city: e.target.value })}
                        className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                      <input
                        type="text"
                        value={orgFormData.state}
                        onChange={(e) => setOrgFormData({ ...orgFormData, state: e.target.value })}
                        className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Pincode</label>
                      <input
                        type="text"
                        value={orgFormData.pincode}
                        onChange={(e) => setOrgFormData({ ...orgFormData, pincode: e.target.value })}
                        className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Tax Information */}
              <div className="border-t pt-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Tax & Registration Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">GSTIN</label>
                    <input
                      type="text"
                      maxLength={15}
                      value={orgFormData.gstin}
                      onChange={(e) => setOrgFormData({ ...orgFormData, gstin: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="15 characters"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">PAN</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={orgFormData.pan}
                      onChange={(e) => setOrgFormData({ ...orgFormData, pan: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="10 characters"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Registration Number</label>
                    <input
                      type="text"
                      value={orgFormData.registration_number}
                      onChange={(e) => setOrgFormData({ ...orgFormData, registration_number: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {/* MSME & Startup */}
              <div className="border-t pt-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Certifications</h3>
                <div className="space-y-4">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={orgFormData.is_msme}
                      onChange={(e) => setOrgFormData({ ...orgFormData, is_msme: e.target.checked })}
                      className="w-4 h-4 rounded border-gray-300 text-primary-500 focus:ring-primary-500"
                    />
                    <span className="text-sm font-medium text-gray-700">MSME Registered</span>
                  </label>
                  {orgFormData.is_msme && (
                    <div className="ml-7">
                      <label className="block text-sm font-medium text-gray-700 mb-1">MSME Certificate Number</label>
                      <input
                        type="text"
                        value={orgFormData.msme_certificate_number}
                        onChange={(e) => setOrgFormData({ ...orgFormData, msme_certificate_number: e.target.value })}
                        className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                  )}

                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={orgFormData.is_startup}
                      onChange={(e) => setOrgFormData({ ...orgFormData, is_startup: e.target.checked })}
                      className="w-4 h-4 rounded border-gray-300 text-primary-500 focus:ring-primary-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Startup (DPIIT Registered)</span>
                  </label>
                  {orgFormData.is_startup && (
                    <div className="ml-7">
                      <label className="block text-sm font-medium text-gray-700 mb-1">DPIIT Number</label>
                      <input
                        type="text"
                        value={orgFormData.dpiit_number}
                        onChange={(e) => setOrgFormData({ ...orgFormData, dpiit_number: e.target.value })}
                        className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Financial Information */}
              <div className="border-t pt-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Financial Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Annual Turnover (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={orgFormData.annual_turnover}
                      onChange={(e) => setOrgFormData({ ...orgFormData, annual_turnover: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Year of Establishment</label>
                    <input
                      type="number"
                      min="1900"
                      max="2100"
                      value={orgFormData.year_of_establishment}
                      onChange={(e) => setOrgFormData({ ...orgFormData, year_of_establishment: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="2020"
                    />
                  </div>
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg text-sm">
                  {error}
                </div>
              )}

              {/* Submit Button */}
              <div className="flex gap-4 pt-4 border-t">
                <button
                  type="submit"
                  disabled={registering || !orgFormData.name || !user}
                  className="flex-1 bg-primary-500 hover:bg-primary-600 text-white py-3 rounded-lg font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {registering ? "Registering..." : "Register Organization"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowOrgRegistration(false);
                    setLoginAs(LOGIN_AS_USER);
                    setError("");
                  }}
                  className="px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700 font-medium transition"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white shadow-lg rounded-lg p-8 w-[400px]">
        <h2 className="text-2xl font-semibold mb-2 text-center">
          Login to Your Account
        </h2>
        <p className="text-sm text-gray-500 text-center mb-6">
          Choose how you want to sign in
        </p>

        {/* Note: Organizations don't have separate login - users login and access their organizations */}
        <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
          <p className="font-medium">Note:</p>
          <p>All users login with email/password. After login, you can access and manage your organizations.</p>
        </div>

        <form onSubmit={handleSubmit}>
          <input
            type="email"
            autoComplete="email"
            placeholder="Email"
            className="w-full border border-gray-300 rounded p-2 mb-4"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <div className="relative mb-4">
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Password"
              className="w-full border border-gray-300 rounded p-2 pr-10"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 px-3 flex items-center text-gray-500 hover:text-gray-700"
              tabIndex={-1}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <label className="flex items-center gap-2 mb-4 cursor-pointer">
            <input
              type="checkbox"
              checked={saveEmail}
              onChange={(e) => setSaveEmail(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-primary-500 focus:ring-primary-500"
            />
            <span className="text-sm text-gray-600">Save email on this device</span>
          </label>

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
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>

        <div className="text-center mt-4">
          <Link
            to="/forgot-password"
            className="text-sm text-primary-700 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <p className="text-sm text-center mt-4">
          New user?{" "}
          <Link to="/register" className="text-primary-700 font-medium">
            Register
          </Link>
        </p>
        <p className="text-sm text-center mt-2">
          Want to register an organization?{" "}
          <button
            type="button"
            onClick={() => setShowOrgRegistration(true)}
            className="text-primary-700 font-medium hover:underline"
          >
            Register Organization
          </button>
        </p>
      </div>
    </div>
  );
}
