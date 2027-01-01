-- Manual rollback of 0095. The table is a compressed cache of rows that live in
-- their own tables; dropping it only makes the next cold read download them whole.
BEGIN;
DROP TABLE "read_checkpoints";
COMMIT;
