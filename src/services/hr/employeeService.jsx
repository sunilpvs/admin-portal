import axiosInstance from "../../utils/axiosInstance";

export const extractEmployeeFromResponse = (response) => {
    if (!response) return null;

    if (Array.isArray(response.employee)) {
        return response.employee[0] || null;
    }

    if (Array.isArray(response.employees)) {
        return response.employees[0] || null;
    }

    return response.employee || null;
};

export const getEmployees = async (page = 1, limit = 10, filters = {}) => {
    try {
        const params = new URLSearchParams({
            page: String(page),
            limit: String(limit),
        });

        Object.entries(filters).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "") {
                params.set(key, String(value));
            }
        });

        const response = await axiosInstance.get(`api/hr/employee?${params.toString()}`);
        return response.data;
    } catch (error) {
        console.error('Error fetching employees:', error);
        throw error;
    }
};

const getExportFilename = (response, fallback) => {
    const contentDisposition = response?.headers?.['content-disposition'];
    if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        if (match?.[1]) return match[1];
    }
    return fallback;
};

export const exportEmployees = async () => {
    try {
        const response = await axiosInstance.get('api/hr/employee?export-employees=true', {
            responseType: 'blob',
        });
        return {
            blob: response.data,
            filename: getExportFilename(response, 'Employee_List.xlsx'),
            contentType: response.headers['content-type'],
        };
    } catch (error) {
        console.error('Error exporting employees:', error);
        throw error;
    }
};

export const getActivePaginatedEmployees = async (page, limit) => {
    return getEmployees(page, limit, { status: 'active' });
};

export const searchActiveEmployees = async (search, entityId) => {
    const response = await axiosInstance.get('api/hr/employee', {
        params: {
            search: String(search || '').trim(),
            limit: 20,
            ...(entityId !== undefined && entityId !== null && String(entityId).trim() !== ''
                ? { entity_id: entityId }
                : {}),
        },
    });
    return response.data;
};

export const getEmployeeById = async (id) => {
    try {
        const response = await axiosInstance.get(`api/hr/employee-api.php?id=${id}`);
        return extractEmployeeFromResponse(response.data);
    } catch (error) {
        console.error('Error fetching employee with the given id: ', error);
        throw error;
    }
};

export const addEmployee = async (payload) => {
    try {
        const response = await axiosInstance.post('api/hr/employee', payload);
        return response.data;
    } catch (error) {
        console.error('Error adding employee:', error);
        throw error;
    }
};

export const updateEmployee = async (id, payload) => {
    try {
        const response = await axiosInstance.put(`api/hr/employee?id=${id}`, payload);
        return response.data;
    } catch (error) {
        console.error('Error updating employee:', error);
        throw error;
    }
};

export const deactivateEmployee = async (id, exitDate) => {
    try {
        const response = await axiosInstance.post(
            `api/hr/employee?id=${id}&action=deactivate`,
            { exit_date: exitDate }
        );
        return response.data;
    } catch (error) {
        console.error('Error deactivating employee:', error);
        throw error;
    }
};

export const updateTdsApplicability = async (id, tdsApplicable, reason) => {
    const response = await axiosInstance.put(
        `api/hr/employee-api.php?action=update-tds-applicable&id=${id}`,
        { tds_applicable: tdsApplicable, reason }
    );
    return response.data;
};

export const importEmployeesFromExcel = async (formData) => {
    try {
        const response = await axiosInstance.post('api/hr/employee', formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    }
    catch (error) {
        console.error('Error importing employees from Excel:', error);
        throw error;
    }
};

export const checkDuplicateEmail = async (email) => {
    try {
        const response = await axiosInstance.get(
            `api/hr/employee?check-email-exists=${encodeURIComponent(email)}`
        );
        return response.data;
    } catch (error) {
        console.error('Error checking duplicate email:', error);
        throw error;
    }
};

