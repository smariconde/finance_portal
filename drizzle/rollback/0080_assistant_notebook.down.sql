-- Manual rollback of 0080. The assistant's notebook holds the owner's and the
-- assistant's notes, which cannot be rebuilt from any source: refuse while any
-- exists.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "assistant_notes") THEN
    RAISE EXCEPTION 'assistant notes exist; export them deliberately before rolling back 0080';
  END IF;
END
$$;
DROP TABLE "assistant_note_archives";
DROP TABLE "assistant_notes";
COMMIT;
