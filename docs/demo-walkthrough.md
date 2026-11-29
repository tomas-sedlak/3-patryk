# Five-minute Daypath walkthrough

Open [events.sobek.sk](https://events.sobek.sk). The presentation flow is: **Plan → Register → Check in → Choose a session → Present → Share a photo → Give feedback → Recap**.

This is your presentation script for the live app. The event contains clearly fictional presentation records: 12 attendees, three speakers, planning tasks, feedback, help requests and a three-slide keynote. Use your own verified account for interactive steps; the fictional contacts do not receive email.

The content uses the existing session IDs `main`, `b1`, `b2`, and `lunch`, with richer titles and an Emma Wilson keynote deck. Speaker professions and organizations are presentation metadata; the current app does not expose a speaker-directory editor. The gallery starts empty: capture a harmless object or venue detail during the walkthrough. Existing real decks and announcements are preserved.

## Prepare before presenting

- Open the live app and sign in with your organizer email before presenting. An organizer can also open the speaker console and entrance scanner, so you do not need separate staff or speaker accounts. Use a second browser profile/device with an owned, verified attendee email for the participant side. `example.com` contacts cannot receive sign-in links; there is no public role-switch bypass.
- Open **Speaker console** and select the main keynote to check the supplied three-slide deck. A PowerPoint file you own is optional if you want to demonstrate importing. Allow email delivery time before the timed presentation. Camera access requires HTTPS and the user's permission; request it during the scanner/photo steps, not silently beforehand.
- The app uses the real clock and configured event date. When presenting before the scheduled event, Home correctly shows the upcoming session; open `/live/main` directly to demonstrate slides. Do not promise a simulated clock or label a future session as happening now.
- Keep photos and participants' real information off a public presentation unless they agreed. Start with an empty gallery and capture a harmless object or venue detail rather than a person's face.

## Timed flow

| Time | Click path and action | What to say |
| --- | --- | --- |
| 0:00–0:40 | Organizer `/organizer` → **Planning**. Show phases, owners and progress. Expand **Add a task**, or edit an existing task in the approved presentation environment; demonstrate the owner or progress filter. | “Preparation, event-day operations and follow-up use one checklist. Each task has an owner, deadline and progress.” |
| 0:40–1:10 | **Programme** → show room management and session times. Open **Run sheet** in the workspace header; choose a room and show the CSV/print actions, then return. | “The organizer manages rooms and sessions in one place. The app rejects overlapping bookings in the same room, and the team can take a room-specific run sheet.” |
| 1:10–1:50 | Attendee browser → landing page **Register** or **Sign in**. Request a sign-in link using an owned address; show the delivered email, open it and select **Continue**. If delivery is slow, use the already-verified attendee browser and describe the completed flow. Open **Ticket**. | “Participants join in their browser. Email verification gives them their own signed entrance QR—there is no app download or shared demo account.” |
| 1:50–2:15 | Open `/staff/scan` in the organizer's browser → allow the camera when prompted, scan the attendee's entrance QR. Show the success message. Fallback: Organizer → **Attendees**, search the verified attendee and select **Check in**. | “The entrance team sees who arrived. If a participant cannot show a QR, organizers can check them in by name.” |
| 2:15–2:40 | Attendee → **Agenda** → **Pick** one parallel breakout. Open **More** → **Venue map**, then return to Agenda. | “Participants choose one overlapping breakout and can find the room. Their choice stays attached when the organizer changes a title or room.” |
| 2:40–3:30 | Organizer → **Speaker console** (`/speaker/main`). Use the supplied keynote, select **Go live**, then **Fullscreen**. Advance with **Next** or arrow keys while the second device opens **Live** (`/live/main`). Finish with **Exit fullscreen** and **End live**. Optionally use **Upload presentation** with an owned `.pptx`, wait for conversion and review it first. | “The presenter controls fullscreen slides while participants follow on their devices. PowerPoint can also be imported as static slide images; video, animations and complex formatting may not carry over.” |
| 3:30–3:55 | Attendee → **Gallery** → **Open camera**. Allow camera access, select **Capture photo**, review the harmless object/venue image, then **Post photo**. | “Participants review their photo before posting. Organizers can review and hide photos.” |
| 3:55–4:20 | Open `/feedback/main` as the attendee. Enter a short comment, then select **Positive**, **Neutral** or **Needs attention** to send. | “Feedback is a quick session rating with an optional comment. Organizers can review patterns and export the responses.” |
| 4:20–5:00 | Attendee → **More** → **Event recap**. Show breakout choice, feedback and photos. Explain that “Sessions you checked into” requires a room/session QR scan and differs from entrance check-in. Finish in Organizer → **Feedback** or **Communications** → **Help desk**. | “After the event, each participant keeps their own recap. Organizers finish with feedback, requests and follow-up tasks, ready to reuse the same workflow for the next event.” |

## Optional handoff points

- **Communications → Event notice:** publish a concise room or timing update in the approved presentation environment, then show it on attendee Home or Agenda. This is a saved announcement; it is separate from optional push notifications.
- **Home → Help:** send a test request using the owned attendee account; organizer **Communications → Help desk** can mark it resolved or reopen it. Do not submit a fictional emergency or contact real venue staff as part of a presentation.
- **Networking:** attendee **Profile** shows a Handshake QR; another signed-in participant scans it through **Open scanner (handshake / room)**. That creates a connection visible in the personal recap.

No database reset, bulk deletion, role bypass or sample-photo import is part of this script. Changing live records, sending announcements or applying the fixture should happen only in the explicitly approved environment.
