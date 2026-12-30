import axiosInstance from "../../utils/axiosInstance";

const MANAGE = "api/hr/attendance-manage";
const APPROVAL = "api/hr/attendance-approval";

export const getAttendanceGrid = async (params = {}) => {
  const response = await axiosInstance.get(MANAGE, {
    params: { type: "grid", ...params },
  });
  return response.data;
};

export const getEmployeeMonthDetail = async (employeeId, year, month) => {
  const response = await axiosInstance.get(MANAGE, {
    params: { employee_id: employeeId, year, month },
  });
  return response.data;
};

export const setAttendanceDay = (payload) =>
  axiosInstance.post(MANAGE, payload).then((response) => response.data);

export const setAttendanceRange = (payload) =>
  axiosInstance.post(MANAGE, payload).then((response) => response.data);

export const reopenAttendanceMonth = (payload) =>
  axiosInstance
    .post(`${MANAGE}?action=reopen`, payload)
    .then((response) => response.data);

export const approveSelectedAttendanceMonths = (payload) =>
  axiosInstance
    .post(`${MANAGE}?action=approve_selected`, payload)
    .then((response) => response.data);

export const approveAllAttendanceMonths = (payload) =>
  axiosInstance
    .post(`${MANAGE}?action=approve_all`, payload)
    .then((response) => response.data);

export const reopenSelectedAttendanceMonths = (payload) =>
  axiosInstance
    .post(`${MANAGE}?action=reopen_selected`, payload)
    .then((response) => response.data);

export const reopenAllAttendanceMonths = (payload) =>
  axiosInstance
    .post(`${MANAGE}?action=reopen_all`, payload)
    .then((response) => response.data);

export const getAttendanceSettings = async () => {
  const response = await axiosInstance.get(MANAGE, { params: { type: "settings" } });
  return response.data;
};

export const updateAttendanceSetting = (payload) =>
  axiosInstance
    .put(`${MANAGE}?type=settings`, payload)
    .then((response) => response.data);

export const getWeekOffRules = async () => {
  const response = await axiosInstance.get(MANAGE, { params: { type: "week-off-rules" } });
  return response.data;
};

export const saveWeekOffRule = (payload, id) => {
  const method = id ? "put" : "post";
  const url = id
    ? `${MANAGE}?type=week-off-rules&id=${id}`
    : `${MANAGE}?type=week-off-rules`;
  return axiosInstance[method](url, payload).then((response) => response.data);
};

export const deleteWeekOffRule = (id) =>
  axiosInstance
    .delete(`${MANAGE}?type=week-off-rules&id=${id}`)
    .then((response) => response.data);

export const downloadAttendanceReport = async (params = {}) => {
  const response = await axiosInstance.get(MANAGE, {
    params: { export: true, ...params },
    responseType: "blob",
  });
  const disposition = response.headers?.["content-disposition"];
  const match = disposition?.match(/filename\*\s*=\s*UTF-8''([^;]+)|filename\s*=\s*"?([^";]+)"?/i);
  const filename = match?.[1]
    ? decodeURIComponent(match[1])
    : match?.[2] || `Attendance-${params.year}-${String(params.month).padStart(2, "0")}.xlsx`;
  return { blob: response.data, filename };
};

export const getAttendanceApprovals = async (status = "P") => {
  const response = await axiosInstance.get(APPROVAL, { params: { status } });
  return response.data;
};


export const getAttendanceApprovalDetail = async (id) => {
  const response = await axiosInstance.get(APPROVAL, { params: { id } });
  return response.data;
};

export const processAttendanceApproval = (payload) =>
  axiosInstance.post(APPROVAL, payload).then((response) => response.data);
