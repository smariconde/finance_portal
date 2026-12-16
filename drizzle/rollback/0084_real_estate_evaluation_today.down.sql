-- Manual rollback of 0084. The column only caches what «Hoy» and the portfolio
-- show; the next run rebuilds it, so it drops freely. Runs of
-- real-estate-evaluation-1.1.0 then read as runs without it.
BEGIN;
ALTER TABLE "re_evaluation_runs" DROP CONSTRAINT "re_evaluation_runs_today_check";
ALTER TABLE "re_evaluation_runs" DROP COLUMN "today";
COMMIT;
