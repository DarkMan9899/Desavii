/**
 * `auth` module public export surface (FRONTEND_ARCHITECTURE.md §6.2) —
 * the ONLY entry point other modules/pages may import from (§6.3).
 */

export { default as LoginForm } from './components/LoginForm/LoginForm.jsx';
export { default as SignInFlow } from './components/SignInFlow/SignInFlow.jsx';
export { default as TwoFactorSettings } from './components/TwoFactorSettings/TwoFactorSettings.jsx';
export { default as ActiveSessions } from './components/ActiveSessions/ActiveSessions.jsx';
export { default as RegistrationFlow } from './components/RegistrationFlow/RegistrationFlow.jsx';
export { default as ConfirmRegistrationForm } from './components/ConfirmRegistrationForm/ConfirmRegistrationForm.jsx';
export { default as ConfirmEmailPageContent } from './components/ConfirmEmailPageContent/ConfirmEmailPageContent.jsx';
export { default as ForgotPasswordForm } from './components/ForgotPasswordForm/ForgotPasswordForm.jsx';
export { default as ResetPasswordForm } from './components/ResetPasswordForm/ResetPasswordForm.jsx';
export { default as useLogoutMutation } from './mutations/useLogoutMutation.js';
export {
  buildNewPasswordRules,
  describePasswordRule,
} from './schemas/passwordPolicy.js';
