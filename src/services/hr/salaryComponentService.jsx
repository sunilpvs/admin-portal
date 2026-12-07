import axiosInstance from "../../utils/axiosInstance";

const SALARY_COMPONENTS_API = "api/hr/salary-components";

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
