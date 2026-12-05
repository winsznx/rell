CREATE TABLE "agents" (
	"name" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"uaid" text NOT NULL,
	"identity_input" jsonb NOT NULL,
	"identity_sequence" integer
);
--> statement-breakpoint
CREATE TABLE "auth_challenges" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"network" text NOT NULL,
	"nonce" text NOT NULL,
	"message" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "candidates" (
	"id" text PRIMARY KEY NOT NULL,
	"finding_id" text NOT NULL,
	"code" text NOT NULL,
	"params" jsonb NOT NULL,
	"numbers" jsonb NOT NULL,
	"allowed" boolean NOT NULL,
	"refusal_code" text
);
--> statement-breakpoint
CREATE TABLE "decisions" (
	"id" text PRIMARY KEY NOT NULL,
	"finding_id" text NOT NULL,
	"owner_id" text NOT NULL,
	"candidate_id" text,
	"owner_choice" boolean DEFAULT false NOT NULL,
	"scout" jsonb,
	"checker" jsonb,
	"final" text,
	"reason" text NOT NULL,
	"refusal" jsonb,
	"finding" jsonb NOT NULL,
	"state" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "findings" (
	"id" text PRIMARY KEY NOT NULL,
	"scan_id" text NOT NULL,
	"owner_id" text NOT NULL,
	"kind" text NOT NULL,
	"ref" jsonb NOT NULL,
	"fingerprint" text NOT NULL,
	"state" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hcs_records" (
	"id" text PRIMARY KEY NOT NULL,
	"topic_id" text NOT NULL,
	"sequence" integer,
	"type" text NOT NULL,
	"decision_id" text,
	"agent" text NOT NULL,
	"payload" jsonb NOT NULL,
	"submitted_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"tx_id" text
);
--> statement-breakpoint
CREATE TABLE "health_checks" (
	"id" text PRIMARY KEY NOT NULL,
	"dependency" text NOT NULL,
	"status" text NOT NULL,
	"latency_ms" integer,
	"detail" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "limits" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"per_action_hbar" numeric(38, 0) NOT NULL,
	"per_day_hbar" numeric(38, 0) NOT NULL,
	"reserve_floor" numeric(38, 0) NOT NULL,
	"max_impact_bps" integer NOT NULL,
	"slippage_bps" integer NOT NULL,
	"signed_message" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owners" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"network" text NOT NULL,
	"evm_address" text,
	"key_type" text NOT NULL,
	"verified_at" timestamp with time zone,
	"acct_salt" text NOT NULL,
	"accepted_public_trail_at" timestamp with time zone,
	CONSTRAINT "owners_account_id_unique" UNIQUE("account_id")
);
--> statement-breakpoint
CREATE TABLE "paid_calls" (
	"id" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"network" text NOT NULL,
	"amount" numeric(38, 0) NOT NULL,
	"settlement_tx" text,
	"response_hash" text NOT NULL,
	"price" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scans" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"network" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"facts" jsonb NOT NULL,
	"sources" jsonb NOT NULL,
	"inputs_hash" text NOT NULL,
	"duration_ms" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "spend_ledger" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"step_id" text NOT NULL,
	"hbar_value" numeric(38, 0) NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"reversed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "steps" (
	"id" text PRIMARY KEY NOT NULL,
	"decision_id" text NOT NULL,
	"owner_id" text NOT NULL,
	"ordinal" integer NOT NULL,
	"kind" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"body_hash" text,
	"body_bytes" text,
	"tx_id" text,
	"valid_until" timestamp with time zone,
	"signing_path" text,
	"state" text NOT NULL,
	"min_out" numeric(38, 0),
	"result" jsonb,
	"fee_charged" numeric(38, 0),
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "steps_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "telegram_links" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"chat_id_enc" text,
	"link_token_hash" text,
	"linked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "token_facts" (
	"token_id" text NOT NULL,
	"network" text NOT NULL,
	"listed" boolean NOT NULL,
	"reviewed" boolean NOT NULL,
	"pool_id" text,
	"reserve_hbar" numeric(38, 0),
	"reserve_token" numeric(38, 0),
	"flags" jsonb NOT NULL,
	"lure_reason" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_finding_id_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."findings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_finding_id_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."findings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_scan_id_scans_id_fk" FOREIGN KEY ("scan_id") REFERENCES "public"."scans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "limits" ADD CONSTRAINT "limits_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spend_ledger" ADD CONSTRAINT "spend_ledger_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spend_ledger" ADD CONSTRAINT "spend_ledger_step_id_steps_id_fk" FOREIGN KEY ("step_id") REFERENCES "public"."steps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steps" ADD CONSTRAINT "steps_decision_id_decisions_id_fk" FOREIGN KEY ("decision_id") REFERENCES "public"."decisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steps" ADD CONSTRAINT "steps_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_links" ADD CONSTRAINT "telegram_links_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "decisions_owner_state" ON "decisions" USING btree ("owner_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "findings_owner_fingerprint" ON "findings" USING btree ("owner_id","fingerprint");--> statement-breakpoint
CREATE INDEX "hcs_records_decision" ON "hcs_records" USING btree ("decision_id");--> statement-breakpoint
CREATE INDEX "health_checks_dependency_at" ON "health_checks" USING btree ("dependency","at");--> statement-breakpoint
CREATE UNIQUE INDEX "steps_one_in_flight_per_owner" ON "steps" USING btree ("owner_id") WHERE "steps"."state" in ('awaiting_signature', 'rechecking', 'submitted', 'unknown');--> statement-breakpoint
CREATE UNIQUE INDEX "token_facts_token_network" ON "token_facts" USING btree ("token_id","network");