import API from "./api";

/** @returns {Promise<{ categories: Array<{id,label,description,typical_formats}> }>} */
export const getTenderChecklist = async () => {
  const { data } = await API.get("/tender-vault/checklist");
  return data;
};

/** @returns {Promise<{ values: string[] }>} */
export const getTenderVaultCategoryKeys = async () => {
  const { data } = await API.get("/tender-vault/document-categories");
  return data;
};

/** @returns {Promise<{ data: Array }>} */
export const listTenderVaultDocuments = async () => {
  const { data } = await API.get("/tender-vault/documents");
  return data;
};

/**
 * @param {File} file
 * @param {string} category
 * @param {string} [notes]
 */
export const uploadTenderVaultDocument = async (file, category, notes = "") => {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("category", category);
  fd.append("notes", notes || "");
  const { data } = await API.post("/tender-vault/documents", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
};

export const deleteTenderVaultDocument = async (docId) => {
  const { data } = await API.delete(`/tender-vault/documents/${docId}`);
  return data;
};

/** Download vault file using auth; triggers browser download. */
export const downloadVaultFile = async (storageKey, filename) => {
  if (!storageKey) return;
  const { data } = await API.get(`/tender-vault/files/${storageKey}`, {
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(new Blob([data]));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "document";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
};

/** Copy attached to a bid response (path like `{responseMongoId}/{filename}`). */
export const downloadResponseTenderAttachment = async (responseAttachmentPath, filename) => {
  if (!responseAttachmentPath) return;
  const { data } = await API.get(`/tender-vault/response-attachments/${responseAttachmentPath}`, {
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(new Blob([data]));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "document";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
};
