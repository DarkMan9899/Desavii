/**
 * `manager` module public export surface (FRONTEND_ARCHITECTURE.md §6.2)
 * — the ONLY entry point other modules/pages may import from. What only
 * the Manager Workspace has: everything about all assigned companies at
 * once. The pages about one company are the `partner` module's
 * (`routes/companyPages.jsx`); the requests live in `modules/managers`
 * (plural).
 */

export { default as ManagerCompanyContext } from './components/ManagerCompanyContext/ManagerCompanyContext.jsx';
export { default as ManagerDashboardContent } from './components/ManagerDashboardContent/ManagerDashboardContent.jsx';
export { default as AssignedCompaniesPageContent } from './components/AssignedCompaniesPageContent/AssignedCompaniesPageContent.jsx';
export { default as BookingsByCompanyPageContent } from './components/BookingsByCompanyPageContent/BookingsByCompanyPageContent.jsx';
