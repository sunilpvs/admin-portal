import axiosInstance from "../../utils/axiosInstance";

const getResponseFilename = (response, fallback) => {
  const contentDisposition = response?.headers?.["content-disposition"];
  if (!contentDisposition) return fallback;

  const encodedFilename = contentDisposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (encodedFilename?.[1]) {
    try {
      return decodeURIComponent(encodedFilename[1].replace(/^"|"$/g, ""));
    } catch (error) {
      console.error("Failed to decode report filename:", error);
    }
  }

  const filename = contentDisposition.match(/filename\s*=\s*"?([^";]+)"?/i);
  return filename?.[1] || fallback;
};

export const downloadLeaveReport = async (reportType, fromDate, toDate) => {
  const endpoints = {
    taken: "api/lms/leave/report.php",
    balance: "api/lms/leave/balance-report.php",
  };
  const endpoint = endpoints[reportType];

  if (!endpoint) {
    throw new Error("Unsupported leave report type.");
  }

  const prefix = reportType === "taken" ? "Leave-Taken-Report" : "Leave-Balance-Report";
  const fallbackFilename = `${prefix}-${fromDate}-to-${toDate}.xlsx`;
  const response = await axiosInstance.get(endpoint, {
    params: { from_date: fromDate, to_date: toDate },
    responseType: "blob",
  });

  return {
    blob: response.data,
    filename: getResponseFilename(response, fallbackFilename),
  };
};
