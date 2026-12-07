import axiosInstance from "../../utils/axiosInstance";

export const getIndividualEmployeeLeaveBalance = async ({
  fromDate,
  toDate,
  search,
  page = 1,
  limit = 10,
}) => {
  try {
    const response = await axiosInstance.get("api/lms/leave/employee-balance.php", {
      params: {
        from_date: fromDate,
        to_date: toDate,
        search,
        page,
        limit,
      },
    });
    return response.data;
  } catch (error) {
    console.error("Error fetching individual employee leave balance:", error);
    throw error;
  }
};
