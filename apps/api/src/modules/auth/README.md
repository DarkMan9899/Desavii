# Module: auth

**Domain group:** Identity & Access
**Specification:** see `BACKEND_ARCHITECTURE.md` Part XI (Module Catalog) for
this module's Purpose, Responsibilities, Public/Internal Services,
Dependencies, Database Tables, Events, Queue Jobs, Transactions, Caching
Rules, Error Strategy, and Validation Strategy.
**Endpoint contract:** see `API_SPECIFICATION.md` for this module's exact
request/response shapes.

**Status:** registration with email confirmation, login, refresh, logout, password reset, sessions
and two-factor authentication are implemented (Phases 1.1–1.8).

- `SessionService` ends sessions; one ended here stops working at once,
  access token included, because `guards/authenticate.js` reads the session
  on every request.
- A session ends 24 hours after the sign-in for a privileged account and 30
  days after it for any other, however often it is refreshed:
  `core/domain/sessionLifetime.js`.
- `TwoFactorLoginService` is the second step of a login,
  `TwoFactorSettingsService` what an account can change about its own
  factor, `TwoFactorVerifier` the only place that checks a code or a
  recovery code, `TwoFactorChallengeService` the tokens between the steps.
- Which roles must have a second factor: `core/domain/twoFactorPolicy.js`.
- `RegistrationService` keeps a registration until its link is opened and
  only then creates the account. `EmailVerificationService` confirms the
  address of an account that exists already, `PasswordResetService` replaces
  a forgotten password. All refuse when no provider can deliver, and ask
  `EmailSendLimiter` first. The first two send at once through
  `AccountEmailSender`; a password-reset link goes through the email outbox
  of the notifications module, which makes it when it is sent.
- `AccountSecurityNotifier` tells the owner by email that the password or
  the second factor changed, through the same outbox. It never fails the
  change itself. The changes
  are listed in `core/domain/accountSecurityChange.js`.
- `ExpiredDataCleanupService`, an hourly job, deletes registrations, links,
  codes and sign-in steps one day after they expired.
- `guards/requireVerifiedEmail.js` protects bookings, booking holds and
  partner applications.
- `TwoFactorSetupCodeService` issues the code a privileged account needs for
  its first authenticator; only the operator commands
  `auth:issue-setup-code` and `auth:reset-two-factor` call it.
- Losing both the app and the recovery codes:
  `OPERATIONS_ENVIRONMENT_CONFIGURATION.md` §7.1.

## Folder contents (per BACKEND_ARCHITECTURE.md §2)

- `controllers/` — HTTP-to-Service translation only (Ch. 5)
- `services/` — Application-layer use cases (Ch. 6)
- `repositories/` — database access, implementing Domain-layer ports (Ch. 7)
- `models/` — domain entities (Ch. 8)
- `dto/` — request/response shapes (Ch. 9)
- `validators/` — Layer 2 structural validation (Ch. 10)
- `events/` — domain events this module publishes
- `jobs/` — BullMQ job definitions this module owns (Ch. 36)
