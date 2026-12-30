import axiosInstance from "../../utils/axiosInstance";


export const getUserDetails =  () => {
    return axiosInstance.get('api/user/me');
}

export const getUserRbac = () => {
    return axiosInstance.get('api/user/role?type=me');
}

export const getAssignableRoles = () => {
    return axiosInstance.get('api/user/role?type=assignable-roles');
}