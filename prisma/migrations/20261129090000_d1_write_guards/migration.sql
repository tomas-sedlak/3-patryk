-- These guards run atomically with each write on SQLite and Cloudflare D1.
-- Existing rows remain untouched; only conflicting new/changed values are rejected.
CREATE TRIGGER "Session_no_overlap_insert"
BEFORE INSERT ON "Session"
WHEN EXISTS (
  SELECT 1 FROM "Session" AS existing
  WHERE existing."eventId" = NEW."eventId"
    AND existing."venueId" = NEW."venueId"
    AND existing."start" < NEW."end"
    AND existing."end" > NEW."start"
)
BEGIN
  SELECT RAISE(ABORT, 'daypath_session_overlap');
END;

CREATE TRIGGER "Session_no_overlap_update"
BEFORE UPDATE OF "start", "end", "venueId", "eventId" ON "Session"
WHEN EXISTS (
  SELECT 1 FROM "Session" AS existing
  WHERE existing."id" <> OLD."id"
    AND existing."eventId" = NEW."eventId"
    AND existing."venueId" = NEW."venueId"
    AND existing."start" < NEW."end"
    AND existing."end" > NEW."start"
)
BEGIN
  SELECT RAISE(ABORT, 'daypath_session_overlap');
END;

CREATE TRIGGER "Venue_unique_name_insert"
BEFORE INSERT ON "Venue"
WHEN EXISTS (
  SELECT 1 FROM "Venue" AS existing
  WHERE existing."eventId" = NEW."eventId"
    AND LOWER(TRIM(existing."name")) = LOWER(TRIM(NEW."name"))
)
BEGIN
  SELECT RAISE(ABORT, 'daypath_venue_name_conflict');
END;

CREATE TRIGGER "Venue_unique_name_update"
BEFORE UPDATE OF "name", "eventId" ON "Venue"
WHEN EXISTS (
  SELECT 1 FROM "Venue" AS existing
  WHERE existing."id" <> OLD."id"
    AND existing."eventId" = NEW."eventId"
    AND LOWER(TRIM(existing."name")) = LOWER(TRIM(NEW."name"))
)
BEGIN
  SELECT RAISE(ABORT, 'daypath_venue_name_conflict');
END;
