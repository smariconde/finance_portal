-- The owners withdrew «Plan» and «Proyección» (ADR 0093, 2026-12-28). It refuses to
-- drop a table that still holds something they typed.
DO $$
BEGIN
	IF EXISTS (SELECT 1 FROM "wealth_policies") OR EXISTS (SELECT 1 FROM "wealth_projections") THEN
		RAISE EXCEPTION 'wealth_policies or wealth_projections still holds rows';
	END IF;
END $$;--> statement-breakpoint
DROP TABLE "wealth_policies";--> statement-breakpoint
DROP TABLE "wealth_projections";
