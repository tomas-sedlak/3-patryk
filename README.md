# Daypath — Beyond the Agenda

Live app: [events.sobek.sk](https://events.sobek.sk). Register or request an email sign-in link; organizer access is granted only after verification against the deployment allowlist.

PWA for **TECH FORWARD** (12 May 2027): Wallet-style QR entrance, Web Push, personal agenda, **live slides on every device**, and a crowd **photo gallery**. No app download.

## Stack

- React / App Router UI and APIs, deployed to Cloudflare Workers with vinext
- Prisma with Cloudflare D1; SQLite for local Node development
- Cloudflare R2 for uploaded photos and slides
- Web Push (VAPID) + Service Worker
- Database-backed live deck and gallery updates

## Deployment

See [Cloudflare deployment](docs/cloudflare-deployment.md) for the D1 schema, event-only bootstrap, R2 bindings, verified email sign-in, secrets and the `events.sobek.sk` custom domain.

```bash
npm install
npm run db:cloudflare:prepare
npm run build:vinext
```

The SQL preparation command only writes reviewable files; it does not connect to a database. Deploy after configuring the resources and secrets described in the deployment guide.

## Local development

```bash
npm install
cp .env.example .env
npx prisma migrate deploy
npx prisma db execute --file d1/seed-event.sql --schema prisma/schema.prisma
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Set independent session/ticket secrets of at least 32 characters and configure Cloudflare Email Sending before signing in. For local development, set `APP_URL=http://localhost:3000` so links return to the local server. Register or sign in with your email, open the delivered link, and select **Continue**. The link expires after 15 minutes and works once. Configure organizer addresses privately in `ORGANIZER_EMAILS`; no public form can select a privileged role.

## Reuse for another event

1. Edit [`data/event.json`](data/event.json) (venues, sessions, push copy).
2. Run `npm run db:cloudflare:prepare` and review the resulting event-only bootstrap.
3. Apply it to a new event database following the deployment guide. For an existing event, use the organizer settings and programme tools to preserve live data.

## Key routes

- `/` register · `/home` Now/Next · `/agenda` Build My Day
- `/ticket` entrance pass · `/live/[sessionId]` synced slides
- `/gallery` crowd photos · `/profile` handshake QR · `/recap`
- `/staff/scan` · `/speaker/[sessionId]` · `/organizer`

## Speaker presentations

Open the speaker console, select a session and use **Upload presentation**. Choose one `.pptx` file up to 25 MB, or up to 50 PNG, JPEG or WebP images (5 MB each and 50 MB combined). PowerPoint slides are converted in the browser and uploaded as static images. Review the imported formatting before going live; animations and video are not included. A failed import keeps the current deck in place. Image files can also be used when a presentation needs exact formatting.

**Fullscreen** expands the presentation stage and keeps playback controls available. In fullscreen, use Right Arrow, Page Down or Space for the next slide; Left Arrow or Page Up for the previous slide; Home/End for the first/last slide. Escape exits fullscreen without ending the broadcast. **Go live** starts attendee synchronization; fullscreen alone does not start it. **End live** ends synchronization and leaves the slides available for replay.

## Organizer operations

Verify an email address authorized in `ORGANIZER_EMAILS` and open `/organizer`:

The workspace uses a desktop sidebar and a mobile **Workspace section** picker. **Overview** shows event statistics and shortcuts; **Planning** contains the checklist; **Programme** contains rooms and sessions; **Attendees** manages arrivals; **Communications** contains notices, push announcements, and the help desk; **Feedback** shows reviews; **Gallery** handles moderation; **Settings** contains event details and the full CSV export. Sections have shareable URLs such as `/organizer?section=planning`. Switching sections keeps unsaved forms and filters in place, and browser Back/Forward returns to earlier sections. The **Run sheet** link remains available in the workspace header. Now/Next uses the actual date and time in the configured event timezone.

Every screen has a **System / Light / Dark** appearance selector. System follows the device appearance; a manual selection is remembered in this browser. The interface uses the platform's system font and adjusts its surfaces and controls for both themes. Printed run sheets use dark text on white regardless of appearance.

- **Event settings:** The organizer can edit the event’s name, date, timezone, and the root‑relative path to a local image. Only the format of dates, timezones, and the path is validated—file existence isn’t checked, so the organizer must ensure the asset exists. Changes are saved to the database/config without reseeding, preserving sessions, attendees, tasks, and all current deadlines/times. `data/event.json` remains unchanged; reseeding would overwrite these settings.

- **Event planning board:** create and assign tasks before, during, and after the event, with deadlines and progress. Start with nine reusable tasks dated relative to the event date. Repeating the template request preserves existing tasks, owners, and completion. Open tasks appear first, ordered by deadline; completed tasks move to the end. Filter by phase and completion, or refresh for a teammate's changes. Owner names are labels and do not send notifications.

- **Help desk** – Refreshes manually and every 30 seconds while visible; lists unresolved requests first; filters by All/Open/Resolved; supports Resolve and Reopen actions; rows remain unchanged when a resolve/reopen request fails (Refresh DOES load new data); displays errors if server updates fail; Attendee Help form retains the message on failure and blocks duplicate sends during pending or success windows.
- **CSV export** – Full organizer export now quotes commas, newlines, and double quotes, sanitizes formula‑starting prefixes, and preserves the original section/key/value structure.

- **Programme manager:** edit session titles, start/end times, and rooms without changing source files. Saves reject invalid times, rooms from another event, and overlapping bookings in the same room. Adjacent sessions and parallel sessions in different rooms are allowed. Agenda picks and session check-ins remain attached to the session.
- **Attendee directory:** search by name or email, filter arrived/expected attendees and international guests, and see breakout choices. Speakers are included; staff and organizer accounts are excluded. “Expected” includes people who have registered but do not yet have a ticket.
- **Export filtered CSV:** download the currently visible attendees, arrival timestamps, and breakout choices. Spreadsheet formulas in attendee-provided values are escaped.
- **Refresh arrivals:** retrieve current check-in data. Saved programme changes appear when attendees refresh their agenda; use the existing Web Push controls to announce a change. Edits are stored in the database; reseeding replaces them with `data/event.json`.

Run organizer validation tests with Node.js 22.18+:

```bash
node --experimental-strip-types --test tests/organizer.test.mjs
node --experimental-strip-types --test tests/tasks.test.mjs tests/task-order.test.mjs
```

For existing local Node databases, apply additive migrations with `npx prisma migrate deploy` and regenerate the client with `npx prisma generate`. Cloudflare D1 uses the separate numbered SQL migrations in `d1/migrations`; see the deployment guide. No reset is needed.

## PERUN coding workflow

This is a development helper for code drafts, reviews, and test suggestions; it does not add an AI feature to the event website. Requires Node.js 22.18+ and no additional packages.

Put `PERUN_API_KEY`, `PERUN_BASE_URL`, and optionally `PERUN_MODEL` from `.env.example` into `.env.perun.local`. This file is ignored by Git. The default model is `gpt-oss-120b`.

```bash
npm run ai -- --prompt "Write a JavaScript function that detects overlapping event sessions."
npm run ai -- --input .perun/task.txt --output .perun/result.txt
npm run ai -- --input .perun/task.txt --model deepseek-v4.1-flash --max-tokens 2048
npm run ai -- --models
npm run ai -- --help
npm run ai:test
```

Prompts can also be piped to `npm run ai -- --input -`. Keep prompt/response files in `.perun/` (ignored). Review generated code and run project checks before using it. Only send relevant code and requirements; leave out secrets and attendee data. The helper reports failures and truncated responses rather than silently accepting incomplete code.

### PERUN coding subagent

The local worker can request file tools through the API and complete a small coding task. Permissions are enforced by the local runner; it does not inherit unrestricted access to your computer.

```bash
npm run ai:agent -- --task "Read src/lib/tasks.ts and write tests for its date validation in tests/date-validation.test.mjs. Change only that test file."
npm run ai:agent -- --input .perun/task.txt
npm run ai:agent -- --task "Review src/lib/organizer.ts for edge cases" --read-only
npm run ai:agent -- --help
npm run ai:agent:test
```

| Default permission | Scope |
| --- | --- |
| Read/list | Project text source and documentation |
| Write | Text files under `src/`, `tests/`, `public/`, `data/` |
| Blocked files | Secrets, `.env*`, databases, credentials, Git internals, generated/dependency folders, links, agent instructions |
| Blocked actions | Shell commands, installing packages, Git operations, changing permissions, outside-project access, D drive |

Existing files in permitted folders can be overwritten. Give the worker a small, explicit task and review its diff before running generated code. It reports changed files and stops at a bounded turn/tool/context limit. Its final API turn requests a summary without further tool access. Use `--max-turns` (1–12), `--max-tokens` (256–4096), or `--model` to override the defaults. Broader actions remain with the supervising agent and the normal approval system; the worker cannot approve itself.

## Developer verification

Unit tests run without a deployed account or database. Bootstrap tests use in-memory SQLite to validate the D1 schema, safe retries and SQL quoting.

```bash
node --experimental-strip-types --test tests/*.test.mjs
```

Legacy `*.check.mjs` HTTP scenarios were written for disposable fixtures and some still assume the removed quick-login endpoint or simulated clock. They must be updated for verified-email authentication before use; they are not production smoke tests. `prisma/seed.ts`, `npm run db:seed` and `db:reset` are destructive developer-fixture tools and must never target real event data. The branding check also temporarily changes event settings in its fixed disposable fixture. No camera or push-delivery verification is implied by unit tests.

## Platform notes

- iOS Web Push requires **Add to Home Screen**.
- The entrance QR is signed and can be saved as an image; no unconfigured wallet integration is presented.
- HTTPS is required for camera + push in real venues.
