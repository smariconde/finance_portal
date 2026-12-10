CREATE TABLE "assistant_note_archives" (
	"note_number" integer NOT NULL,
	"revision" integer NOT NULL,
	"archived" boolean NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "assistant_note_archives_note_number_revision_pk" PRIMARY KEY("note_number","revision"),
	CONSTRAINT "assistant_note_archives_revision_check" CHECK ("assistant_note_archives"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "assistant_notes" (
	"note_number" integer PRIMARY KEY NOT NULL,
	"rule_version" varchar(32) NOT NULL,
	"kind" varchar(16) NOT NULL,
	"subject" varchar(128) NOT NULL,
	"author" varchar(16) NOT NULL,
	"body" text NOT NULL,
	"evidence" jsonb NOT NULL,
	"prediction" jsonb,
	"written_at" timestamp with time zone NOT NULL,
	CONSTRAINT "assistant_notes_number_check" CHECK ("assistant_notes"."note_number" > 0),
	CONSTRAINT "assistant_notes_kind_check" CHECK ("assistant_notes"."kind" in ('observation', 'hypothesis', 'decision', 'open_question')),
	CONSTRAINT "assistant_notes_author_check" CHECK ("assistant_notes"."author" in ('owner', 'assistant')),
	CONSTRAINT "assistant_notes_body_check" CHECK (char_length("assistant_notes"."body") between 1 and 2000),
	CONSTRAINT "assistant_notes_evidence_check" CHECK ("assistant_notes"."evidence" is not null and jsonb_typeof("assistant_notes"."evidence") = 'array' and jsonb_array_length("assistant_notes"."evidence") <= 10),
	CONSTRAINT "assistant_notes_prediction_check" CHECK ("assistant_notes"."prediction" is null or ("assistant_notes"."kind" = 'hypothesis' and jsonb_typeof("assistant_notes"."prediction") = 'object'))
);
--> statement-breakpoint
ALTER TABLE "assistant_note_archives" ADD CONSTRAINT "assistant_note_archives_note_fk" FOREIGN KEY ("note_number") REFERENCES "public"."assistant_notes"("note_number") ON DELETE no action ON UPDATE no action;