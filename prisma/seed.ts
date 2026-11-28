import { PrismaClient } from "@prisma/client";
import { readFileSync } from "fs";
import { join } from "path";

const prisma = new PrismaClient();

type EventConfig = {
  slug: string;
  name: string;
  date: string;
  timezone: string;
  venues: { id: string; name: string; mapX?: number; mapY?: number }[];
  sessions: {
    id: string;
    title: string;
    start: string;
    end: string;
    venueId: string;
    track: string | null;
    parallelGroup: string | null;
  }[];
  mapImage: string;
};

async function main() {
  const raw = readFileSync(join(process.cwd(), "data/event.json"), "utf8");
  const config: EventConfig = JSON.parse(raw);

  await prisma.helpRequest.deleteMany();
  await prisma.photo.deleteMany();
  await prisma.deckState.deleteMany();
  await prisma.deck.deleteMany();
  await prisma.feedback.deleteMany();
  await prisma.handshake.deleteMany();
  await prisma.sessionCheckIn.deleteMany();
  await prisma.pushSubscription.deleteMany();
  await prisma.agendaPick.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.user.deleteMany();
  await prisma.session.deleteMany();
  await prisma.venue.deleteMany();
  await prisma.event.deleteMany();
  await prisma.demoClock.deleteMany();

  const event = await prisma.event.create({
    data: {
      slug: config.slug,
      name: config.name,
      date: config.date,
      timezone: config.timezone,
      mapImage: config.mapImage,
      config: raw,
    },
  });

  for (const v of config.venues) {
    await prisma.venue.create({
      data: {
        id: v.id,
        name: v.name,
        mapX: v.mapX ?? null,
        mapY: v.mapY ?? null,
        eventId: event.id,
      },
    });
  }

  for (const s of config.sessions) {
    await prisma.session.create({
      data: {
        id: s.id,
        title: s.title,
        start: s.start,
        end: s.end,
        track: s.track,
        parallelGroup: s.parallelGroup,
        venueId: s.venueId,
        eventId: event.id,
      },
    });

    // Seed a starter deck with placeholder slides for main + breakouts
    if (s.id === "main" || s.id.startsWith("b")) {
      await prisma.deck.create({
        data: {
          sessionId: s.id,
          title: `${s.title} slides`,
          slides: JSON.stringify([
            `/slides/${s.id}-1.svg`,
            `/slides/${s.id}-2.svg`,
            `/slides/${s.id}-3.svg`,
          ]),
        },
      });
      await prisma.deckState.create({
        data: {
          sessionId: s.id,
          currentIndex: 0,
          isLive: false,
        },
      });
    }
  }

  await prisma.demoClock.create({
    data: { id: "global", offsetMs: 0, frozenAt: "10:55" },
  });

  const demos = [
    {
      name: "Alex Attendee",
      email: "attendee@daypath.dev",
      role: "attendee",
      isInternational: false,
      interests: ["AI", "Product"],
    },
    {
      name: "Ines International",
      email: "guest@daypath.dev",
      role: "guest",
      isInternational: true,
      interests: ["Climate", "Design"],
    },
    {
      name: "Sam Staff",
      email: "staff@daypath.dev",
      role: "staff",
      isInternational: false,
      interests: [],
    },
    {
      name: "Pat Speaker",
      email: "speaker@daypath.dev",
      role: "speaker",
      isInternational: false,
      interests: ["AI"],
    },
    {
      name: "Olivia Organizer",
      email: "organizer@daypath.dev",
      role: "organizer",
      isInternational: false,
      interests: [],
    },
  ];

  for (const d of demos) {
    await prisma.user.create({
      data: {
        name: d.name,
        email: d.email,
        role: d.role,
        isInternational: d.isInternational,
        interests: JSON.stringify(d.interests),
      },
    });
  }

  console.log(`Seeded event ${event.name} with ${config.sessions.length} sessions`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
