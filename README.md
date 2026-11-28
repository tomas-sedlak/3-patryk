# Daypath — Beyond the Agenda

PWA for **TECH FORWARD** (12 May 2027): Wallet-style QR entrance, Web Push, personal agenda, **live slides on every device**, and a crowd **photo gallery**. No app download.

## Stack

- Next.js App Router (UI + API)
- Prisma + SQLite
- Web Push (VAPID) + Service Worker
- Server-Sent Events for live decks & gallery

## Quick start

```bash
npm install
cp .env.example .env   # or use the committed local .env for demos
npx prisma migrate dev
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Demo jump-in accounts

| Role | Email |
|------|-------|
| Attendee | `attendee@daypath.dev` |
| International guest | `guest@daypath.dev` |
| Staff | `staff@daypath.dev` |
| Speaker | `speaker@daypath.dev` |
| Organizer | `organizer@daypath.dev` |

## Reuse for another event

1. Edit [`data/event.json`](data/event.json) (venues, sessions, push copy).
2. Run `npm run db:seed`.
3. Ship the same app.

## Demo script (~3 min)

1. Register as international guest → **Ticket** QR / Wallet card
2. **Agenda** → pick Breakout 1
3. Staff → **Scan** entrance QR → checked in
4. Organizer → send Web Push / set demo clock
5. Speaker → **Go live** → attendee `/live/main` follows slides
6. Gallery → capture photo → appears live
7. **Recap** + mention `event.json` swap for 2028

## Key routes

- `/` register · `/home` Now/Next · `/agenda` Build My Day
- `/ticket` entrance pass · `/live/[sessionId]` synced slides
- `/gallery` crowd photos · `/profile` handshake QR · `/recap`
- `/staff/scan` · `/speaker/[sessionId]` · `/organizer`

## Notes

- iOS Web Push requires **Add to Home Screen**.
- Google Wallet API is optional; the entrance QR is a real signed token either way.
- HTTPS (e.g. Vercel) is required for camera + push in real venues.
