-- Manual rollback of 0091. The column only caches what the assistant needs to
-- audit one home; the next run rebuilds it, so it drops freely. Runs of
-- real-estate-evaluation-1.7.0 then read as runs without evidence.
BEGIN;
ALTER TABLE "re_unit_evaluations" DROP CONSTRAINT "re_unit_evaluations_evidence_check";
ALTER TABLE "re_unit_evaluations" DROP COLUMN "evidence_brotli";
COMMIT;
