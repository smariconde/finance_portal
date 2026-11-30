-- Manual rollback of 0063. The /inmuebles visit is a reading aid (ADR 0079):
-- dropping its row only loses the next session's «desde tu visita» marks.
BEGIN;
DELETE FROM "surface_visits" WHERE "surface" = 'inmuebles';
ALTER TABLE "surface_visits" DROP CONSTRAINT "surface_visits_surface_check";
ALTER TABLE "surface_visits" ADD CONSTRAINT "surface_visits_surface_check" CHECK ("surface_visits"."surface" in ('argentina'));
COMMIT;
