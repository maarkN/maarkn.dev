-- A draft can be discarded in the backoffice: it leaves the review and stays
-- in the history (spec admin-portfolio-editor, "Descartar"). Additive only: a
-- new value of the enum; the version of the app that does not know it never
-- writes it, and reads every draft that is not `open` as closed.
ALTER TYPE "project_draft_status" ADD VALUE IF NOT EXISTS 'discarded';
