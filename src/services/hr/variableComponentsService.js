import axiosInstance from "../../utils/axiosInstance";

const base = "api/variable-components";
const endpoint = (name) => `${base}/${name}-api.php`;
const unwrap = (response) => response.data;

export const listComponents = () => axiosInstance.get(endpoint("components")).then(unwrap);
export const createComponent = (payload) => axiosInstance.post(endpoint("components"), payload).then(unwrap);
export const updateComponent = (payload) => axiosInstance.patch(endpoint("components"), payload).then(unwrap);
export const listSettings = (componentId) => axiosInstance.get(endpoint("settings"), { params: { component_id: componentId } }).then(unwrap);
export const createSettings = (payload) => axiosInstance.post(endpoint("settings"), payload).then(unwrap);
export const listItems = (params) => axiosInstance.get(endpoint("items"), { params }).then(unwrap);
export const addItems = (payload) => axiosInstance.post(endpoint("items"), payload).then(unwrap);
export const saveItem = (payload) => axiosInstance.patch(endpoint("items"), payload).then(unwrap);
export const removeItem = (payload) => axiosInstance.delete(endpoint("items"), { data: payload }).then(unwrap);
export const changeLocks = (payload) => axiosInstance.post(endpoint("lock"), payload).then(unwrap);
export const getItemHistory = (itemId) => axiosInstance.get(endpoint("history"), { params: { item_id: itemId } }).then(unwrap);

export const importWorkbook = (componentId, period, file) => {
  const form = new FormData();
  form.append("component_id", componentId);
  form.append("payroll_period", period);
  form.append("file", file);
  return axiosInstance.post(endpoint("import"), form).then(unwrap);
};

const readBlobError = async (blob) => {
  const text = await blob.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: text || "The server returned an invalid download." };
  }
};

export const downloadWorkbook = async (params) => {
  let response;
  try {
    response = await axiosInstance.get(endpoint("export"), { params, responseType: "blob" });
  } catch (error) {
    if (error.response?.data instanceof Blob) {
      error.response.data = await readBlobError(error.response.data);
    }
    throw error;
  }
  const type = response.headers?.["content-type"] || response.data.type || "";
  if (type.includes("json")) {
    const data = await readBlobError(response.data);
    throw Object.assign(new Error(data.error || "The server returned an invalid download."), { response: { data } });
  }
  const disposition = response.headers?.["content-disposition"] || "";
  const match = disposition.match(/filename="([^"]+)"|filename=([^;]+)/i);
  return { blob: response.data, filename: match?.[1] || match?.[2]?.trim() || `variable-components-${params.type}.xlsx` };
};
