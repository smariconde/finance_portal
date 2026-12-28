CREATE TABLE "wealth_order_requests" (
	"request_id" uuid PRIMARY KEY NOT NULL,
	"holder_id" uuid NOT NULL,
	"kind" varchar(20) NOT NULL,
	"payload" jsonb NOT NULL,
	"status" varchar(20) NOT NULL,
	"code" varchar(64),
	"requested_at" timestamp with time zone NOT NULL,
	"answered_at" timestamp with time zone,
	"link_expires_at" timestamp with time zone,
	CONSTRAINT "wealth_order_requests_kind_check" CHECK ("wealth_order_requests"."kind" in ('order', 'repo', 'fund_subscription', 'fund_redemption') and jsonb_typeof("wealth_order_requests"."payload") = 'object'),
	CONSTRAINT "wealth_order_requests_status_check" CHECK ("wealth_order_requests"."status" in ('asked', 'link_sent', 'rejected', 'needs_declaration', 'failed') and ("wealth_order_requests"."status" = 'asked') = ("wealth_order_requests"."answered_at" is null) and ("wealth_order_requests"."status" = 'link_sent') = ("wealth_order_requests"."link_expires_at" is not null) and ("wealth_order_requests"."status" <> 'failed' or "wealth_order_requests"."code" is not null)),
	CONSTRAINT "wealth_order_requests_timeline_check" CHECK ("wealth_order_requests"."answered_at" is null or "wealth_order_requests"."answered_at" >= "wealth_order_requests"."requested_at")
);
--> statement-breakpoint
ALTER TABLE "wealth_order_requests" ADD CONSTRAINT "wealth_order_requests_holder_id_wealth_holders_holder_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."wealth_holders"("holder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wealth_order_requests_holder_idx" ON "wealth_order_requests" USING btree ("holder_id","requested_at");