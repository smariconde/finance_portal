-- Manual rollback of 0088. The tables only count what the runtime read from the
-- database per UTC day and which monthly alerts were sent; dropping them loses
-- the month's tally (Neon's console still has its own) and may repeat an alert.
BEGIN;
DROP TABLE "database_transfer_alerts";
DROP TABLE "database_transfer_days";
COMMIT;
