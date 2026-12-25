# Module: auth

**Specification:** see `FRONTEND_ARCHITECTURE.md` Chapter 6 (Feature
Module Architecture) for this module's dependency rules, and the
corresponding `API_SPECIFICATION.md` module for the endpoints it will
consume.

**Status:** implemented. `SignInFlow` is the login page's content: the
password (`LoginForm`), then the second factor (`TwoFactorVerifyForm`) or
setting it up (`TwoFactorEnrollment`) when the account needs one.
`RegistrationFlow` is the register pages' content: the form, then
`CheckEmail`; the emailed link opens `ConfirmRegistrationForm`.
`ConfirmEmailPageContent` confirms the address of an existing account, asked
for with the shared `components/EmailVerificationNotice`.
`TwoFactorSettings` and `ActiveSessions` are panels of the account settings
page (`profile` module). `RegisterForm`, `ResetPasswordForm` and the profile
module's `ChangePasswordForm` share the new-password rule in
`schemas/passwordPolicy.js`, which mirrors the API's.

The session itself — bootstrap, refresh, sign-in and sign-out — lives in
`apps/web/src/providers`, not here: it is an app-wide concern
(FRONTEND_ARCHITECTURE.md §11).

## Folder contents (per FRONTEND_ARCHITECTURE.md §3.2 / §6.2)

- `components/` — module-owned UI, composing `@desavii/ui` primitives
- `hooks/` — module-specific custom hooks
- `queries/` — React Query query definitions (Ch. 14)
- `mutations/` — React Query mutation definitions (Ch. 14)
- `schemas/` — React Hook Form validation schemas (Ch. 15)
- `utils/` — module-specific pure helpers
- `constants/` — module-specific enums/constants
- `index.js` — this module's public export surface (Ch. 6.2) — the ONLY
  entry point other modules may import from (Ch. 6.3's cross-module rule)
