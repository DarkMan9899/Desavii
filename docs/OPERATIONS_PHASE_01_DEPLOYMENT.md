# Deploying Phase 01

One ordered checklist for the first deployment of Phase 01 (sign-in, sessions,
second factor, email). Background for each setting:
`OPERATIONS_ENVIRONMENT_CONFIGURATION.md`. Backups:
`OPERATIONS_BACKUP_RESTORE.md`.

**A push to `main` deploys by itself.** Once the CI jobs `build`, `test` and
`integration` pass, the job `deploy` runs `/usr/local/bin/desavii-deploy` on
the server. Therefore part A is finished, and ticked, before the push.

The deploy script lives on the server and is not in this repository. What it
does is not known here; step 1 finds out.

---

## A. Before the push

### 1. Look at the server (changes nothing)

```bash
sudo cat /usr/local/bin/desavii-deploy
node --version && npm --version
command -v node && command -v npm
pm2 list                     # or: systemctl list-units | grep -i desavii
timedatectl                  # must say "System clock synchronized: yes"
df -h
redis-cli ping               # PONG
```

Write down:

- [ ] which user runs the API, with which Node, and which process manager
      restarts it
- [ ] whether the script runs `npm ci`, the build, **`npm run db:migrate`** and
      a restart, and in which order. If it does not migrate, step 9 is yours
- [ ] whether the script stops when a command fails (`set -e`)
- [ ] whether MySQL runs on the same machine (`DATABASE_HOST`)
- [ ] `STORAGE_PROVIDER`: `local` or `s3`
- [ ] whether the uploads folder is inside the checkout and survives a deploy

And two questions to the production database, which only read:

```sql
SELECT version, name FROM schema_migrations ORDER BY version DESC LIMIT 3;
SELECT code FROM attribute_definitions
 WHERE code IN ('guide_type', 'transport_modes', 'meals_included', 'weather_policy',
                'end_point_type', 'end_point_details', 'seating_type');
```

- [ ] The newest migration is 0059. If it is older, the ones in between are
      applied in step 9 too: read them first
- [ ] Seven codes. If fewer, the tour and venue facts of the release of
      2026-11-20 are missing in production. That is older than Phase 01 and
      does not stop this deployment, but partners cannot fill them in (TD-117)

### 2. Back up

- [ ] Database, on the server, in the current checkout:

  ```bash
  npm run db:backup --workspace apps/api
  npm run db:backup:verify --workspace apps/api -- --file=./backups/<file>.sql
  ```

  The second command restores the file into a temporary database and removes
  it again. Copy the file to another machine.
- [ ] The API's `.env`, and the uploads folder with `STORAGE_PROVIDER=local`.
- [ ] Note the current commit: `git rev-parse HEAD`. It is the way back.

### 3. Node.js 24.24.0

The new code needs Node 24 for the build as well as at run time. The code that
is live today also runs on Node 24, so upgrade first and deploy afterwards.

- [ ] Install Node 24.24.0 (it brings npm 11) for the user that runs the API
      **and** for the user that runs the deploy script.

  With nvm:

  ```bash
  nvm install 24.24.0 && nvm alias default 24.24.0
  ```

  With packages of the system (Debian, Ubuntu), use NodeSource's `node_24.x`
  repository and check that it installs 24.24.0 or newer.
- [ ] Restart the API so that it runs on the new Node. With PM2, also
      `pm2 update`; with systemd, check the path in `ExecStart`.
- [ ] `curl -s http://127.0.0.1:4000/health/ready` answers 200.

**Back:** install the previous version again (`nvm alias default <old>`) and
restart. Keep the old version on the server until step 14 is done.

npm 11 may print a list of packages with install scripts. It is a notice; the
installation is complete without them.

### 4. Settings of the API

Add to the API's environment. The version that is live today ignores the ones
it does not know, so they can be added in advance.

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` (check that it is set) |
| `TWO_FACTOR_ENCRYPTION_KEY` | new random value, see step 5 |
| `EMAIL_PROVIDER` | `resend` |
| `RESEND_API_KEY` | a key of its own for production, *Sending access*, only for `desavii.com` |
| `RESEND_FROM_ADDRESS` | `Desavii <info@desavii.com>` |
| `WEB_APP_URL` | `https://desavii.com` |
| `CORS_ALLOWED_ORIGINS` | contains `https://desavii.com` |
| `DATABASE_TLS_CA_FILE` | **only if MySQL is on another machine**: path of its CA certificate |
| `STORAGE_S3_PRIVATE_BUCKET` | **only with `STORAGE_PROVIDER=s3`**, see step 7 |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CONNECTOR_CONFIG_ENCRYPTION_KEY` | must already be random values of their own; do not change them now |
| `JWT_REFRESH_EXPIRY` | delete; no longer read |

- [ ] All set. The file is readable only by the user that runs the API
      (`chmod 600`).
- [ ] Payments stay as they are (`PAYMENTS_PAUSED.md`).

### 5. Key of the second factor

- [ ] Generate it on the server and put it straight into the environment:

  ```bash
  openssl rand -hex 32
  ```

- [ ] Keep a copy with the other production secrets. If it is lost, no
      authenticator code can be checked any more.

### 6. Resend

- [ ] Domain `desavii.com` is **Verified** in Resend, open and click tracking
      are off.
- [ ] The plan fits the launch: Free ends at 100 emails a day, and then nobody
      can register until the next day.

### 7. Private attachments (only with `STORAGE_PROVIDER=s3`)

- [ ] A second bucket exists, all public access is blocked, and the API's
      credentials may read, write and delete in it.
- [ ] Existing attachments are copied with the same keys:
      `aws s3 sync s3://<public>/messaging/ s3://<private>/messaging/`

With `STORAGE_PROVIDER=local` there is nothing to do: the files stop being
public as soon as the new version runs.

### 8. Redis and background work

- [ ] Redis runs and restarts with the server. Without it, queues stop and the
      strict request limits do not apply.
- [ ] The API is one long-running process. The twelve background workers,
      the one that sends waiting emails included, run inside it; there is no
      second service to start.

---

## B. Deploy

- [ ] Choose a quiet hour. Admins, Super Admins and Moderators will be signed
      out; so will everyone who signed in more than 30 days ago.
- [ ] Have each of these people reachable by phone for the setup codes.
- [ ] Push. Watch CI and the `deploy` job.

### 9. Migrations 0060, 0061, 0062, 0063

Run by the deploy script, or, if step 1 showed that it does not, at once by
hand:

```bash
npm run db:migrate:status --workspace apps/api
npm run db:migrate --workspace apps/api
npm run db:migrate:status --workspace apps/api
```

0060 to 0062 only add tables. 0063 adds one right: the Moderator may approve
companies. No existing row changes, and the previous version keeps working
with all of them. Until they are applied, the new version cannot sign anybody
in.

- [ ] Status shows all four as applied.
- [ ] `npm run db:seed` is **not** part of a deployment. In production it stops
      with an error and changes nothing.

### 10. Health

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4000/health/live
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4000/health/ready
```

- [ ] Both answer 200. **`ready` is the one that counts**: it checks MySQL and
      Redis. `live` answers 200 even when the API cannot log in to MySQL.

If the API does not start, its last log line names the setting that is missing.
If `ready` answers 503 and the log says `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`,
`DATABASE_TLS_CA_FILE` is missing.

---

## C. After the deployment

### 11. One email

```bash
npm run email:verify-delivery --workspace apps/api -- --to <your mailbox> --locale hy --confirm
```

- [ ] It arrives outside the spam folder, with `spf=pass`, `dkim=pass` and
      `dmarc=pass`.

### 12. Setup codes

Nobody with the role Super Admin, Admin or Moderator can sign in before this.
For each of them, with the person on the phone:

```bash
npm run auth:issue-setup-code --workspace apps/api -- --email <address>
npm run auth:issue-setup-code --workspace apps/api -- --email <address> --confirm
```

- [ ] A Super Admin first, then everyone else.
- [ ] Each keeps the ten recovery codes away from the phone.

### 13. Try it, on the real site

- [ ] Register with an address of your own: the email arrives, the link opens
      the account
- [ ] Sign out, sign in, reset the password: the email arrives, the link works
      once
- [ ] Sign in as Super Admin with the second factor; the admin area opens
- [ ] Sign in as a partner; own listings and bookings are there
- [ ] Open `/en/partner` as a customer: no access
- [ ] Request a booking of a listing of your own: the partner's email arrives,
      and the customer's says that the request awaits confirmation.
      Reject it: the customer's email arrives
- [ ] Open an old message attachment, then its address in a private window:
      no access
- [ ] Home, Search and one listing page, in three languages, on a phone

### 14. Watch for the first days

```sql
SELECT status, kind, last_error, COUNT(*) FROM email_outbox GROUP BY 1, 2, 3;
```

- [ ] No growing number of `PENDING`, no `FAILED` you cannot explain
- [ ] Resend → Emails: no bounces
- [ ] Server log: no `an email was lost`, no `emails ran out of time`

With S3: copy once more what was uploaded in between, compare the number of
files, and only then remove `messaging/` from the public bucket.

---

## D. Going back

| What is wrong | What to do |
|---|---|
| API does not start | Read the log, correct the setting, restart. Nothing else is needed |
| Emails do not go out | Correct the setting. Notifications wait up to three days. `EMAIL_PROVIDER=console` stops sending |
| New version is faulty | Deploy the commit noted in step 2 again, through `git revert` and a push, or by hand on the server. **Leave the new tables**: the old version ignores them, and second factors survive until the next try |
| Node 24 is the problem | Step 3, "Back". Only together with the old commit: the new code does not build on Node 20 |
| Database is damaged | `OPERATIONS_BACKUP_RESTORE.md`, §4. Last resort: everything since the backup is lost |

`npm run db:migrate:down --workspace apps/api -- 4` removes the four
migrations **with everything in their tables**: all second factors, sessions,
unfinished registrations and waiting emails. A normal way back does not need
it.
