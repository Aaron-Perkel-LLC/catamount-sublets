CREATE TABLE "undeliverable_addresses" (
	"address" text PRIMARY KEY NOT NULL,
	"reason" text NOT NULL,
	"detail" text,
	"provider_email_id" text,
	"first_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_at" timestamp with time zone DEFAULT now() NOT NULL,
	"events" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "undeliverable_addresses_lowercase_check" CHECK ("undeliverable_addresses"."address" = lower("undeliverable_addresses"."address")),
	CONSTRAINT "undeliverable_addresses_reason_check" CHECK ("undeliverable_addresses"."reason" in ('bounce', 'suppressed'))
);
