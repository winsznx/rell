CREATE TABLE "model_calls" (
	"id" text PRIMARY KEY NOT NULL,
	"role" text NOT NULL,
	"model" text NOT NULL,
	"input_hash" text NOT NULL,
	"output" jsonb NOT NULL,
	"input_tokens" integer NOT NULL,
	"cached_input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	"cost_usd" numeric(14, 8) NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "model_calls_lookup" ON "model_calls" USING btree ("role","model","input_hash");--> statement-breakpoint
CREATE INDEX "model_calls_at" ON "model_calls" USING btree ("at");