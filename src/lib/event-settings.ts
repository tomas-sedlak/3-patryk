/** Editable, user-facing event settings (kept free of imports so it can run anywhere). */
export type EventSettings = {
  name: string;
  date: string;
  timezone: string;
  mapImage: string;
};

export type EventSettingsResult =
  | { value: EventSettings; error?: never }
  | { error: string; value?: never };

const NAME_MAX = 120;
const TIMEZONE_MAX = 100;
const MAP_IMAGE_MAX = 300;

const MAP_IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".svg"];

function isPlainObject(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

/** Strict YYYY-MM-DD with a real Gregorian calendar date in 1900..9999. */
function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (year < 1900 || year > 9999) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}

function isValidTimezone(value: string): boolean {
  if (value.trim().length === 0 || value.length > TIMEZONE_MAX) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * Local, root-relative image path such as `/maps/venue.svg`.
 * Rejects absolute/protocol-relative URLs, query strings, fragments, backslashes,
 * whitespace/control characters, traversal segments (plain or percent-encoded)
 * and anything that is not a raster/svg image.
 */
function isValidMapImage(value: string): boolean {
  if (value.length === 0 || value.length > MAP_IMAGE_MAX) return false;
  if (value[0] !== "/") return false;
  if (value[1] === "/") return false;
  // No backslashes, colons, query strings or fragments.
  if (value.includes("\\") || value.includes(":") || value.includes("?") || value.includes("#")) {
    return false;
  }
  // No whitespace or control characters.
  if (/[\s\u0000-\u001f\u007f]/.test(value)) return false;
  // No ".." segments, encoded slashes/backslashes/dots, or double-encoded dots.
  if (value.includes("..") || value.includes("%")) return false;
  // Each segment must be a normal path piece.
  const segments = value.split("/").slice(1);
  if (segments.some((segment) => segment.length === 0)) return false;
  if (segments.some((segment) => !/^[A-Za-z0-9._~-]+$/.test(segment))) return false;
  const lower = value.toLowerCase();
  return MAP_IMAGE_EXTENSIONS.some((extension) => lower.endsWith(extension));
}

export function validateEventSettings(input: unknown): EventSettingsResult {
  if (!isPlainObject(input)) {
    return { error: "Event settings must be an object." };
  }

  const { name, date, timezone, mapImage } = input;

  if (typeof name !== "string") {
    return { error: "Event name must be a string." };
  }
  const trimmedName = name.trim();
  if (trimmedName.length < 1 || trimmedName.length > NAME_MAX) {
    return { error: `Event name must be 1-${NAME_MAX} characters.` };
  }

  if (typeof date !== "string") {
    return { error: "Event date must be a string." };
  }
  if (!isValidDate(date)) {
    return { error: "Event date must be a real YYYY-MM-DD date between 1900 and 9999." };
  }

  if (typeof timezone !== "string") {
    return { error: "Event timezone must be a string." };
  }
  const trimmedTimezone = timezone.trim();
  if (!isValidTimezone(trimmedTimezone)) {
    return { error: "Event timezone must be a valid IANA time zone." };
  }

  if (typeof mapImage !== "string") {
    return { error: "Map image must be a string." };
  }
  if (!isValidMapImage(mapImage)) {
    return {
      error:
        "Map image must be a local root-relative image path (png, jpg, jpeg, webp or svg).",
    };
  }

  return {
    value: {
      name: trimmedName,
      date,
      timezone: trimmedTimezone,
      mapImage,
    },
  };
}
