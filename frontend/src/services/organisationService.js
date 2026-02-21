import API from "./api";

// Backend paths: must match FastAPI router prefix /api/v1 + /organizations (plural)
const ORGS_PATH = "/organizations";

/**
 * List organizations – GET /organizations
 * Backend response: { success, data: [...], message }
 */
export const getOrganizations = async (skip = 0, limit = 100) => {
  const res = await API.get(ORGS_PATH, { params: { skip, limit } });
  const raw = res.data?.data ?? res.data;
  return Array.isArray(raw) ? raw : [];
};

/**
 * Single organization – GET /organizations/{id}
 */
export const getOrganization = async (id) => {
  const res = await API.get(`${ORGS_PATH}/${id}`);
  return res.data?.data ?? res.data;
};

/**
 * Create organization – POST /organizations
 * Body: { name, organization_type, email, address, city, state, pincode, country, phone, website, gstin, pan, registration_number, is_msme, is_startup, msme_certificate_number, dpiit_number, annual_turnover, year_of_establishment }
 */
export const createOrganization = async (organizationData) => {
  const res = await API.post(ORGS_PATH, organizationData);
  return res.data?.data ?? res.data;
};

/**
 * Update organization – PATCH /organizations/{id}
 */
export const updateOrganization = async (id, organizationData) => {
  const res = await API.patch(`${ORGS_PATH}/${id}`, organizationData);
  return res.data?.data ?? res.data;
};
