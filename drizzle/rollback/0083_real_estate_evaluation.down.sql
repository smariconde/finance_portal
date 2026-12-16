-- Manual rollback of 0083. An evaluation run is derived: the next run rebuilds
-- it from what is stored, so its tables drop freely. Its jobs are a log of the
-- job queue: refuse while one exists, so a rollback never discards them by
-- accident.
BEGIN;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "ingestion_jobs" WHERE "job_kind" = 'real_estate_evaluation'
  ) THEN
    RAISE EXCEPTION 'a real estate evaluation job exists; resolve its records deliberately before rolling back 0083';
  END IF;
END
$$;
DROP TRIGGER IF EXISTS "re_deal_settings_data_version" ON "public"."re_deal_settings";
DELETE FROM "data_versions"
  WHERE "table_name" IN ('re_evaluation_runs', 're_unit_evaluations', 're_deal_settings');
DROP TABLE "re_unit_evaluations";
DROP TABLE "re_evaluation_runs";
ALTER TABLE "ingestion_jobs" ALTER COLUMN "job_kind" TYPE text;
DROP TYPE "public"."ingestion_job_kind";
CREATE TYPE "public"."ingestion_job_kind" AS ENUM ('sec_companyfacts_backfill', 'sec_companyfacts_refresh', 'yahoo_prices_refresh', 'argentina_data_refresh', 'alpha_vantage_consensus_refresh', 'market_calendar_refresh', 'real_estate_location_refresh');
ALTER TABLE "ingestion_jobs" ALTER COLUMN "job_kind" TYPE "public"."ingestion_job_kind" USING "job_kind"::"public"."ingestion_job_kind";
COMMIT;
