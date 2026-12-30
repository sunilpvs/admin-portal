// docs https://github.com/azouaoui-med/react-pro-sidebar
import {useContext, useRef, useState} from "react";
import { Menu, Sidebar, MenuItem, SubMenu } from "react-pro-sidebar";
import { useProSidebar } from "react-pro-sidebar";
 
import { useSidebarContext } from "./sidebarContext";
 
import { AppContext } from "../../../context/AppContext";
 
import { useHref, useLinkClickHandler } from "react-router-dom";
import { tokens } from "../../../theme";
import { useTheme, Box, Typography, IconButton } from "@mui/material";
import { alpha } from "@mui/material/styles";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import PeopleOutlinedIcon from "@mui/icons-material/PeopleOutlined";
import BarChartOutlinedIcon from "@mui/icons-material/BarChartOutlined";
import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";
import MenuOutlinedIcon from "@mui/icons-material/MenuOutlined";
import SwitchRightOutlinedIcon from "@mui/icons-material/SwitchRightOutlined";
import SwitchLeftOutlinedIcon from "@mui/icons-material/SwitchLeftOutlined";
import LocationCityIcon from '@mui/icons-material/LocationCity';
import MapIcon from '@mui/icons-material/Map';
import PublicIcon from '@mui/icons-material/Public';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import BusinessIcon from '@mui/icons-material/Business';
import WorkOutlineIcon from '@mui/icons-material/WorkOutline';
import GroupOutlinedIcon from "@mui/icons-material/GroupOutlined";
 
import RequestQuoteOutlinedIcon from '@mui/icons-material/RequestQuoteOutlined';
import ContactPhoneOutlinedIcon from '@mui/icons-material/ContactPhoneOutlined'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import VpnKeyOutlinedIcon from '@mui/icons-material/VpnKeyOutlined';
import {QuestionMark} from "@mui/icons-material";

import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';

import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';

const Item = ({ title, to, icon, selected, setSelected }) => {
    const href = useHref(to);
    const handleLinkClick = useLinkClickHandler(to);
 
 
    return (
        <MenuItem
            active={selected === title}
            href={href}
            onClick={(event) => {
                handleLinkClick(event);
                if (event.defaultPrevented) setSelected(title);
            }}
            icon={icon}
        >
            <Typography>{title}</Typography>
        </MenuItem>
    );
};
 
const MyProSidebar = () => {
    const theme = useTheme();
    const colors = tokens(theme.palette.mode);
    const [selected, setSelected] = useState("Dashboard");
    const { sidebarRTL, setSidebarRTL, sidebarImage } = useSidebarContext();
    const { collapseSidebar, collapsed } = useProSidebar();
    const roleAnimation = useRef(null);
    const isDark = theme.palette.mode === 'dark';
    const accent = isDark ? colors.greenAccent[400] : colors.greenAccent[300];
 
    const appContext = useContext(AppContext);
    const { userData } = appContext || {};
    const can = appContext?.can || (() => true);
    const canAny = appContext?.canAny || (() => true);
    const canSeeAdministrationSections = appContext?.canSeeAdministrationSections ?? true;
    const canSeeUserManagement = appContext?.canSeeUserManagement ?? true;
    const hasRole = appContext?.hasRole || (() => false);
    const canViewIdentityDirectory = hasRole(1) || hasRole(2);

    const scrollRole = (event) => {
        const container = event.currentTarget;
        const text = container.firstElementChild;
        const distance = text.scrollWidth - container.clientWidth;
        if (distance > 0) {
            roleAnimation.current = text.animate(
                [{ transform: "translateX(0)" }, { transform: `translateX(${sidebarRTL ? distance : -distance}px)` }],
                { duration: Math.max(2000, distance * 35), delay: 500, endDelay: 500, direction: "alternate", iterations: Infinity }
            );
        }
    };

    const stopRoleScroll = () => {
        if (roleAnimation.current) {
            roleAnimation.current.cancel();
            roleAnimation.current = null;
        }
    };
 
    return (
 
        <Box
            sx={{
                position: "sticky",
                display: "flex",
                height: "100vh",
                top: 0,
                bottom: 0,
                zIndex: 10000,
                "& .sidebar": {
                    border: "none",
                },
                "& .menu-icon": {
                    backgroundColor: "transparent !important",
                    transition: "transform 160ms ease",
                },
                "& .menu-item": {
                    color: isDark ? colors.greenAccent[500] : colors.grey[100],
                },
                "& .menu-anchor": {
                    color: "inherit",
                    borderRadius: "6px",
                    transition: "background-color 160ms ease, color 160ms ease, transform 100ms ease",
                },
                "& .menu-anchor:hover, & .menu-anchor:focus-visible": {
                    color: accent,
                    backgroundColor: alpha(accent, 0.14),
                },
                "& .menu-anchor:hover > .menu-icon": {
                    transform: `translateX(${sidebarRTL ? -2 : 2}px)`,
                },
                "& .menu-anchor:active": {
                    transform: "scale(0.98)",
                },
                "& .sidebar:not(.collapsed) .sub-menu.open > .menu-anchor, & .menu-item.active > .menu-anchor": {
                    color: accent,
                    backgroundColor: alpha(accent, 0.18),
                },
                "& .sidebar:not(.collapsed) .sub-menu-content": {
                    width: "100%",
                    paddingInlineStart: "26px",
                    backgroundColor: "transparent",
                },
                "& .sidebar:not(.collapsed) .sub-menu-content > ul": {
                    borderInlineStart: `1px solid ${alpha(accent, 0.4)}`,
                    backgroundColor: alpha(accent, 0.04),
                },
                "& .sub-menu-content .menu-anchor": {
                    height: "auto",
                    minHeight: "50px",
                    paddingInline: "12px 8px",
                    paddingBlock: "4px",
                },
                "& .sub-menu-content .menu-item": {
                    color: colors.grey[100],
                },
                "& .sub-menu-content .menu-label": {
                    whiteSpace: "normal",
                    overflowWrap: "anywhere",
                },
                "& .sidebar.collapsed .sub-menu-content": {
                    width: "240px",
                    maxHeight: "calc(100vh - 16px)",
                    overflowY: "auto !important",
                    backgroundColor: colors.primary[400],
                    border: `1px solid ${alpha(accent, 0.25)}`,
                    borderRadius: "8px",
                    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.25)",
                    paddingBlock: "6px",
                },
                "@media (prefers-reduced-motion: reduce)": {
                    "& .menu-anchor, & .menu-icon": {
                        transition: "none",
                    },
                },
            }}
        >
            <Sidebar
                width="250px"
                rtl={sidebarRTL}
                backgroundColor={colors.primary[400]}
                image={sidebarImage}
            >
                <Menu iconshape="square" closeOnClick>
                    <MenuItem
                        icon={
                            collapsed ? (
                                <MenuOutlinedIcon onClick={() => collapseSidebar()} />
                            ) : sidebarRTL ? (
                                <SwitchLeftOutlinedIcon
                                    onClick={() => setSidebarRTL(!sidebarRTL)}
                                />
                            ) : (
                                <SwitchRightOutlinedIcon
                                    onClick={() => setSidebarRTL(!sidebarRTL)}
                                />
                            )
                        }
                        style={{
                            margin: "10px 0 20px 0",
                            color: colors.grey[100],
                        }}
                    >
                        {!collapsed && (
                            <Box
                                display="flex"
                                justifyContent="space-between"
                                alignItems="center"
                                sx={{ minWidth: 0 }}
                            >
                                <Box
                                    onMouseEnter={scrollRole}
                                    onMouseLeave={stopRoleScroll}
                                    title={userData?.user_role}
                                    sx={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden" }}
                                >
                                    <Typography
                                        variant="h3"
                                        color={colors.grey[100]}
                                        sx={{ display: "inline-block", whiteSpace: "nowrap" }}
                                    >
                                        {userData?.user_role}
                                    </Typography>
                                </Box>
                                <IconButton
                                    onClick={() => collapseSidebar()}
                                    sx={{ flexShrink: 0 }}
                                >
                                    <CloseOutlinedIcon />
                                </IconButton>
                            </Box>
                        )}
                    </MenuItem>
 
                    {!collapsed && (
                        <Box mb="25px">
                           <Box
                                display="flex"
                                justifyContent="center"
                                alignItems="center"
                                sx={{
                                    "& .avater-image": {
                                        backgroundColor: colors.primary[500],
                                    },
                                }}
                            >
                                <img
                                    className="avater-image"
                                    alt="profile user"
                                    width="100px"
                                    height="100px"
                                    src={userData?.profile_pic ? `data:image/jpeg;base64,${userData?.profile_pic}` : "/assets/vms-user-logo.svg"}
                                    style={{ cursor: "pointer", borderRadius: "50%", objectFit: "cover" }}
                                />
                            </Box>
                            <Box textAlign="center">
                                <Typography
                                    variant="h3"
                                    color={colors.grey[100]}
                                    fontWeight="bold"
                                    sx={{ m: "10px 0 0 0" }}
                                >
                                    {userData?.f_name+" "+userData?.l_name}
                                </Typography>
                            </Box>
                        </Box>
                    )}
 
                    <Box>
                


<Item
    title="Admin Dashboard"
    to="/"
    icon={<HomeOutlinedIcon />}
    selected={selected}
    setSelected={setSelected}
/>

{canAny(["holiday.read", "leave.read.all", "leave.manage.all", "attendance.read.all", "attendance.approve.assigned"]) && (
    <SubMenu label="Leave Management" icon={<EventNoteOutlinedIcon />}>
        {can("holiday.read") && <Item title="Holiday Calendar" to="/leave-calendar" icon={<CalendarMonthOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {canAny(["leave.read.all", "leave.read.assigned"]) && <Item title="Leave Reports & Balances" to="/leave-reports-balances" icon={<AssessmentOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("leave.read.all") && <Item title="Leave Type" to="/leave-type" icon={<RequestQuoteOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("leave.read.all") && <Item title="Leave Policy" to="/leave-policy" icon={<RequestQuoteOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {canAny(["attendance.read.all", "attendance.approve.assigned"]) && <Item title="Attendance" to="/attendance" icon={<AccessTimeOutlinedIcon />} selected={selected} setSelected={setSelected} />}
    </SubMenu>
)}

{canAny(["employee.read.all", "employee.read.assigned", "salary.read.all", "salary_component.read.all", "advance.read.all", "tds.read.all", "payslip.read.all", "variable_component.read.all"]) && (
    <SubMenu label="HR Admin" icon={<ManageAccountsOutlinedIcon />}>
        {canAny(["employee.read.all", "employee.read.assigned"]) && <Item title="Employee" to="/employee" icon={<PersonOutlineOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("salary.read.all") && <Item title="Salary" to="/salary" icon={<PaidOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("salary_component.read.all") && <Item title="Salary Components" to="/salary-components" icon={<AccountBalanceWalletOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("advance.read.all") && <Item title="Salary Advances" to="/salary-advances" icon={<RequestQuoteOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("tds.read.all") && <Item title="TDS Deductions" to="/tds-deductions" icon={<AccountBalanceWalletOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("payslip.read.all") && <Item title="Payslip Management" to="/payslips" icon={<PaymentsOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("variable_component.read.all") && <Item title="Variable Components" to="/variable-components" icon={<PaymentsOutlinedIcon />} selected={selected} setSelected={setSelected} />}
    </SubMenu>
)}

{canSeeAdministrationSections && (
    <SubMenu label="Master Data" icon={<MapIcon />}>
        <Item title="City" to="/city" icon={<LocationCityIcon />} selected={selected} setSelected={setSelected} />
        <Item title="State" to="/state" icon={<MapIcon />} selected={selected} setSelected={setSelected} />
        <Item title="Country" to="/country" icon={<PublicIcon />} selected={selected} setSelected={setSelected} />
        <Item title="Office Locations" to="/office-locations" icon={<LocationOnOutlinedIcon />} selected={selected} setSelected={setSelected} />
        <Item title="Department" to="/department" icon={<BusinessIcon />} selected={selected} setSelected={setSelected} />
        <Item title="Designation" to="/designation" icon={<WorkOutlineIcon />} selected={selected} setSelected={setSelected} />
    </SubMenu>
)}

{canSeeAdministrationSections && (
    <SubMenu label="Entity Management" icon={<BusinessIcon />}>
        <Item title="Entity" to="/entity" icon={<BarChartOutlinedIcon />} selected={selected} setSelected={setSelected} />
        <Item title="Cost Center" to="/costcenter" icon={<BarChartOutlinedIcon />} selected={selected} setSelected={setSelected} />
    </SubMenu>
)}

{canSeeAdministrationSections && (
    <SubMenu label="System Config" icon={<RequestQuoteOutlinedIcon />}>
        <Item title="Cost Center Type" to="/costcentertype" icon={<RequestQuoteOutlinedIcon />} selected={selected} setSelected={setSelected} />
        <Item title="Contact Type" to="/contacttype" icon={<ContactPhoneOutlinedIcon />} selected={selected} setSelected={setSelected} />
        <Item title="Status" to="/status" icon={<InfoOutlinedIcon />} selected={selected} setSelected={setSelected} />
    </SubMenu>
)}

{(canViewIdentityDirectory || (canSeeUserManagement && canAny(["access.requests.read", "access.roles.assign.standard"]))) && (
    <SubMenu label="User Management" icon={<GroupOutlinedIcon />}>
        {canViewIdentityDirectory && <Item title="Users" to="/user" icon={<GroupOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {canViewIdentityDirectory && <Item title="Contacts" to="/contact" icon={<ContactPhoneOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("access.requests.read") && <Item title="Access Request" to="/access-requests" icon={<VpnKeyOutlinedIcon />} selected={selected} setSelected={setSelected} />}
        {can("access.requests.read") && <Item title="Users List" to="/users-list" icon={<PeopleOutlinedIcon />} selected={selected} setSelected={setSelected} />}
    </SubMenu>
)}
                    </Box>
                </Menu>
            </Sidebar>
        </Box>
    );
};
 
export default MyProSidebar;