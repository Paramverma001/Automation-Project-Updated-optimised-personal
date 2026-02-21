import { useEffect, useState } from "react";
import { useOrganisation } from "../store/OrganisationContext";
import * as organisationService from "../services/organisationService";
import { getApiErrorMessage } from "../utils/errorHandler";
import Card from "../components/ui/Card";
import { Plus, X, Building2 } from "lucide-react";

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

  const handleCreateOrganization = async (e) => {
    e.preventDefault();
    setCreateError("");
    setCreating(true);

    try {
      // Prepare data - only send fields that have values
      const payload = {
        name: formData.name,
        organization_type: formData.organization_type,
        country: formData.country || "India",
      };

      // Add optional fields if provided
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
      // Refresh organizations list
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

      {/* Create Organization Form Modal */}
      {showCreateForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">Create New Organization</h2>
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm(false);
                  setCreateError("");
                }}
                className="text-gray-500 hover:text-gray-700"
              >
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleCreateOrganization} className="space-y-4">
              {/* Required Fields */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Organization Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  placeholder="e.g. Acme Corporation Pvt Ltd"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Organization Type <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={formData.organization_type}
                  onChange={(e) => setFormData({ ...formData, organization_type: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                >
                  <option value="PRIVATE">Private Limited</option>
                  <option value="PUBLIC">Public Limited</option>
                  <option value="PARTNERSHIP">Partnership</option>
                  <option value="PROPRIETORSHIP">Proprietorship</option>
                  <option value="MSE">Micro/Small Enterprise</option>
                  <option value="STARTUP">Startup</option>
                </select>
              </div>

              {/* Contact Information */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="contact@example.com"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="+91 1234567890"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Website</label>
                <input
                  type="url"
                  value={formData.website}
                  onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  placeholder="https://www.example.com"
                />
              </div>

              {/* Address */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                <textarea
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  rows="2"
                  placeholder="Street address"
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                  <input
                    type="text"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Pincode</label>
                  <input
                    type="text"
                    value={formData.pincode}
                    onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                <input
                  type="text"
                  value={formData.country}
                  onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                />
              </div>

              {/* Tax Information */}
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">GSTIN</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={formData.gstin}
                    onChange={(e) => setFormData({ ...formData, gstin: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="15 characters"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">PAN</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={formData.pan}
                    onChange={(e) => setFormData({ ...formData, pan: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="10 characters"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Registration Number</label>
                  <input
                    type="text"
                    value={formData.registration_number}
                    onChange={(e) => setFormData({ ...formData, registration_number: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              {/* MSME & Startup */}
              <div className="space-y-3">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.is_msme}
                    onChange={(e) => setFormData({ ...formData, is_msme: e.target.checked })}
                    className="rounded"
                  />
                  <span className="text-sm font-medium text-gray-700">MSME Registered</span>
                </label>
                {formData.is_msme && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">MSME Certificate Number</label>
                    <input
                      type="text"
                      value={formData.msme_certificate_number}
                      onChange={(e) => setFormData({ ...formData, msme_certificate_number: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    />
                  </div>
                )}

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.is_startup}
                    onChange={(e) => setFormData({ ...formData, is_startup: e.target.checked })}
                    className="rounded"
                  />
                  <span className="text-sm font-medium text-gray-700">Startup (DPIIT Registered)</span>
                </label>
                {formData.is_startup && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">DPIIT Number</label>
                    <input
                      type="text"
                      value={formData.dpiit_number}
                      onChange={(e) => setFormData({ ...formData, dpiit_number: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    />
                  </div>
                )}
              </div>

              {/* Financial */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Annual Turnover (₹)</label>
                  <input
                    type="number"
                    value={formData.annual_turnover}
                    onChange={(e) => setFormData({ ...formData, annual_turnover: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Year of Establishment</label>
                  <input
                    type="number"
                    min="1900"
                    max="2100"
                    value={formData.year_of_establishment}
                    onChange={(e) => setFormData({ ...formData, year_of_establishment: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="2020"
                  />
                </div>
              </div>

              {createError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded text-sm">
                  {createError}
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button
                  type="submit"
                  disabled={creating || !formData.name}
                  className="flex-1 bg-primary-500 hover:bg-primary-600 text-white py-2 rounded-lg font-medium disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create Organization"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm(false);
                    setCreateError("");
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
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
    </div>
  );
}
