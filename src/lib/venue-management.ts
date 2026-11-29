export interface OrganizerVenue {
  id: string;
  name: string;
  mapX: number | null;
  mapY: number | null;
}

export interface VenueInput {
  name: string;
  mapX: number | null;
  mapY: number | null;
}

/**
 * Validates an unknown input as a {@link VenueInput}.
 * Returns a discriminated union with either a validated value or an error message.
 */
export function validateVenueInput(
  input: unknown
): { value: VenueInput; error?: never } | { error: string; value?: never } {
  // Basic type checks
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { error: "Input must be a non‑null object" };
  }

  const { name, mapX, mapY } = input as Record<string, unknown>;


  // Validate name
  if (typeof name !== "string") {
    return { error: "Name must be a string" };
  }
  const trimmedName = name.trim();
  if (trimmedName.length === 0) {
    return { error: "Name cannot be empty" };
  }
  if (trimmedName.length > 120) {
    return { error: "Name must be at most 120 characters" };
  }

  // Validate coordinates
  const bothNull = mapX === null && mapY === null;
  const bothNumber = typeof mapX === "number" && typeof mapY === "number";

  if (bothNull) {
    // ok, keep as nulls
  } else if (bothNumber) {
    const x = mapX as number;
    const y = mapY as number;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return { error: "Coordinates must be finite numbers" };
    }
    if (x < 0 || x > 100 || y < 0 || y > 100) {
      return { error: "Coordinates must be between 0 and 100 inclusive" };
    }
  } else {
    return { error: "Coordinates must be either both null or both numbers" };
  }

  const result: VenueInput = {
    name: trimmedName,
    mapX: mapX as number | null,
    mapY: mapY as number | null,
  };

  return { value: result };
}

/**
 * Finds a venue with a duplicate name (case‑insensitive, trimmed).
 * Returns the matching venue object (id and name) or undefined.
 */
export function duplicateVenueName(
  name: string,
  venues: Pick<OrganizerVenue, "id" | "name">[],
  excludeId?: string
): Pick<OrganizerVenue, "id" | "name"> | undefined {
  const normalized = name.trim().toLowerCase();
  return venues.find((v) => {
    if (excludeId && v.id === excludeId) return false;
    return v.name.trim().toLowerCase() === normalized;
  });
}
