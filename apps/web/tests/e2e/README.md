# E2E test data lifecycle

Most specs in this directory only read seeded/demo data or exercise
already-existing accounts (`admin@travelhub.dev`, `vendor@travelhub.dev`,
etc.) and leave nothing behind. A small number of specs instead drive the
**real** registration / partner-application flow to reach a state that
can only be reached that way, and therefore create **real, permanent**
`users` and `partners` rows through the live API:

- `partnerOnboarding.spec.js`
- `partnerProfile.spec.js`
- `partnerStaff.spec.js`

These rows are named identifiably (`registerNewUser()`'s
`<prefix>-<timestamp>-<random>@example.test`; business names like
`E2E Staff Co ${Date.now()}`) but **none of the three specs delete
anything afterward**, and — by design — this product has no delete API
for either entity (`users`/`partners` only ever get soft-transitioned via
PATCH; see `modules/users/module.routes.js` and
`modules/partners/module.routes.js`). Per-test cleanup therefore isn't
achievable from inside the spec without adding a delete capability that
would only ever exist to serve test teardown — exactly what we don't want
in this codebase.

## The actual fix: run against a disposable database, not the dev one

`fixtures.js` is deliberately HTTP/Redis-only (see its header comment) —
no DB pool, matching the rest of this Playwright suite. That's correct:
the fix isn't in-spec cleanup, it's **which database the API server is
pointed at while this suite runs.**

`apps/api` already ships the exact tool for this:

```bash
# from apps/api — recreates, migrates, and seeds the disposable
# travelhub_test database; refuses to run against anything that doesn't
# look like a test database (see cli/resetTest.js)
npm run db:reset:test
```

Start the API server with `NODE_ENV=test` (so it targets
`DATABASE_NAME_TEST` / `travelhub_test`, per `src/config/index.js`)
before running `npx playwright test`, and run `db:reset:test` beforehand.
With a database that's wiped and reseeded before every run, the three
specs above leave no cross-run residue — there's nothing to clean up
because nothing persists past the next reset.

**The admin's second factor (Phase 1.8).** Admin accounts must pass
two-factor authentication and the API makes no exception for tests.
`globalSetup.js` takes a setup code from the real operator command
(`auth:issue-setup-code`, run with `NODE_ENV=test`, so Playwright needs the
same database settings as the API), enrolls the seeded admin through the real
API and keeps its recovery codes in the test Redis (`secondFactor.js`); a spec that signs in
as the admin calls `passSecondFactor(page)` after the login form, or
`apiAccessToken(ADMIN)` for an API-only sign-in. If the run stops because
the codes are gone, reset the test database.

**Moderators (Phase 2.4).** `createModerator` (`moderatorAccount.js`) signs up
a new account, gives it the role in the test database
(`grantModeratorRole.js`; no page or endpoint does that) and enrolls its
second factor the same way. `signInModerator` and `moderatorToken` each spend
one of its ten recovery codes.

**Emails (Phase 1.8 closure).** A new account exists only after its emailed
link was opened, so start the test API with `EMAIL_PROVIDER=outbox`: each
message becomes a local file and nothing is sent. `accounts.js` reads the
link from there. If you set `EMAIL_OUTBOX_DIR`, set it for both the API and
Playwright.

**Settings the test API needs.** With the production defaults the suite
stops itself, because all its workers share one address:

- `RATE_LIMIT_PUBLIC_PER_MINUTE`, `RATE_LIMIT_SENSITIVE_PER_MINUTE` and
  `RATE_LIMIT_AUTHENTICATED_PER_MINUTE` raised (the full runs use `1000`,
  `1000` and `5000`). The limits themselves are covered by the API's own
  integration tests.
- `REDIS_URL` set to the same test Redis for the API and for Playwright.
- `STORAGE_LOCAL_DIR` set to a folder of its own, so uploads never mix with
  the ones of the development database.

`seoRawHtml.spec.js` reads the prerendered pages, so build them first:
`npm run prerender` against the test API, with `PRERENDER_INTERNAL_TOKEN`
set for both (`docs/PRODUCTION_PRERENDER_DEPLOY_PLAN.md`).

**Payments, both ways.** `payments.spec.js` checks the state the API is in.
With `PAYMENTS_ENABLED=false` (the launch setting) it proves that nothing
can be paid, and the simulated-provider tests report themselves as skipped.
To run those, start the test API with `PAYMENTS_ENABLED=true` and
`PAYMENT_DEFAULT_PROVIDER=local` and run `payments.spec.js` alone.

**Accounts and companies shared by many specs** (`vendor@travelhub.dev`,
`customer@travelhub.dev`, the seeded companies) must never be suspended,
rejected or renamed: specs run at the same time. A spec that needs that
makes its own with `registerByApi` (`accounts.js`) or
`createApprovedCompany` (`partnerFixtures.js`).

`companyNotifications.spec.js` checks what an owner and a platform Manager are
told about a company, and that the link opens that company. Rejecting,
returning or suspending a company needs a reason, in the dialogs and in
`decideOnCompany`.

`companyDetails.spec.js` checks the header and a wide table in Armenian, the
legal name, the listings of one company, and inviting somebody who works there
already.

**Do not** run this suite against an already-running dev-mode
(`NODE_ENV=development`, `desavii` — the canonical local manual-QA
database) API server for anything beyond one-off manual/local
debugging — the development database is not reset between runs, so
every such run permanently accumulates `e2e-*@example.test` users
and `E2E *` partners with no automated way to remove them (2026-09-04:
root-caused and one-time-cleaned 38 stale users / 19 stale partners that
had accumulated in `travelhub_dev` this way).
