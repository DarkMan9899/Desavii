/**
 * `employee` module public export surface (FRONTEND_ARCHITECTURE.md §6.2)
 * — the ONLY entry point other modules/pages may import from. What only the
 * Employee Workspace has. Its bookings, calendar, messages and notifications
 * are the `partner` module's pages (`routes/companyPages.jsx`). See
 * README.md.
 */

export { default as EmployeeDashboardContent } from './components/EmployeeDashboardContent/EmployeeDashboardContent.jsx';
export { default as EmployeeScheduleContent } from './components/EmployeeScheduleContent/EmployeeScheduleContent.jsx';
export { default as EmployeeListingContent } from './components/EmployeeListingContent/EmployeeListingContent.jsx';
export { default as EmployeeCompanyContent } from './components/EmployeeCompanyContent/EmployeeCompanyContent.jsx';
export { default as EmployeeAccountContent } from './components/EmployeeAccountContent/EmployeeAccountContent.jsx';
