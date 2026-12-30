import { useContext } from "react";
import { Navigate } from "react-router-dom";
import { AppContext } from "../../context/AppContext";

const PermissionRoute = ({ permission, permissions, roleIds, children }) => {
  const { can, canAny, hasRole, rbacLoading } = useContext(AppContext);

  if (rbacLoading) return <div>Loading permissions...</div>;

  const allowed = Array.isArray(roleIds) && roleIds.some((roleId) => hasRole(roleId))
    ? true
    : permission
    ? can(permission)
    : Array.isArray(permissions)
      ? canAny(permissions)
      : false;

  return allowed ? children : <Navigate to="/" replace />;
};

export default PermissionRoute;
