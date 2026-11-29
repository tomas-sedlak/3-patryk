-- Initial Cloudflare D1 schema. Use a new numbered migration for later changes.
-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "mapImage" TEXT NOT NULL,
    "config" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "EventTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "owner" TEXT NOT NULL DEFAULT '',
    "phase" TEXT NOT NULL DEFAULT 'before',
    "status" TEXT NOT NULL DEFAULT 'todo',
    "dueDate" TEXT,
    "templateKey" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EventTask_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Venue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "mapX" REAL,
    "mapY" REAL,
    "eventId" TEXT NOT NULL,
    CONSTRAINT "Venue_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "start" TEXT NOT NULL,
    "end" TEXT NOT NULL,
    "track" TEXT,
    "parallelGroup" TEXT,
    "materialsUrl" TEXT,
    "venueId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    CONSTRAINT "Session_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Session_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'attendee',
    "locale" TEXT NOT NULL DEFAULT 'en',
    "interests" TEXT NOT NULL DEFAULT '[]',
    "isInternational" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Ticket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "walletPassId" TEXT,
    "checkedInAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Ticket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AgendaPick" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "groupKey" TEXT NOT NULL,
    CONSTRAINT "AgendaPick_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AgendaPick_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PushSubscription" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SessionCheckIn" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SessionCheckIn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SessionCheckIn_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Handshake" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Handshake_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Handshake_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Feedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Feedback_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Deck" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slides" TEXT NOT NULL DEFAULT '[]',
    CONSTRAINT "Deck_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DeckState" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "currentIndex" INTEGER NOT NULL DEFAULT 0,
    "isLive" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DeckState_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT,
    "url" TEXT NOT NULL,
    "caption" TEXT,
    "approved" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Photo_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Photo_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DemoClock" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'global',
    "offsetMs" INTEGER NOT NULL DEFAULT 0,
    "frozenAt" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "HelpRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "message" TEXT NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "EmailSignInToken" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "pendingProfile" TEXT,
    "expiresAt" REAL NOT NULL,
    "createdAt" REAL NOT NULL,
    "consumedAt" REAL
);

-- CreateIndex
CREATE UNIQUE INDEX "Event_slug_key" ON "Event"("slug");

-- CreateIndex
CREATE INDEX "EventTask_eventId_idx" ON "EventTask"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "EventTask_eventId_templateKey_key" ON "EventTask"("eventId", "templateKey");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_userId_key" ON "Ticket"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AgendaPick_userId_groupKey_key" ON "AgendaPick"("userId", "groupKey");

-- CreateIndex
CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");

-- CreateIndex
CREATE UNIQUE INDEX "SessionCheckIn_userId_sessionId_key" ON "SessionCheckIn"("userId", "sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "Handshake_fromUserId_toUserId_key" ON "Handshake"("fromUserId", "toUserId");

-- CreateIndex
CREATE UNIQUE INDEX "Feedback_userId_sessionId_key" ON "Feedback"("userId", "sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "Deck_sessionId_key" ON "Deck"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "DeckState_sessionId_key" ON "DeckState"("sessionId");

-- CreateIndex
CREATE INDEX "Photo_createdAt_idx" ON "Photo"("createdAt");

-- CreateIndex
CREATE INDEX "EmailSignInToken_email_createdAt_idx" ON "EmailSignInToken"("email", "createdAt");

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
