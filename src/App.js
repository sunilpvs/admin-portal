import { ColorModeContext, useMode } from "./theme";
import { CssBaseline, ThemeProvider } from "@mui/material";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { MyProSidebarProvider } from "./pages/global/sidebar/sidebarContext";

import Topbar from "./pages/global/Topbar";

import Dashboard from "./pages/dashboard";
import Calendar from "./pages/calendar";

import City from "./pages/city/City";
import State from "./pages/state/State";
import Country from "./pages/country/Country";
import OfficeLocation from "./pages/officeLocation/OfficeLocation";
import Designation from "./pages/designation/Designation";
import Department from "./pages/department/Department";

import Status from "./pages/status/Status";
import ContactType from "./pages/contacttype/ContactType";
import CostCenterType from "./pages/costcentertype/CostcenterType";

import LoginPage from "./pages/auth/LoginPage";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import PermissionRoute from "./components/auth/PermissionRoute";

import { Toaster } from "react-hot-toast";
import DashboardLayout from "./components/DashboardLayout";
import UserProfile from "./pages/profile/UserProfile";
import ActivityLog from "./pages/activity/ActivityLog";

import Entity from "./pages/entity/Entity";
import CostCenter from "./pages/costcenter/CostCenter";

import User from "./pages/user/User";
import Contact from "./pages/contact/Contact";


import AccessRequests from "./pages/accessRequest/AccessRequests";
import AccessUser from "./pages/usersList/UsersList";
import AccessRejected from "./pages/accessRequest/AccessRejected";
import ReqAccess from "./pages/accessRequest/ReqAccess";
import AccessPending from "./pages/accessRequest/AccessPending";
import NotFound404 from "./pages/error/404NotFound";


import Employee from "./pages/employee/Employee";
import Salary from "./pages/salary/Salary";
import SalaryComponents from "./pages/salaryComponents/SalaryComponents";
import FinancialDefinition from "./pages/financialdefinition/FinancialDefinition";
import Payroll from "./pages/payroll/Payroll";
import SalaryAdvances from "./pages/salary/SalaryAdvances";

import LeaveCalendar from "./pages/leavecalendar/LeaveCalendar";
import EmployeeLeaves from "./pages/employeeleaves/EmployeeLeaves";
import LeaveReportsAndBalances from "./pages/employeeleaves/LeaveReportsAndBalances";
import LeaveType from "./pages/leavetype/LeaveType";
import LeavePolicy from "./pages/leavepolicy/LeavePolicy";
import Attendance from "./pages/attendance/Attendance";
import TdsDeductions from "./pages/tds/TdsDeductions";
import VariableComponents from "./pages/variableComponents/VariableComponents";
import PayslipManagement from "./pages/payroll/PayslipManagement";


const App = () => {
  const [theme, colorMode] = useMode();
  const location = useLocation();

  // const isLoginPage = location.pathname === "/login";

  return (
      <ColorModeContext.Provider value={colorMode}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <Toaster
            position="top-center"
            reverseOrder={false}
            containerStyle={{ zIndex: 12000 }}
          />
               <AppRoutes />

        </ThemeProvider>
      </ColorModeContext.Provider>
  );
};
const AppRoutes = () => (
    <Routes>
        {/* Public Route */}
        <Route path="/login" element={<LoginPage />} />
         {/* New route for Access Request */}
        <Route path="access-rejected" element={<AccessRejected />} />
        <Route path="request-access" element={<ReqAccess />} />
        <Route path="access-pending" element={<AccessPending />} />


        {/* Protected routes inside DashboardLayout */}
        <Route
            path="/"
            element={
                <ProtectedRoute>
                    <DashboardLayout />
                </ProtectedRoute>
            }
        >
            
            <Route index element={<Dashboard />} />
            <Route path="city" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><City /></PermissionRoute>} />
            <Route path="state" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><State /></PermissionRoute>} />
            <Route path="country" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><Country /></PermissionRoute>} />
            <Route path="office-locations" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><OfficeLocation /></PermissionRoute>} />
            <Route path="department" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><Department /></PermissionRoute>} />
            <Route path="designation" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><Designation /></PermissionRoute>} />
            <Route path="status" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><Status /></PermissionRoute>} />
            <Route path="contacttype" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><ContactType /></PermissionRoute>} />
            <Route path="costcenter" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><CostCenter /></PermissionRoute>} />
            <Route path="costcentertype" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><CostCenterType /></PermissionRoute>} />
            <Route path="calendar" element={<Calendar />} />
            <Route path="profile" element={<UserProfile />} />
            <Route path="activity" element={<ActivityLog />} />
            <Route path="entity" element={<PermissionRoute permission="access.roles.assign.standard" roleIds={[1,12]}><Entity /></PermissionRoute>} />
            <Route path="user" element={<PermissionRoute roleIds={[1, 2]}><User /></PermissionRoute>} />
            <Route path="contact" element={<PermissionRoute roleIds={[1, 2]}><Contact /></PermissionRoute>} />
         
            <Route path="access-requests" element={<PermissionRoute permission="access.requests.read"><AccessRequests /></PermissionRoute>} />
            <Route path="users-list" element={<PermissionRoute permission="access.requests.read"><AccessUser /></PermissionRoute>} />


            <Route path="/employee" element={<PermissionRoute permissions={["employee.read.all", "employee.read.assigned"]}><Employee /></PermissionRoute>} />
            <Route path="/salary" element={<PermissionRoute permission="salary.read.all"><Salary /></PermissionRoute>} />
            <Route path="/salary-components" element={<PermissionRoute permission="salary_component.read.all"><SalaryComponents /></PermissionRoute>} />
<Route path="/financial-definition" element={<FinancialDefinition />} />
<Route path="/payroll" element={<Payroll />} />
<Route path="/salary-advances" element={<PermissionRoute permission="advance.read.all"><SalaryAdvances /></PermissionRoute>} />

<Route path="/leave-calendar" element={<PermissionRoute permission="holiday.read"><LeaveCalendar /></PermissionRoute>} />
<Route path="/employee-leaves" element={<PermissionRoute permission="leave.manage.all"><EmployeeLeaves /></PermissionRoute>} />
<Route path="/leave-reports-balances" element={<PermissionRoute permissions={["leave.read.all", "leave.read.assigned"]}><LeaveReportsAndBalances /></PermissionRoute>} />
<Route path="/leave-type" element={<PermissionRoute permission="leave.read.all"><LeaveType /></PermissionRoute>} />
<Route path="/leave-policy" element={<PermissionRoute permission="leave.read.all"><LeavePolicy /></PermissionRoute>} />
<Route path="/attendance" element={<PermissionRoute permissions={["attendance.read.all", "attendance.approve.assigned"]}><Attendance /></PermissionRoute>} />
<Route path="/tds-deductions" element={<PermissionRoute permission="tds.read.all"><TdsDeductions /></PermissionRoute>} />
<Route path="/payslips" element={<PermissionRoute permission="payslip.read.all"><PayslipManagement /></PermissionRoute>} />
<Route path="/variable-components" element={<PermissionRoute permission="variable_component.read.all"><VariableComponents /></PermissionRoute>} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<NotFound404 />} />
    </Routes>
);

export default App;
