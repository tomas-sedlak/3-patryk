/**
 * Pure validation helpers for event notices.
 * No runtime imports; no mutation of inputs.
 */

export type EventNotice = {
  title: string;
  message: string;
  updatedAt: string;
};

export type NoticeInput = { clear: true } | { clear: false; title: string; message: string };

const TITLE_MAX = 100;
const MESSAGE_MAX = 500;

type ValidationSuccess = { value: NoticeInput; error?: never };
type ValidationFailure = { error: string; value?: never };
export type NoticeValidationResult = ValidationSuccess | ValidationFailure;

type ParseSuccess = EventNotice;
type ParseFailure = null;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readBoundedString(value: unknown, maxLength: number, field: string): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== "string") {
    return { ok: false, error: `${field} must be a string.` };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: `${field} must not be empty.` };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, error: `${field} must be at most ${maxLength} characters.` };
  }
  return { ok: true, value: trimmed };
}

/**
 * Validates unknown input into a NoticeInput.
 * - `{ clear: true }` clears the notice.
 * - Publishers omit `clear` and supply `title` and `message`.
 * Unknown fields are ignored.
 */
export function validateNoticeInput(input: unknown): NoticeValidationResult {
  if (!isPlainObject(input)) {
    return { error: "Input must be a plain object." };
  }

  if ("clear" in input && input.clear !== undefined) {
    if (input.clear === true) {
      return { value: { clear: true } };
    }
    return { error: "clear must be true when provided." };
  }

  const title = readBoundedString(input.title, TITLE_MAX, "title");
  if (!title.ok) {
    return { error: title.error };
  }

  const message = readBoundedString(input.message, MESSAGE_MAX, "message");
  if (!message.ok) {
    return { error: message.error };
  }

  return { value: { clear: false, title: title.value, message: message.value } };
}

/**
 * Parses unknown input into an EventNotice.
 * Returns only title, message, and a string updatedAt that parses to a finite date.
 */
export function parseEventNotice(input: unknown): ParseSuccess | ParseFailure {
  if (input === null || input === undefined) {
    return null;
  }
  if (!isPlainObject(input)) {
    return null;
  }

  const title = readBoundedString(input.title, TITLE_MAX, "title");
  if (!title.ok) {
    return null;
  }

  const message = readBoundedString(input.message, MESSAGE_MAX, "message");
  if (!message.ok) {
    return null;
  }

  const updatedAt = input.updatedAt;
  if (typeof updatedAt !== "string" || updatedAt.trim().length === 0) {
    return null;
  }
  const timestamp = Date.parse(updatedAt);
  if (!Number.isFinite(timestamp)) {
    return null;
  }

  return {
    title: title.value,
    message: message.value,
    updatedAt,
  };
}

/**
 * Parses a serialized config string and extracts its `organizerNotice` field.
 * Returns null when the string is not valid JSON, is not a plain object,
 * or the notice fails validation.
 */
export function noticeFromConfig(serialized: string): EventNotice | null {
  try {
    const raw: unknown = JSON.parse(serialized);
    if (isPlainObject(raw)) {
      return parseEventNotice(raw.organizerNotice);
    }
    return null;
  } catch {
    return null;
  }
}
