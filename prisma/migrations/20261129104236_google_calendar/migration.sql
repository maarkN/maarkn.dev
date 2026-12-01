-- The Google Calendar connection (ADR 0004): the encrypted credential, which
-- calendars the week shows, and the link between an interview and the
-- compromisso the backoffice created for it in "Entrevistas". Nothing of the
-- personal calendar is stored.
--
-- Additive only: two new tables and an enum. The version of the app that does
-- not know them keeps working on this schema.

-- CreateEnum
CREATE TYPE "calendar_pending_action" AS ENUM ('create', 'update', 'delete');

-- CreateTable
CREATE TABLE "GoogleCalendarConnection" (
    "id" TEXT NOT NULL DEFAULT 'google',
    "accountEmail" TEXT,
    "refreshTokenCipher" TEXT,
    "scopes" TEXT[],
    "selectedCalendarIds" TEXT[],
    "interviewsCalendarId" TEXT,
    "appOrigin" TEXT NOT NULL,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoogleCalendarConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewCalendarLink" (
    "id" TEXT NOT NULL,
    "interviewId" TEXT NOT NULL,
    "calendarId" TEXT,
    "eventId" TEXT,
    "etag" TEXT,
    "eventStart" TIMESTAMP(3),
    "eventEnd" TIMESTAMP(3),
    "goneAt" TIMESTAMP(3),
    "pending" "calendar_pending_action",
    "pendingError" TEXT,
    "pendingSince" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InterviewCalendarLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InterviewCalendarLink_interviewId_key" ON "InterviewCalendarLink"("interviewId");

-- CreateIndex
CREATE INDEX "InterviewCalendarLink_pending_idx" ON "InterviewCalendarLink"("pending");

-- CreateIndex
CREATE INDEX "InterviewCalendarLink_calendarId_eventId_idx" ON "InterviewCalendarLink"("calendarId", "eventId");

-- AddForeignKey
ALTER TABLE "InterviewCalendarLink" ADD CONSTRAINT "InterviewCalendarLink_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- --------------------------------------------------------------------------
-- Prisma does not express CHECK constraints. The app holds both rules; these
-- hold them against hand-made SQL.
-- --------------------------------------------------------------------------

-- One account: the backoffice has one person using it.
ALTER TABLE "GoogleCalendarConnection" ADD CONSTRAINT "GoogleCalendarConnection_single_row"
  CHECK ("id" = 'google');

-- The credential is only ever stored encrypted: every value the cipher writes
-- starts with its version tag, and a Google refresh token never does.
ALTER TABLE "GoogleCalendarConnection" ADD CONSTRAINT "GoogleCalendarConnection_token_encrypted"
  CHECK ("refreshTokenCipher" IS NULL OR "refreshTokenCipher" LIKE 'gcm1.%');
