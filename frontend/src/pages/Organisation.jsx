import { useEffect, useState } from "react";
import { useOrganisation } from "../store/OrganisationContext";
import * as organisationService from "../services/organisationService";
import { getApiErrorMessage } from "../utils/errorHandler";
import Card from "../components/ui/Card";
import { Plus, X, Building2, ArrowLeft, Mail, Phone, Globe, MapPin, FileText, Award, IndianRupee } from "lucide-react";

export default function Organisation() {
  const { organisations, selected, loading, fetchOrganisations, fetchError } = useOrganisation();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [formData, setFormData] = useState({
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

  useEffect(() => {
    fetchOrganisations();
  }, [fetchOrganisations]);

  const handleChange = (key, options = {}) => (e) => {
    let value = e.target.value;
    if (options.digitsOnly) value = value.replace(/\D/g, "");
    if (options.maxLength != null) value = value.slice(0, options.maxLength);
    if (options.uppercase) value = value.toUpperCase();
    if (options.alphanumeric) value = value.replace(/[^A-Za-z0-9]/g, "");
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleCreateOrganization = async (e) => {
    e.preventDefault();
    setCreateError("");

    if (formData.phone && formData.phone.replace(/\D/g, "").length !== 10) {
      setCreateError("Phone number must be exactly 10 digits.");
      return;
    }
    if (formData.pincode && formData.pincode.replace(/\D/g, "").length !== 6) {
      setCreateError("Pincode must be exactly 6 digits.");
      return;
    }
    if (formData.gstin && formData.gstin.length !== 15) {
      setCreateError("GSTIN must be exactly 15 characters.");
      return;
    }
    if (formData.pan && formData.pan.length !== 10) {
      setCreateError("PAN must be exactly 10 characters.");
      return;
    }
    if (formData.year_of_establishment) {
      const yr = parseInt(formData.year_of_establishment, 10);
      if (isNaN(yr) || yr < 1900 || yr > 2100) {
        setCreateError("Year of establishment must be between 1900 and 2100.");
        return;
      }
    }
    if (formData.annual_turnover) {
      const amt = parseFloat(formData.annual_turnover);
      if (isNaN(amt) || amt < 0) {
        setCreateError("Annual turnover must be a valid positive number.");
        return;
      }
    }

    setCreating(true);
    try {
      // Prepare data - only send fields that have values
      const payload = {
        name: formData.name,
        organization_type: formData.organization_type,
        country: formData.country || "India",
      };

      if (formData.email) payload.email = formData.email;
      if (formData.address) payload.address = formData.address;
      if (formData.city) payload.city = formData.city;
      if (formData.state) payload.state = formData.state;
      if (formData.pincode) payload.pincode = formData.pincode;
      if (formData.phone) payload.phone = formData.phone;
      if (formData.website) payload.website = formData.website;
      if (formData.registration_number) payload.registration_number = formData.registration_number;
      if (formData.gstin) payload.gstin = formData.gstin;
      if (formData.pan) payload.pan = formData.pan;
      if (formData.is_msme) {
        payload.is_msme = true;
        if (formData.msme_certificate_number) payload.msme_certificate_number = formData.msme_certificate_number;
      }
      if (formData.is_startup) {
        payload.is_startup = true;
        if (formData.dpiit_number) payload.dpiit_number = formData.dpiit_number;
      }
      if (formData.annual_turnover) payload.annual_turnover = parseFloat(formData.annual_turnover);
      if (formData.year_of_establishment) payload.year_of_establishment = parseInt(formData.year_of_establishment);

      await organisationService.createOrganization(payload);
      setShowCreateForm(false);
      setFormData({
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
      await fetchOrganisations();
    } catch (err) {
      setCreateError(getApiErrorMessage(err, "Failed to create organization"));
    } finally {
      setCreating(false);
    }
  };

  if (loading && organisations.length === 0 && !fetchError) {
    return (
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold text-gray-900 mb-8">Organization profile</h1>
        <p className="text-gray-500">Loading...</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      {!showCreateForm && (
      <>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 mb-2">Organization profile</h1>
          <p className="text-gray-500">
            View and manage your organization. Data is loaded from FastAPI.
          </p>
        </div>
        {/* Create Organization Button - Prominent */}
        <button
          type="button"
          onClick={() => setShowCreateForm(true)}
          className="inline-flex items-center gap-2 px-6 py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-medium shadow-sm hover:shadow-md transition"
        >
          <Plus size={20} />
          Create Organization
        </button>
      </div>

      {fetchError && (
        <div className="mb-6 p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm" role="alert">
          <p className="font-medium">Could not load organizations</p>
          <p className="mt-1">{fetchError}</p>
          <p className="mt-2 text-amber-700">
            From the project root run <code className="bg-amber-100 px-1 rounded">./run-backend.sh</code> (or <code className="bg-amber-100 px-1 rounded">TESTING=1 ./run-backend.sh</code> without MySQL). Keep <code className="bg-amber-100 px-1 rounded">VITE_API_BASE_URL=/api/v1</code> in frontend <code className="bg-amber-100 px-1 rounded">.env</code> so the dev server proxies to the backend.
          </p>
          <button
            type="button"
            onClick={() => fetchOrganisations()}
            className="mt-3 px-3 py-1.5 text-sm font-medium bg-amber-100 hover:bg-amber-200 text-amber-800 rounded"
          >
            Retry
          </button>
        </div>
      )}

      {selected ? (
        <Card>
          <h2 className="text-lg font-medium text-gray-900 mb-4">{selected.name}</h2>
          <dl className="space-y-2 text-sm">
            {selected.id != null && (
              <div>
                <dt className="text-gray-500">ID</dt>
                <dd className="text-gray-900">{selected.id ?? selected.organisation_id}</dd>
              </div>
            )}
            {selected.description && (
              <div>
                <dt className="text-gray-500">Description</dt>
                <dd className="text-gray-900">{selected.description}</dd>
              </div>
            )}
          </dl>
          <p className="text-sm text-gray-500 mt-6">
            Further organization settings will be available when the backend exposes them.
          </p>
        </Card>
      ) : (
        <Card>
          <div className="text-center py-8">
            <Building2 className="mx-auto h-16 w-16 text-gray-400 mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No Organization Found</h3>
            <p className="text-gray-500 mb-6">
              You don't have any organizations yet. Create your first organization to get started.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-medium shadow-sm hover:shadow-md transition"
            >
              <Plus size={20} />
              Create Your First Organization
            </button>
          </div>
        </Card>
      )}

      {organisations.length > 1 && (
        <Card className="mt-6">
          <h2 className="text-lg font-medium text-gray-900 mb-3">Your organizations</h2>
          <ul className="space-y-2">
            {organisations.map((org) => {
              const id = org.id ?? org.organisation_id;
              return (
                <li key={id} className="text-sm text-gray-700">
                  {org.name}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      </>
      )}

      {/* Create Organization Form - Profile-style layout */}
      {showCreateForm && (
        <div className="max-w-4xl mx-auto">
          {/* Cover / Header - matches Profile */}
          <div className="relative h-32 sm:h-40 rounded-t-xl bg-gradient-to-br from-primary-500 via-primary-600 to-primary-900 overflow-hidden">
            <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23ffffff\' fill-opacity=\'0.05\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E')] opacity-60" />
          </div>

          {/* Form card - overlaps cover */}
          <div className="relative px-6 sm:px-8 -mt-16 sm:-mt-20">
            <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
              {/* Header row */}
              <div className="px-6 sm:px-8 pt-6 pb-4 border-b border-gray-100">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center text-2xl sm:text-3xl font-bold text-primary-700 bg-primary-50 ring-2 ring-gray-100">
                      <Building2 className="h-8 w-8 sm:h-10 sm:w-10 text-primary-600" />
                    </div>
                    <div>
                      <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Create New Organization</h1>
                      <p className="text-sm text-gray-500 mt-0.5">Add your organization details below</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setShowCreateForm(false); setCreateError(""); }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>
                </div>
              </div>

              <form onSubmit={handleCreateOrganization} className="divide-y divide-gray-100">
                {/* Basic Information */}
                <div className="px-6 sm:px-8 py-6">
                  <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">
                    Basic Information
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Organization Name <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                          type="text"
                          required
                          maxLength={150}
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                          placeholder="e.g. Acme Corporation Pvt Ltd"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Organization Type <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        value={formData.organization_type}
                        onChange={(e) => setFormData({ ...formData, organization_type: e.target.value })}
                        className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                      >
                        <option value="PRIVATE">Private Limited</option>
                        <option value="PUBLIC">Public Limited</option>
                        <option value="PARTNERSHIP">Partnership</option>
                        <option value="PROPRIETORSHIP">Proprietorship</option>
                        <option value="MSE">Micro/Small Enterprise</option>
                        <option value="STARTUP">Startup</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Contact Information */}
                <div className="px-6 sm:px-8 py-6">
                  <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">
                    Contact Information
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                          type="email"
                          maxLength={100}
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                          placeholder="contact@example.com"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Phone</label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={formData.phone}
                          onChange={handleChange("phone", { digitsOnly: true, maxLength: 10 })}
                          className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                          placeholder="10-digit mobile number"
                          title="Enter 10-digit phone number"
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">Numbers only, 10 digits</p>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Website</label>
                      <div className="relative">
                        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                          type="url"
                          maxLength={200}
                          value={formData.website}
                          onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                          className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                          placeholder="https://www.example.com"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Address */}
                <div className="px-6 sm:px-8 py-6">
                  <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">
                    Address
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Street Address</label>
                      <div className="relative">
                        <MapPin className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                        <textarea
                          maxLength={300}
                          value={formData.address}
                          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                          className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors resize-none"
                          rows="2"
                          placeholder="Street address"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">City</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={formData.city}
                        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                        className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                        placeholder="City name"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">State</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={formData.state}
                        onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                        className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                        placeholder="State"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Pincode</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={formData.pincode}
                        onChange={handleChange("pincode", { digitsOnly: true, maxLength: 6 })}
                        className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                        placeholder="6-digit pincode"
                        title="Enter 6-digit pincode"
                      />
                      <p className="text-xs text-gray-500 mt-1">Numbers only, 6 digits</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Country</label>
                      <input
                        type="text"
                        maxLength={60}
                        value={formData.country}
                        onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                        className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                        placeholder="Country"
                      />
                    </div>
                  </div>
                </div>

                {/* Tax Information */}
                <div className="px-6 sm:px-8 py-6">
                  <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">
                    Tax & Registration
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">GSTIN</label>
                      <div className="relative">
                        <FileText className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                          type="text"
                          maxLength={15}
                          value={formData.gstin}
                          onChange={handleChange("gstin", { uppercase: true, alphanumeric: true, maxLength: 15 })}
                          className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                          placeholder="15-character GSTIN"
                          title="15 alphanumeric characters"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">PAN</label>
                      <input
                        type="text"
                        maxLength={10}
                        value={formData.pan}
                        onChange={handleChange("pan", { uppercase: true, alphanumeric: true, maxLength: 10 })}
                        className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                        placeholder="10-character PAN"
                        title="10 alphanumeric characters (e.g. ABCDE1234F)"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Registration Number</label>
                      <input
                        type="text"
                        maxLength={50}
                        value={formData.registration_number}
                        onChange={(e) => setFormData({ ...formData, registration_number: e.target.value })}
                        className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                        placeholder="Registration number"
                      />
                    </div>
                  </div>
                </div>

                {/* MSME & Startup */}
                <div className="px-6 sm:px-8 py-6">
                  <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">
                    Certifications
                  </h2>
                  <div className="space-y-4">
                    <label className="flex items-center gap-3 px-4 py-3 rounded-lg border border-gray-200 bg-gray-50/50 hover:bg-gray-50 cursor-pointer transition-colors">
                      <input
                        type="checkbox"
                        checked={formData.is_msme}
                        onChange={(e) => setFormData({ ...formData, is_msme: e.target.checked })}
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <Award className="h-4 w-4 text-gray-500" />
                      <span className="text-sm font-medium text-gray-700">MSME Registered</span>
                    </label>
                    {formData.is_msme && (
                      <div className="ml-7">
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">MSME Certificate Number</label>
                        <input
                          type="text"
                          maxLength={30}
                          value={formData.msme_certificate_number}
                          onChange={(e) => setFormData({ ...formData, msme_certificate_number: e.target.value })}
                          className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                          placeholder="Certificate number"
                        />
                      </div>
                    )}

                    <label className="flex items-center gap-3 px-4 py-3 rounded-lg border border-gray-200 bg-gray-50/50 hover:bg-gray-50 cursor-pointer transition-colors">
                      <input
                        type="checkbox"
                        checked={formData.is_startup}
                        onChange={(e) => setFormData({ ...formData, is_startup: e.target.checked })}
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <Award className="h-4 w-4 text-gray-500" />
                      <span className="text-sm font-medium text-gray-700">Startup (DPIIT Registered)</span>
                    </label>
                    {formData.is_startup && (
                      <div className="ml-7">
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">DPIIT Number</label>
                        <input
                          type="text"
                          maxLength={30}
                          value={formData.dpiit_number}
                          onChange={(e) => setFormData({ ...formData, dpiit_number: e.target.value })}
                          className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                          placeholder="DPIIT registration number"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Financial */}
                <div className="px-6 sm:px-8 py-6">
                  <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">
                    Financial Information
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Annual Turnover (₹)</label>
                      <div className="relative">
                        <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                          type="text"
                          inputMode="decimal"
                          value={formData.annual_turnover}
                          onChange={(e) => {
                            const v = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
                            setFormData((prev) => ({ ...prev, annual_turnover: v }));
                          }}
                          className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                          placeholder="0"
                          title="Numbers only (e.g. 5000000)"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Year of Establishment</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={formData.year_of_establishment}
                        onChange={handleChange("year_of_establishment", { digitsOnly: true, maxLength: 4 })}
                        className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50/50 hover:bg-gray-50 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
                        placeholder="e.g. 2020"
                        title="4-digit year (1900-2100)"
                      />
                    </div>
                  </div>
                </div>

                {/* Message + Actions */}
                <div className="px-6 sm:px-8 py-6 bg-gray-50/50">
                  {createError && (
                    <div className="flex items-center gap-2 mb-4 px-4 py-3 rounded-lg text-sm text-red-800 bg-red-50 border border-red-200" role="alert">
                      <X className="h-5 w-5 shrink-0" />
                      {createError}
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      disabled={creating || !formData.name}
                      className="px-6 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-lg shadow-sm hover:shadow transition-all disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                      {creating ? "Creating..." : "Create Organization"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowCreateForm(false); setCreateError(""); }}
                      disabled={creating}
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
      )}
    </div>
  );
}
