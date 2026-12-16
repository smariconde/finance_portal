-- Manual rollback of 0085. The column only caches the list and map index;
-- the next run rebuilds it, so it drops freely. Runs of
-- real-estate-evaluation-1.2.0 then read as runs without it.
BEGIN;
ALTER TABLE "re_evaluation_runs" DROP CONSTRAINT "re_evaluation_runs_index_check";
ALTER TABLE "re_evaluation_runs" DROP COLUMN "index_brotli";
COMMIT;
