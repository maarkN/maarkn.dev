-- Drafts of the public projects and the history of their publications
-- (ADR 0005). Additive only: two new tables and an enum; the version of the app
-- that does not know them keeps working on this schema, and nothing public
-- reads them.

-- CreateEnum
CREATE TYPE "project_draft_status" AS ENUM ('open', 'published');

-- CreateTable
CREATE TABLE "ProjectDraft" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "slug" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "status" "project_draft_status" NOT NULL DEFAULT 'open',
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "apiKeyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "ProjectDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectPublication" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "slug" TEXT NOT NULL,
    "draftId" TEXT,
    "revision" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedBy" TEXT NOT NULL,
    "publishedByKeyId" TEXT,
    "auditId" TEXT,
    "undoneAt" TIMESTAMP(3),
    "undoneBy" TEXT,

    CONSTRAINT "ProjectPublication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectDraft_projectId_idx" ON "ProjectDraft"("projectId");

-- CreateIndex
CREATE INDEX "ProjectDraft_slug_idx" ON "ProjectDraft"("slug");

-- CreateIndex
CREATE INDEX "ProjectDraft_status_idx" ON "ProjectDraft"("status");

-- CreateIndex
CREATE INDEX "ProjectPublication_projectId_publishedAt_idx" ON "ProjectPublication"("projectId", "publishedAt");

-- CreateIndex
CREATE INDEX "ProjectPublication_draftId_idx" ON "ProjectPublication"("draftId");

-- AddForeignKey
ALTER TABLE "ProjectDraft" ADD CONSTRAINT "ProjectDraft_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectPublication" ADD CONSTRAINT "ProjectPublication_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectPublication" ADD CONSTRAINT "ProjectPublication_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "ProjectDraft"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- One open draft per project, and per slug of a project that does not exist
-- yet. Partial unique indexes, which Prisma cannot express, so they only live
-- here. A second proposal changes the open draft instead of opening another;
-- two at the same time are serialized by the application, and this is what
-- holds if anything ever skips it.
CREATE UNIQUE INDEX "ProjectDraft_one_open_per_project"
  ON "ProjectDraft"("projectId")
  WHERE "status" = 'open' AND "projectId" IS NOT NULL;

CREATE UNIQUE INDEX "ProjectDraft_one_open_new_per_slug"
  ON "ProjectDraft"("slug")
  WHERE "status" = 'open' AND "projectId" IS NULL;

-- A draft is closed exactly when it stopped being open.
ALTER TABLE "ProjectDraft" ADD CONSTRAINT "ProjectDraft_closed_when_not_open"
  CHECK (("status" = 'open') = ("closedAt" IS NULL));

-- An undone publication says who undid it.
ALTER TABLE "ProjectPublication" ADD CONSTRAINT "ProjectPublication_undone_by"
  CHECK (("undoneAt" IS NULL) = ("undoneBy" IS NULL));
