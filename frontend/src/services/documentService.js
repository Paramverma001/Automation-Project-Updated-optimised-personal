// Document Service - API calls for document management

import API from "./api";

/**
 * Get list of templates
 * @returns {Promise} List of document templates
 */
export const getTemplates = async () => {
  const response = await API.get("/templates");
  return response.data;
};

/**
 * Get single template details
 * @param {string} templateId - Template ID
 * @returns {Promise} Template details
 */
export const getTemplateById = async (templateId) => {
  const response = await API.get(`/templates/${templateId}`);
  return response.data;
};

/**
 * Create a new template (admin only)
 * @param {Object} templateData - Template data
 * @returns {Promise} Created template
 */
export const createTemplate = async (templateData) => {
  const response = await API.post("/templates", templateData);
  return response.data;
};

/**
 * Update template (admin only)
 * @param {string} templateId - Template ID
 * @param {Object} updateData - Template update data
 * @returns {Promise} Updated template
 */
export const updateTemplate = async (templateId, updateData) => {
  const response = await API.patch(`/templates/${templateId}`, updateData);
  return response.data;
};

/**
 * Generate document from template
 * @param {Object} generateData - Document generation data
 * @param {string} generateData.template_id - Template ID
 * @param {string} generateData.response_id - Response ID
 * @param {Object} generateData.data - Template variables
 * @returns {Promise} Generated document details
 */
export const generateDocument = async (generateData) => {
  const response = await API.post("/documents/generate", generateData);
  return response.data;
};

/**
 * Get document details
 * @param {string} documentId - Document ID
 * @returns {Promise} Document details
 */
export const getDocumentById = async (documentId) => {
  const response = await API.get(`/documents/${documentId}`);
  return response.data;
};

/**
 * Get document preview URL
 * @param {string} documentId - Document ID
 * @returns {Promise} Preview URL
 */
export const getDocumentPreview = async (documentId) => {
  const response = await API.get(`/documents/${documentId}/preview`);
  return response.data;
};

/**
 * Download document
 * @param {string} documentId - Document ID
 * @returns {Promise} Blob data for download
 */
export const downloadDocument = async (documentId) => {
  const response = await API.get(`/documents/${documentId}/download`, {
    responseType: 'blob'
  });
  
  // Create download link
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  
  // Get filename from Content-Disposition header if available
  const contentDisposition = response.headers['content-disposition'];
  let filename = 'document.pdf';
  if (contentDisposition) {
    const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(contentDisposition);
    if (matches && matches[1]) {
      filename = matches[1].replace(/['"]/g, '');
    }
  }
  
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
  
  return { success: true, filename };
};

/**
 * Upload document file
 * @param {string} responseId - Response ID
 * @param {File} file - File to upload
 * @param {string} documentType - Type of document (technical, financial, etc.)
 * @returns {Promise} Upload result
 */
export const uploadDocument = async (responseId, file, documentType) => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('document_type', documentType);
  formData.append('response_id', responseId);
  
  const response = await API.post("/documents/upload", formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  
  return response.data;
};

/**
 * Delete document
 * @param {string} documentId - Document ID
 * @returns {Promise} Deletion confirmation
 */
export const deleteDocument = async (documentId) => {
  const response = await API.delete(`/documents/${documentId}`);
  return response.data;
};
