export type Role = "attendee" | "guest" | "staff" | "speaker" | "organizer";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isInternational: boolean;
  locale: string;
  interests: string[];
};

export type EventConfig = {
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
  landmarks?: { id: string; title: string; hint: string; venueId: string }[];
  pushTemplates: Record<string, string>;
  interestTags: string[];
};

export type RealtimeEvent =
  | { channel: string; type: "deck"; data: { sessionId: string; index: number; isLive: boolean; updatedAt: string } }
  | { channel: string; type: "gallery"; data: { id: string; url: string; caption: string | null; createdAt: string } }
  | { channel: string; type: "help"; data: { id: string; message: string } }
  | { channel: string; type: "ping"; data: { t: number } };
