export const organizerSections = [
  { id: "overview", label: "Overview", description: "Your event at a glance." },
  { id: "planning", label: "Planning", description: "Keep preparation and follow-up on track." },
  { id: "programme", label: "Programme", description: "Manage sessions, rooms and the event schedule." },
  { id: "attendees", label: "Attendees", description: "Find participants and manage arrivals." },
  { id: "communications", label: "Communications", description: "Share updates and respond to requests." },
  { id: "feedback", label: "Feedback", description: "Understand how your sessions are going." },
  { id: "gallery", label: "Gallery", description: "Review the photos shared by participants." },
  { id: "settings", label: "Settings", description: "Event details, exports and demo controls." },
] as const;

export type OrganizerSectionId = typeof organizerSections[number]["id"];

export function organizerSection(value: string | null | undefined): OrganizerSectionId {
  return organizerSections.find((section) => section.id === value)?.id ?? "overview";
}
