# Production Environment Configuration

**Status:** P1.8 of the Master Roadmap. This is the reference for what
must actually be configured before Desavii runs in a real production
environment — as distinct from `apps/api/.env.example`/`apps/web/.env.example`
(which enumerate every variable with a safe placeholder) this document
explains *why* each one matters, what happens if it's left at its
development default, and what real-world account/infrastructure it
depends on. Written directly against the current codebase — every
variable named here is confirmed to exist in `apps/api/src/config/index.js`
or `apps/web/.env.example`, not aspirational.

No real secret appears anywhere in this document or in either
`.env.example` file. Production secrets belong in your deployment
platform's own secret manager (or equivalent), never in a committed file.

**First deployment of Phase 01:** the ordered checklist, with the way back, is
`OPERATIONS_PHASE_01_DEPLOYMENT.md`.

**Runtime:** Node.js 24 LTS, 24.24.0 or newer, on the server that runs the API
and on the machine that builds the site. Node 20 has had no security updates
since 2026-04-30. After changing the version run `npm ci` again: `argon2` and
two other packages contain compiled code.

---

## 1. Database (MySQL 8.x)

`DATABASE_HOST`/`DATABASE_PORT`/`DATABASE_NAME`/`DATABASE_USER`/`DATABASE_PASSWORD`.
Every table is InnoDB with foreign-key constraints — a stock MySQL 8.x
instance (self-hosted or managed, e.g. RDS/Cloud SQL/PlanetScale-compatible)
works. Migrations are applied with
`npm run db:migrate --workspace apps/api`; see
`docs/OPERATIONS_BACKUP_RESTORE.md` for the real, tested backup/restore
procedure this environment needs before it holds real customer data.

**Where the server is decides how the password travels.** MySQL 8 accounts
use `caching_sha2_password`, and after every restart of MySQL the first login
needs a protected way to send the password:

- MySQL **on the same machine** (`DATABASE_HOST` is `localhost`, `127.0.0.1`
  or `::1`): nothing to set.
- MySQL **on another machine or in another container**: set
  `DATABASE_TLS_CA_FILE` to the path of the server's CA certificate (`ca.pem`
  in MySQL's data folder, or the file of the managed provider). The
  connection is then encrypted and verified. Without it the API starts, but
  `/health/ready` answers 503 and the log says
  `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`.

## 2. Redis

`REDIS_URL`. Backs rate limiting, login-attempt tracking, and every
BullMQ queue (booking-hold expiry, inventory reconciliation, pending-
vendor SLA sweep, notification delivery, local-payment settlement).
Nothing in Redis is a system of record — losing it resets rate limits
and drops in-flight jobs, never booking/payment/user data — but a
production deployment should still run Redis with persistence enabled
and, at real scale, evaluate a managed/HA Redis rather than a single
uncoordinated instance (a currently-undocumented limitation — this app
has never been run against anything but one Redis instance).

## 3. Payment provider

`PAYMENT_DEFAULT_PROVIDER=local|stripe`, plus `STRIPE_SECRET_KEY`/
`STRIPE_WEBHOOK_SECRET`/`STRIPE_API_VERSION` once `stripe` is selected.
**`local` is the default everywhere today** — `LocalPaymentProvider`
fully simulates payment outcomes and never touches real money; this is
correct for every environment except a genuine production deployment
that intends to accept real payments (P0.1/P0.2 of the Master Roadmap
hardened the Stripe adapter itself — timeouts, retries, idempotency keys,
correct failed-webhook handling — but activating it here is a config
change, not further code work).

Once `stripe` is selected, configure Stripe's dashboard to send webhooks
to `POST https://<your-domain>/api/v1/payments/webhooks/stripe` — the
route is public (no auth token), correctly protected instead by real
HMAC-SHA256 signature verification against `STRIPE_WEBHOOK_SECRET`
(`stripePaymentProvider.js#verifyWebhook`), timing-safe compared.

## 4. Email provider

`EMAIL_PROVIDER=console|outbox|resend`, plus `RESEND_API_KEY`/`RESEND_FROM_ADDRESS`
once `resend` is selected. **`console` is the default everywhere today**
— `ConsoleEmailProvider` logs every email as a structured log line
instead of sending it; no customer or partner receives a real email in
any environment until `EMAIL_PROVIDER=resend` (or a future alternative
adapter implementing the same `EmailChannelAdapter` port) is configured
with a real account. This is one of the two things (with payments) most
likely to surprise someone expecting a "normal" production deployment —
until this is set, booking confirmations, cancellations, and refund
notifications are silently console-only.

`outbox` is for development and tests: every email becomes a file under
`EMAIL_OUTBOX_DIR`, in a folder named after the SHA-256 of the lowercase
address. Nothing leaves the machine. Production refuses to start with it.

### 4.1 What depends on email (Phase 1.8)

A new account exists only after its owner opens the link sent to the
address, and a password reset works only through email. Without a provider
that can deliver, production does not pretend: `POST /auth/register` and
`POST /auth/password-reset/request` answer 503 `EMAIL_DELIVERY_UNAVAILABLE`,
for every address alike. Logging in and everything a signed-in person does
keep working, except that an account with an unconfirmed address cannot book
or submit a partner application until it is confirmed.

**So a public launch needs a working provider first**: see §4.2. The adapter
is covered by tests against a simulated Resend. On 2026-12-25 it sent 69 real
messages in three languages to the owner's mailbox; Resend accepted them all.

**Limits.** An address receives at most five registration or verification
emails an hour, and, counted separately, five password-reset emails. A
registration link works for 24 hours, a password-reset link for one hour,
each once. Unfinished registrations, and links and codes that expired unused,
are deleted by an hourly job one day after they expire.

**Security notices.** The owner of an account is told by email when its
password is changed or reset, and when two-factor authentication is turned
on, moved to another app, turned off, given new recovery codes or removed by
the server command. These notices are not limited and cannot be switched
off. An outage of the provider delays them and does not undo the change.

**What happens when the provider is down.** Two kinds of email behave
differently on purpose:

| Email | When it cannot be sent |
|---|---|
| Registration, confirming an address | The person is waiting on the page and is told at once (503 `EMAIL_DELIVERY_FAILED`); "send again" works later. Nothing is tried behind their back |
| Staff invitation | The invitation exists; the inviter is told that the email was not sent and can invite the same address again |
| Password reset | Tried again for one hour. The link is made at the moment of sending, so it is never old. The page always gives the same answer |
| Bookings, listings and all other notifications; security notices | Tried again for three days |

The last two rows go through the table `email_outbox` (migration 0062). A row
is written when the event happens and is `PENDING` until it ends as `SENT`
(accepted by the provider), `FAILED` (the provider refused this very message
for good, such as an invalid address), `EXPIRED` (out of time) or `OBSOLETE`
(replaced by a newer request, or its subject is gone). Pauses between tries
grow: 1, 5, 15 and 30 minutes, 1 hour, 3 hours, then every 6 hours. A wrong
key, an unverified domain and a used-up quota are *not* final: correct them
and the waiting emails go out by themselves within six hours at most. To send
them at the next minute instead:

```
UPDATE email_outbox SET next_attempt_at = UTC_TIMESTAMP(3) WHERE status = 'PENDING';
```

The table survives restarts of the API and the loss of Redis. It holds no
link, token or finished text. Finished rows are deleted after 30 days.

**No email twice.** One notification can have only one row, one API process
at a time sends it, and every try carries the same idempotency key. Resend
remembers a key for 24 hours. A second copy is possible in one case: Resend
accepted a message, the API died before writing that down, and stayed off for
more than 24 hours.

**What to watch.** `an email was lost` and `emails ran out of time` in the
API's log and in the error tracker each mean that somebody was not told
something. Waiting and lost emails:

```
SELECT status, kind, last_error, COUNT(*), MIN(created_at)
FROM email_outbox WHERE status IN ('PENDING', 'FAILED', 'EXPIRED')
GROUP BY status, kind, last_error;
```

**Accounts that already exist** keep working. To see beforehand how many
would be asked to confirm their address before the next booking:

```
SELECT COUNT(*) FROM users WHERE is_email_verified = 0 AND deleted_at IS NULL;
```

### 4.2 Setting up Resend

Resend is the one real provider the code supports. Any other needs a new
adapter for the `EmailChannelAdapter` port.

**Already set up (owner, 2026-12-24); do not repeat it.** Free plan, domain
`desavii.com` (verified), region Ireland (`eu-west-1`), sender
`Desavii <info@desavii.com>`, and an API key. Records at Cloudflare, all of
them public and seen on 2026-12-25:

| Type | Name | Purpose |
|---|---|---|
| TXT | `resend._domainkey` | DKIM, signs the messages |
| CNAME, DNS only | `rsend` | return path in the region: bounces and SPF |
| CNAME, DNS only | `send` | return path: bounces and SPF |
| TXT | `_dmarc` | `v=DMARC1; p=none;` |

- **Incoming mail is separate.** The three MX records and the TXT
  `v=spf1 include:_spf.mx.cloudflare.net ~all` on `desavii.com` belong to
  Cloudflare Email Routing. Do not change them and do not turn on receiving
  in Resend.
- **Limits.** Free allows 100 emails a day and 3,000 a month. When the day's
  100 are used up, nobody can register until the next day, while
  notifications wait and are sent later. Review the plan before the launch.
- **Tracking** of opens and clicks stays off: click tracking would send every
  link, including password-reset links, through the provider.
- **DMARC.** `p=none` only observes. Once every sender of `desavii.com` mail
  passes, go on to `p=quarantine` and then `p=reject`. The policy covers the
  whole domain, ordinary mail included.
- **API key.** *Sending access* only, limited to the domain, one key per
  environment. It goes from Resend straight into the secret store or the
  server's `.env`, never into chat, a ticket, the repository, an image or a
  variable that starts with `VITE_`.

To switch it on:

1. **Variables** of the API:

   ```
   EMAIL_PROVIDER=resend
   RESEND_API_KEY=            # the only secret; you add it
   RESEND_FROM_ADDRESS=Desavii <info@desavii.com>
   WEB_APP_URL=https://<address of the site>
   CORS_ALLOWED_ORIGINS=https://<address of the site>
   ```

   Staging and production refuse to start with `EMAIL_PROVIDER=resend` unless
   `WEB_APP_URL` is https and one of the `CORS_ALLOWED_ORIGINS`.

   **Outside production** add `EMAIL_ALLOWED_RECIPIENTS`: the addresses,
   separated by commas, that agreed to receive test messages. Every other
   message is kept in the outbox folder, so demo accounts never receive
   anything. Automated tests (`NODE_ENV=test`) send to nobody, whatever is
   set.
2. **Controlled test.** On the machine that has the key, with a mailbox of
   your own:

   ```
   npm run email:verify-delivery --workspace apps/api -- --to <your mailbox> --locale hy
   ```

   This shows the settings and sends nothing; add `--confirm` to send one
   message. It works while `EMAIL_PROVIDER` is still `console`. An accepted
   message is not yet a delivered one: see it in the mailbox, outside the spam
   folder, with `spf=pass`, `dkim=pass` and `dmarc=pass` in its headers.
3. **Trial on staging**, with the team's own addresses at several mailbox
   providers (named in `EMAIL_ALLOWED_RECIPIENTS`) and in all three languages: registration, another email from
   the "send again" button, a second registration with the same address,
   password reset, a password change, a booking, and confirming an existing
   account.

**When an email does not arrive.** The API logs `Resend accepted an email`
with a `messageId`; what happened afterwards is in Resend's log under that
id. `Resend send failed` carries the reason Resend gave. A failure that may
pass within seconds is tried three times, a second apart; what happens after
that is described in §4.1. Addresses and texts are never logged.

**Turning it off or changing the key.** Create the new key, deploy it, then
delete the old one. With `EMAIL_PROVIDER=console` nothing is sent:
registration and password reset answer 503 again, and other emails wait for
up to three days and are sent when the provider is back.

## 5. AI provider

`AI_DEFAULT_PROVIDER=local|openai|anthropic|gemini|azure-openai|ollama`,
plus the matching provider's API key/model vars. **`local` is the
default everywhere today** — `LocalHeuristicProvider` is a deterministic,
keyword/template composer grounded in real listing/booking data, not a
language model. Every "AI" feature (trip planner, AI search, the
assistant, partner content generation) runs on this composer until a
real provider is configured. Activating a real provider is a genuine
product decision (cost, which model, prompt-injection/abuse
considerations for user-facing generation) — not something to flip on
purely as part of an environment-configuration pass.

## 6. Object storage

`STORAGE_PROVIDER=local|s3`, plus `STORAGE_S3_BUCKET`/`STORAGE_S3_REGION`/
`STORAGE_S3_ENDPOINT`/`STORAGE_S3_ACCESS_KEY_ID`/`STORAGE_S3_SECRET_ACCESS_KEY`/
`STORAGE_S3_FORCE_PATH_STYLE`/`STORAGE_S3_PUBLIC_BASE_URL` once `s3` is
selected. **`local` (disk-backed) is the default everywhere today** —
uploaded listing photos/message attachments/avatars are written to the
container's local filesystem, which does not survive a redeploy and
does not work across more than one running instance. **This one is not
optional for a real multi-instance production deployment** — `s3` (or
any S3-compatible provider: Cloudflare R2, DigitalOcean Spaces, MinIO,
real AWS S3) must be configured before running more than a single
instance, or before any deploy that recreates the container/volume.

`STORAGE_LOCAL_DIR` (default `uploads`, relative to `apps/api`) moves the
local folder; tests and verification runs should point it at a disposable
directory. Only the folders listed in
`infrastructure/storage/publicStorageFolders.js` are served under
`/uploads`; a new public folder must be added there.

**Private files (message attachments).** They are never public and are read
only through the API (`API_SPECIFICATION.md` §56). In `s3` mode they need
their own bucket, `STORAGE_S3_PRIVATE_BUCKET`, with all public access
blocked and no CDN in front; the same credentials must be able to read,
write and delete in it. The API refuses to start in `s3` mode when this
bucket is missing or is the public one.

Moving attachments that already exist (Phase 1.7, TD-077):

- `local`: nothing to move. The files stay where they are and stop being
  served publicly as soon as the new version runs.
- `s3`: attachments written by an earlier version are in the public bucket
  under `messaging/`. Before deploying:
  1. create the private bucket and block public access on it;
  2. copy the prefix with the same keys:
     `aws s3 sync s3://<public>/messaging/ s3://<private>/messaging/`;
  3. deploy with `STORAGE_S3_PRIVATE_BUCKET` set, then repeat step 2 for
     files uploaded in between;
  4. compare the object count and total size of both prefixes, and open an
     old attachment in the app;
  5. only then remove `messaging/` from the public bucket (including old
     object versions) and purge it from the CDN. Until this step the old
     copies are still public.

  No database change is needed: the stored address resolves to the same key.

## 7. Connector credential encryption

`CONNECTOR_CONFIG_ENCRYPTION_KEY`. Encrypts `inventory_connections.config`
at rest (would hold a real iCal/PMS/OTA API key once a partner connects
a live external calendar). Has a working development default — **a real
production deployment MUST override it** with a real, random secret
(`openssl rand -hex 32`) generated once and never rotated casually
(rotating it without a migration step makes every existing encrypted
`config` row unreadable — there is currently no key-rotation tooling;
treat this the same operational caution as a database credential).

### 7.1 Two-factor authentication

`TWO_FACTOR_ENCRYPTION_KEY`. Encrypts every authenticator secret at rest.
The same rules as above apply: a real, random secret of its own
(`openssl rand -hex 32`), stored with the other production secrets and
backed up with them, never rotated casually. **Production refuses to start
without it.** If the key is lost, no authenticator code can be checked any
more; people can still sign in with a recovery code and set up a new app.

**Deploying it the first time**

1. Back up the database, set `TWO_FACTOR_ENCRYPTION_KEY`, then run
   `npm run db:migrate`. It applies 0060 (second factor, sessions), 0061
   (email confirmation, setup codes), 0062 (waiting emails) and 0063 (the
   Moderator may approve companies). They add tables and that one right; no
   existing row changes. Going back (`migrate.js down 4`) drops
   those tables with their contents: every second factor, pending
   registration, setup code and waiting email.
2. Make sure every server's clock is synchronized (NTP). Codes are valid for
   30 seconds; a clock that is a minute off rejects all of them.
3. Everyone who signed in during the last 30 days stays signed in, except
   Admin, Super Admin and Moderator accounts: they are asked to log in again
   and must set up an authenticator app before anything else opens. The password alone is not
   enough for that; each of them needs a setup code (below).
4. Each of these people keeps their ten recovery codes away from the phone
   that holds the app. Two people should hold Super Admin, so that one can
   always work while the other recovers.

**Setup codes.** An Admin, Super Admin or Moderator can set up the first
authenticator only with a one-time code issued on the server, so that a
stolen password cannot claim the account's second factor. For each person:

1. Confirm who they are through a channel you already trust, such as a call
   to a known number.
2. Run, first without `--confirm` to see which account and database it is:

   ```
   npm run auth:issue-setup-code --workspace apps/api -- --email person@example.com
   npm run auth:issue-setup-code --workspace apps/api -- --email person@example.com --confirm
   ```

3. Read the code out during the call. Do not put it in an email, a ticket or
   the same message as a password. It is shown once and works once, for 24
   hours, for this account only. Issuing another one cancels it.
4. The person logs in, enters the code and sets up the app while you wait.

Every code issued is in the audit log as
`auth.two_factor_setup_code_issued`. The command refuses accounts whose role
does not require a second factor, and accounts that already have one.

**Giving someone one of these roles.** Issue the code after the role. If the
account already has a second factor that you cannot confirm is theirs, run
the reset below first: whoever knew the password could have added it.

**Lost phone:** log in with a recovery code, then Settings → Two-factor
authentication → Change authenticator app.

**Lost phone and recovery codes:** only someone with access to the server
can help (owner decision, Phase 1.8); the website has no such function.
Confirm who is asking through a channel you already trust — a call to a
known number, not an email — then run, first without `--confirm` to see
which account and database it would change:

```
npm run auth:reset-two-factor --workspace apps/api -- --email person@example.com
npm run auth:reset-two-factor --workspace apps/api -- --email person@example.com --confirm
```

It removes the account's second factor, ends all its sessions and writes
`auth.two_factor_reset_by_operator` to the audit log. The password stays.
It also prints a new setup code, handled as above; the person logs in and
sets up a new app with it.

## 8. JWT signing secrets

`JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`. Same pattern as above — real
working development defaults, both **must** be overridden with real,
random, per-environment secrets in production. Rotating either
invalidates every currently-issued token of that type (expected,
acceptable — access tokens are short-lived; a refresh-secret rotation
forces every session to re-authenticate).

How long a session lasts is a fixed rule, not a setting: at most 24 hours
from the sign-in for Super Admin, Admin and Moderator, at most 30 days for
everybody else (`API_SPECIFICATION.md` §7). `JWT_REFRESH_EXPIRY` is no longer
read; delete it where it is still set.

## 9. Error tracking / observability

`ERROR_TRACKING_PROVIDER=none|sentry`, plus `SENTRY_DSN` once `sentry`
is selected. **`none` is the default everywhere today** — every 5xx
response, uncaught exception, and failed background job is still
logged (structured, redacted), but nothing is forwarded anywhere beyond
stdout. A real production deployment should configure a real DSN before
launch — this is the single biggest gap between "logs exist" and
"someone finds out when something breaks" (see `docs/
OPERATIONS_BACKUP_RESTORE.md`'s disaster-recovery checklist for the
adjacent database-incident story; this is the application-error
equivalent). No frontend-error-tracking integration exists yet — only
the backend gained one (P0.8) — that remains a real, undone gap.

## 10. Public URL / CORS

Backend: `CORS_ALLOWED_ORIGINS` (comma-separated allowlist, no
wildcard — must include the real production frontend origin, e.g.
`https://desavii.com`). Frontend: `VITE_PUBLIC_SITE_URL` (no trailing
slash) — the canonical production origin used to build canonical/
hreflang/OG URLs and the sitemap/robots.txt (Phase 20 SEO).
**The confirmed production domain is `https://desavii.com`** — both of
these must reflect it in a real production deploy; neither should ever
be left at its localhost development default, and neither should ever
be set to an invented/guessed domain.

## 11. Background workers

Twelve BullMQ workers register themselves in `server.js` at process start:

| Worker | When |
|---|---|
| Hold expiry, vendor SLA, inventory reconciliation, advertisement lifecycle, scheduled blog posts, listing expiry, listing retention | repeated |
| Engagement analytics maintenance | daily |
| Notification delivery, local-payment settlement | per job |
| **Email outbox sweep** (§4.1) | every minute |
| **Expired data clean-up** (§4.1) | hourly |

Email depends on two of them: without the outbox sweep, an email that failed
once is never tried again. `GET /admin/system-health` shows both email queues.

They run in the SAME process as the HTTP server today (no separate
worker deployment/process type exists) — a real production deployment
should decide whether that's acceptable at expected load, or whether
these need splitting into a dedicated worker process/deployment before
they can contend with HTTP request handling for CPU/event-loop time
under real traffic. This is a genuine, currently-undecided operational
question, not something already resolved.

## 12. Rate limiting

`RATE_LIMIT_PUBLIC_PER_MINUTE`/`RATE_LIMIT_AUTHENTICATED_PER_MINUTE`/
`RATE_LIMIT_SENSITIVE_PER_MINUTE` have real, tested production-safe
defaults (20/300/10 per minute) — no action needed unless real traffic
patterns require tuning. `RATE_LIMIT_INTERNAL_BUILD_PER_MINUTE`/
`PRERENDER_INTERNAL_TOKEN` exist only for the build-time SEO prerender
pipeline (Phase 20) — leave `PRERENDER_INTERNAL_TOKEN` unset in a normal
running deployment; it's only needed in whatever environment actually
runs `npm run prerender`.

---

## Quick reference: what MUST change from its development default

| Variable | Dev default | Production requirement |
|---|---|---|
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | placeholder string | real, random, per-environment secret |
| `CONNECTOR_CONFIG_ENCRYPTION_KEY` | placeholder string | real, random secret (see §7 on rotation) |
| `TWO_FACTOR_ENCRYPTION_KEY` | placeholder string | real, random secret of its own (see §7.1) |
| `CORS_ALLOWED_ORIGINS` | `localhost:5173` | the real production frontend origin |
| `VITE_PUBLIC_SITE_URL` | unset (falls back to localhost) | `https://desavii.com` |
| `STORAGE_PROVIDER` | `local` | `s3` (or equivalent) before any multi-instance/redeploy-surviving deployment |
| `DATABASE_TLS_CA_FILE` | empty | the CA certificate, only when MySQL is not on the same machine (see §1) |
| `EMAIL_PROVIDER` | `console` | a real provider: without one nobody can register or reset a password (see §4.2) |
| `WEB_APP_URL` | `localhost:5173` | the real site, https, also in `CORS_ALLOWED_ORIGINS`; links in emails are built from it |
| `STORAGE_S3_PRIVATE_BUCKET` | empty | a separate private bucket, once `STORAGE_PROVIDER=s3` (see §6) |
| `PAYMENT_DEFAULT_PROVIDER` | `local` | `stripe` (with real keys), only once ready to accept real charges — see P0.1/P0.2 |
| `ERROR_TRACKING_PROVIDER` | `none` | a real provider, before launch — this is genuine production blindness otherwise |

Everything else (database/Redis connection details, rate-limit
thresholds, AI provider selection) has a real,
production-safe default or is a deliberate business/product decision
(which AI provider, if any) rather than an operational gap.
