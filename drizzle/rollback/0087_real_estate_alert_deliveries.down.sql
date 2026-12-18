-- Manual rollback of 0087. The table only records which evaluation runs were
-- already alerted and the last baseline; dropping it makes the next run seed a
-- new baseline (one "alertas activas" message), never a flood.
BEGIN;
DROP TABLE "re_alert_deliveries";
COMMIT;
