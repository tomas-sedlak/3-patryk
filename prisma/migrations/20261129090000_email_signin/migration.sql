CREATE TABLE "EmailSignInToken" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "pendingProfile" TEXT,
    "expiresAt" REAL NOT NULL,
    "createdAt" REAL NOT NULL,
    "consumedAt" REAL
);

CREATE INDEX "EmailSignInToken_email_createdAt_idx" ON "EmailSignInToken"("email", "createdAt");
