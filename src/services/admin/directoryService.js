import axiosInstance from "../../utils/axiosInstance";

const queryString = (params) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      searchParams.set(key, value);
    }
  });
  return searchParams.toString();
};

export const getDirectoryContacts = (params) =>
  axiosInstance.get(`api/admin/contacts?${queryString(params)}`);

export const getDirectoryUsers = (params) =>
  axiosInstance.get(`api/admin/users?${queryString(params)}`);

export const getDirectoryContactTypes = () =>
  axiosInstance.get("api/admin/contacts?type=contact-types");
