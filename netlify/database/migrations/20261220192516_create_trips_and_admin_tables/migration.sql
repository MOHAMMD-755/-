CREATE TABLE "admin_auth" (
	"id" integer PRIMARY KEY,
	"salt" text NOT NULL,
	"hash" text NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"token_hash" text PRIMARY KEY,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizer_settings" (
	"id" integer PRIMARY KEY,
	"organizer_phone" text DEFAULT '' NOT NULL,
	"updated_at" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"ip" text PRIMARY KEY,
	"count" integer NOT NULL,
	"reset_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trips" (
	"id" text PRIMARY KEY,
	"position" integer NOT NULL,
	"is_open" boolean DEFAULT true NOT NULL,
	"data" jsonb NOT NULL
);
