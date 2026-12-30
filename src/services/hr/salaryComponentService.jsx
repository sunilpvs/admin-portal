import axiosInstance from "../../utils/axiosInstance";

const SALARY_COMPONENTS_API = "api/hr/salary-components";
const SALARY_COMPONENTS_AUDIT_API = "api/hr/salary-components-audit";

export const getSalaryComponents = async (page = 1, limit = 10) => {
  try {
    const response = await axiosInstance.get(SALARY_COMPONENTS_API, {
      params: { page, limit },
    });
    return response.data;
  } catch (error) {
    console.error("Error fetching salary components:", error);
    throw error;
  }
};

export const getSalaryComponentHistory = async (employeeId) => {
  try {
    const response = await axiosInstance.get(SALARY_COMPONENTS_API, {
      params: { employee_id: employeeId },
    });
    return response.data;
  } catch (error) {
    console.error("Error fetching salary component history:", error);
    throw error;
  }
};

export const getActiveSalaryComponent = async (employeeId) => {
  try {
    const response = await axiosInstance.get(SALARY_COMPONENTS_API, {
      params: { employee_id: employeeId, active: true },
    });
    return response.data;
  } catch (error) {
    if (error.response?.status === 404) return null;
    console.error("Error fetching active salary component:", error);
    throw error;
  }
};

export const getSalaryComponentAudit = async (filters = {}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      params.set(key, value);
    }
  });

  try {
    const response = await axiosInstance.get(
      `${SALARY_COMPONENTS_AUDIT_API}?${params.toString()}`
    );
    return response.data;
  } catch (error) {
    console.error("Error fetching salary component audit:", error);
    throw error;
  }
};
