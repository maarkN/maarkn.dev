-- The sent document: the exact PDF a recruiter received, kept with the
-- application in the database (ADR 0002), not in a volume. The pre-deploy
-- `pg_dump` carries it, and it is never served from `/uploads`, which is
-- public and cached forever.
--
-- Additive only: a new enum, a new table, its CHECKs and triggers. The
-- version of the app that does not know the table keeps working. What it
-- cannot do any more is delete an application that has a sent document: the
-- foreign key refuses it (ON DELETE RESTRICT), because the document cannot go.

-- CreateEnum
CREATE TYPE "sent_document_kind" AS ENUM ('cv', 'cover_letter');

-- CreateTable
CREATE TABLE "SentDocument" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "kind" "sent_document_kind" NOT NULL,
    "fileName" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL,
    "lastMcpTool" TEXT,
    "lastApiKeyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SentDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SentDocument_applicationId_kind_sentAt_idx" ON "SentDocument"("applicationId", "kind", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "SentDocument_applicationId_sha256_key" ON "SentDocument"("applicationId", "sha256");

-- AddForeignKey
ALTER TABLE "SentDocument" ADD CONSTRAINT "SentDocument_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- --------------------------------------------------------------------------
-- Prisma does not express CHECKs or triggers (and ignores them when it looks
-- for drift). The app checks the file before writing (`checkSentPdf`); these
-- hold the same rules against any other writer: hand-made SQL, a restore, a
-- future screen that forgets the check.
-- --------------------------------------------------------------------------

-- A PDF of 1 byte to 3 MB (3 MiB, 3145728 bytes: `SENT_DOCUMENT_MAX_BYTES`),
-- whose size and hash are the ones of its content. `%PDF-` is 25 50 44 46 2d.
ALTER TABLE "SentDocument" ADD CONSTRAINT "SentDocument_file"
  CHECK (
    "sizeBytes" BETWEEN 1 AND 3145728
    AND "sizeBytes" = octet_length("content")
    AND "sha256" = encode(sha256("content"), 'hex')
    AND substring("content" FROM 1 FOR 5) = '\x255044462d'::bytea
    AND lower("fileName") LIKE '%_.pdf'
  );

-- Immutable once sent. `sentAt` is NOT NULL, so every row has been sent: no
-- UPDATE, no DELETE, no TRUNCATE. Sending a new version is an INSERT, and the
-- previous one stays in the history.
CREATE FUNCTION "sent_document_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'sent document is immutable: % refused', TG_OP
    USING ERRCODE = 'restrict_violation',
          HINT = 'Attach the new file as another document; the sent one stays in the history.';
END;
$$;

CREATE TRIGGER "SentDocument_immutable_row"
  BEFORE UPDATE OR DELETE ON "SentDocument"
  FOR EACH ROW EXECUTE FUNCTION "sent_document_immutable"();

CREATE TRIGGER "SentDocument_immutable_truncate"
  BEFORE TRUNCATE ON "SentDocument"
  FOR EACH STATEMENT EXECUTE FUNCTION "sent_document_immutable"();

-- At most 10 sent documents per application, CV and letter together
-- (`SENT_DOCUMENT_MAX_PER_APPLICATION`). A sent document cannot be deleted, so
-- without a cap only the MCP's rate limit would bound what an agent attaches.
-- The row lock on the application makes two inserts for it wait for each
-- other; under READ COMMITTED (the default) each statement of the function
-- takes a new snapshot, so the second one counts after the first committed.
-- Triggers are created after the data in a restore (post-data), so a restore
-- does not go through this.
CREATE FUNCTION "sent_document_cap"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  held integer;
BEGIN
  PERFORM 1 FROM "Application" WHERE "id" = NEW."applicationId" FOR NO KEY UPDATE;
  SELECT count(*) INTO held FROM "SentDocument" WHERE "applicationId" = NEW."applicationId";
  IF held >= 10 THEN
    RAISE EXCEPTION 'sent document cap: the application already has % sent documents, at most 10', held
      USING ERRCODE = 'check_violation',
            HINT = 'A sent document cannot be deleted, so its slot never comes back. Raising the cap is a decision of its own.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "SentDocument_cap"
  BEFORE INSERT ON "SentDocument"
  FOR EACH ROW EXECUTE FUNCTION "sent_document_cap"();
