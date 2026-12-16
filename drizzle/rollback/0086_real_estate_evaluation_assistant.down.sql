-- Manual rollback of 0086. The column only caches the assistant's property
-- rows; the next run rebuilds them, so it drops freely. Runs of
-- real-estate-evaluation-1.3.0 then read as runs without them.
BEGIN;
ALTER TABLE "re_evaluation_runs" DROP CONSTRAINT "re_evaluation_runs_assistant_check";
ALTER TABLE "re_evaluation_runs" DROP COLUMN "assistant_brotli";
COMMIT;
