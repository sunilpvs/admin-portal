import axiosInstance from "../../utils/axiosInstance";

export const getIndividualEmployeeLeaveTaken = async ({
  fromDate,
  toDate,
  search,
  page = 1,
  limit = 10,
}) => {
  try {
    const response = await axiosInstance.get("api/lms/leave/employee-leave-taken.php", {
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
    console.error("Error fetching individual employee leave taken:", error);
    throw error;
  }
};
