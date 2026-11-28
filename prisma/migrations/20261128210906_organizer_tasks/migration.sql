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

-- CreateIndex
CREATE INDEX "EventTask_eventId_idx" ON "EventTask"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "EventTask_eventId_templateKey_key" ON "EventTask"("eventId", "templateKey");
