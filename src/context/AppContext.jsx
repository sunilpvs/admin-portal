import {createContext, useCallback, useEffect, useMemo, useState} from "react";
import {getAssignableRoles, getUserDetails, getUserRbac} from "../services/auth/userDetails";

export const AppContext = createContext({
    userData: null,
    rbac: null,
    rbacLoading: false,
    permissions: [],
    can: () => true,
    canAny: () => true,
    refreshRbac: async () => null,
    getAssignableRoles: async () => ({ data: { roles: [] } }),
});

const initialUserData = null;

export const AppContextProvider =({children}) => {

    const [userData, setUserData] = useState(initialUserData);
    const [rbac, setRbac] = useState(null);
    const [rbacLoading, setRbacLoading] = useState(true);

    const refreshRbac = useCallback(async () => {
        setRbacLoading(true);
        try {
            const response = await getUserRbac();
            setRbac(response.data);
            return response.data;
        } catch (error) {
            setRbac(null);
            throw error;
        } finally {
            setRbacLoading(false);
        }
    }, []);

    useEffect(() => {
        const fetchUser = async () => {
            try{
                const [profileResult] = await Promise.allSettled([
                    getUserDetails(),
                    refreshRbac(),
                ]);
                if (profileResult.status === "fulfilled") {
                    setUserData(profileResult.value.data.userData);
                } else {
                    setUserData(initialUserData);
                }
            }catch(error){
                console.warn("User Not Authenticated");
                setUserData(initialUserData);
                setRbac(null);
                setRbacLoading(false);
            }
        };
        fetchUser();
    }, [refreshRbac]);

    const permissions = useMemo(() => {
        const effective = rbac?.permissions || [];
        const roleIds = (rbac?.roles || []).map((role) => Number(role.id));
        const managerAdminPermissions = [
            "employee.read.assigned",
            "attendance.approve.assigned",
            "attendance.edit.assigned",
            "leave.read.assigned",
        ];
        const isManagerOnly = roleIds.includes(14)
            && !roleIds.some((id) => [1, 2, 11, 12, 13].includes(id));
        if (isManagerOnly) {
            return managerAdminPermissions.filter((permission) => effective.includes(permission));
        }
        const hasManagementRole = roleIds.some((id) =>
            id === 1 || id === 11 || id === 12 || id === 13 || id === 14
        );
        if (roleIds.includes(2) && !hasManagementRole) {
            return effective.filter((permission) =>
                permission !== "holiday.read" && !permission.endsWith(".self")
            );
        }
        return effective;
    }, [rbac]);
    const can = useCallback((permission) => (
        Boolean(rbac?.is_super_user) ||
        permissions.includes("*") ||
        permissions.includes(permission)
    ), [permissions, rbac?.is_super_user]);
    const canAny = useCallback((required) => required.some(can), [can]);
    const roleIds = useMemo(
        () => (rbac?.roles || []).map((role) => Number(role.id)),
        [rbac]
    );
    const hasRole = useCallback((roleId) => roleIds.includes(Number(roleId)), [roleIds]);
    const isSuperUser = Boolean(rbac?.is_super_user) || hasRole(1);
    const isHrmsAdmin = hasRole(12);
    const isRestrictedOperator = !isSuperUser
        && !isHrmsAdmin
        && roleIds.some((roleId) => [11, 13, 14].includes(roleId));
    const canSeeAdministrationSections = isSuperUser
        || isHrmsAdmin
        || (!isRestrictedOperator && can("access.roles.assign.standard"));
    const canSeeUserManagement = isSuperUser
        || (!isHrmsAdmin && !isRestrictedOperator && can("access.roles.assign.standard"));

    const contextValue = {
        userData,
        setUserData,
        rbac,
        rbacLoading,
        permissions,
        can,
        canAny,
        hasRole,
        isSuperUser,
        isHrmsAdmin,
        canSeeAdministrationSections,
        canSeeUserManagement,
        refreshRbac,
        getAssignableRoles,
    }

    return(
        <AppContext.Provider value={contextValue}>
            {children}
        </AppContext.Provider>
    )
}

