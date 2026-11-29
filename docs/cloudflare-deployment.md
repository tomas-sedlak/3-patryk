# Cloudflare deployment

Daypath runs as a Cloudflare Worker using vinext, with D1 for application data and R2 for uploaded photos and slide images. `cloudflare.config.ts` declares the Worker `daypath-events`, D1 binding `DB` (`daypath-events-db`), R2 binding `UPLOADS` (`daypath-events-uploads`) and native email binding `EMAIL`. The configured public origin and custom domain are `https://events.sobek.sk`.

These instructions describe deployment preparation. A successful local build does not mean the site is deployed, the custom domain is connected, or sign-in email delivery is enabled.

## Account and email setup

1. Authenticate the project CLI with `npx cf auth login`, then check `npx cf auth whoami`.
2. Enable Cloudflare Email Sending for the account and verify the sending domain `sobek.sk`. The native `EMAIL` binding allows the sender `login@sobek.sk`; no email API token is needed in the deployed Worker. Email Routing alone does not provide arbitrary-recipient transactional sending; the account must support Email Sending and allow the intended recipients.
3. Supply these Worker secrets privately through Cloudflare's Worker settings or the installed CLI's secret-management command. Never put real credentials or organizer addresses in tracked files.

| Variable | Value |
| --- | --- |
| `SESSION_SECRET` | Independently generated random value, at least 32 characters |
| `TICKET_JWT_SECRET` | A different random value, at least 32 characters |
| `ORGANIZER_EMAILS` | Comma-separated email addresses authorized to become organizers |

`APP_URL=https://events.sobek.sk` and `CLOUDFLARE_EMAIL_FROM=login@sobek.sk` are non-secret configuration values. `APP_URL` must match the final HTTPS origin because sign-in links are built from it. Local Node development has no native binding and uses the REST fallback, which additionally requires `CLOUDFLARE_ACCOUNT_ID` and a scoped `CLOUDFLARE_EMAIL_API_TOKEN` authorized to send account email. Native-binding delivery failures are reported to the user rather than silently retried through REST. Optional Web Push also needs `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`. Missing push credentials do not prevent email sign-in.

The registration page requests an email link. The user opens that link and explicitly selects **Continue** to create a session. Links expire after 15 minutes and can be consumed once. Existing user roles are preserved; public registration cannot select staff, speaker or organizer privileges. An address in `ORGANIZER_EMAILS` receives organizer access only after email verification. Staff and speaker accounts must be provisioned with the correct role privately in the database; there are no public role-switch buttons.

## Database preparation

The tracked `d1/migrations/0001_initial.sql` contains the full empty schema and atomic room-name/session-overlap guards. It is for a **new D1 database**, not an existing SQLite database. Later schema changes must be separate numbered migration files.

```sh
npm install
npm run db:cloudflare:prepare
npm run build:vinext
```

The preparation command writes `d1/seed-event.sql` from `data/event.json` and never connects to a database. The explicit `node scripts/prepare-cloudflare-db.mjs --write-initial` mode can create a missing initial migration or confirm an identical one; it refuses to replace a different existing initial migration.

The bootstrap contains only the configured event, rooms and sessions. No sample accounts, frozen clock, photos, slide decks or prefilled tasks are inserted. It preserves existing rows when run again; change live event settings, rooms and sessions through the organizer interface rather than expecting the bootstrap to overwrite them.

Create or select the D1 database and R2 bucket in the account and connect them to the configured bindings. The deployment flow may provision named resources; check the deployment output and use the resulting D1 database ID in the commands below. Applying SQL is an intentional database mutation and should be done only after reviewing the target and SQL files.

```sh
npx cf d1 migrations apply <DATABASE_ID> --dir d1/migrations
```

To apply the bootstrap, use the D1 console to run `d1/seed-event.sql`, or pass the file contents as the `sql` member of a JSON request to the installed CLI. In PowerShell:

```powershell
$seedRequestPath = Join-Path $env:TEMP 'daypath-event-bootstrap.json'
@{ sql = Get-Content -LiteralPath 'd1/seed-event.sql' -Raw } |
  ConvertTo-Json -Depth 3 |
  Set-Content -LiteralPath $seedRequestPath -Encoding utf8
npx cf d1 raw <DATABASE_ID> --body "@$seedRequestPath"
```

Keep local simulations separate from production by adding `--local` to supported D1 commands. The old `npm run db:seed` and `db:reset` commands are destructive developer-fixture tools and must not be used for this deployment.

## Publish and verify

```sh
npm run deploy:vinext
```

Configure the Worker's custom domain as `events.sobek.sk` in Cloudflare, then confirm the domain and HTTPS certificate are active. Ensure secrets are attached to the same deployed Worker. If the CLI requires account login, resource selection or deployment approval, finish that step before treating the site as live.

Verify:

- The landing page has registration/sign-in forms, appearance selection, and no demo accounts or role-switch controls.
- Register a real address, receive the email from the configured sender, select Continue, and verify that reusing the link fails.
- A verified allowlisted organizer can open the workspace; an ordinary attendee cannot open organizer APIs.
- Programme edits persist, overlapping room bookings return a conflict, and retrying the starter checklist preserves task owners and completion.
- Upload a photo and slide image, reload, and confirm they are served from the R2-backed upload route.
- Live slides and the gallery update across browsers; enable notifications only when Web Push is configured.

Camera scanning requires HTTPS and a camera-capable browser. Check the generated run sheet's print preview before printing copies. No account or attendee data should be cleared as part of deployment verification.
