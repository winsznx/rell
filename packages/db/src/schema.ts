import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const money = (name: string) => numeric(name, { precision: 38, scale: 0 });
const at = (name: string) => timestamp(name, { withTimezone: true });

export const owners = pgTable("owners", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull().unique(),
  network: text("network").notNull(),
  evmAddress: text("evm_address"),
  keyType: text("key_type").notNull(),
  verifiedAt: at("verified_at"),
  acctSalt: text("acct_salt").notNull(),
  acceptedPublicTrailAt: at("accepted_public_trail_at"),
});

export const authChallenges = pgTable("auth_challenges", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  network: text("network").notNull(),
  nonce: text("nonce").notNull(),
  message: text("message").notNull(),
  expiresAt: at("expires_at").notNull(),
  usedAt: at("used_at"),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => owners.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: at("expires_at").notNull(),
});

export const limits = pgTable("limits", {
  ownerId: text("owner_id").primaryKey().references(() => owners.id, { onDelete: "cascade" }),
  perActionHbar: money("per_action_hbar").notNull(),
  perDayHbar: money("per_day_hbar").notNull(),
  reserveFloor: money("reserve_floor").notNull(),
  maxImpactBps: integer("max_impact_bps").notNull(),
  slippageBps: integer("slippage_bps").notNull(),
  signedMessage: text("signed_message").notNull(),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

export const scans = pgTable("scans", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  network: text("network").notNull(),
  at: at("at").notNull().defaultNow(),
  facts: jsonb("facts").notNull(),
  sources: jsonb("sources").notNull(),
  inputsHash: text("inputs_hash").notNull(),
  durationMs: integer("duration_ms").notNull(),
});

export const tokenFacts = pgTable("token_facts", {
  tokenId: text("token_id").notNull(),
  network: text("network").notNull(),
  listed: boolean("listed").notNull(),
  reviewed: boolean("reviewed").notNull(),
  poolId: text("pool_id"),
  reserveHbar: money("reserve_hbar"),
  reserveToken: money("reserve_token"),
  flags: jsonb("flags").notNull(),
  lureReason: text("lure_reason"),
  at: at("at").notNull().defaultNow(),
}, (t) => [uniqueIndex("token_facts_token_network").on(t.tokenId, t.network)]);

export const findings = pgTable("findings", {
  id: text("id").primaryKey(),
  scanId: text("scan_id").notNull().references(() => scans.id),
  ownerId: text("owner_id").notNull().references(() => owners.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  ref: jsonb("ref").notNull(),
  fingerprint: text("fingerprint").notNull(),
  state: text("state").notNull(),
}, (t) => [uniqueIndex("findings_owner_fingerprint").on(t.ownerId, t.fingerprint)]);

export const candidates = pgTable("candidates", {
  id: text("id").primaryKey(),
  findingId: text("finding_id").notNull().references(() => findings.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  params: jsonb("params").notNull(),
  numbers: jsonb("numbers").notNull(),
  allowed: boolean("allowed").notNull(),
  refusalCode: text("refusal_code"),
});

export const decisions = pgTable("decisions", {
  id: text("id").primaryKey(),
  findingId: text("finding_id").notNull().references(() => findings.id, { onDelete: "cascade" }),
  ownerId: text("owner_id").notNull().references(() => owners.id, { onDelete: "cascade" }),
  candidateId: text("candidate_id"),
  ownerChoice: boolean("owner_choice").notNull().default(false),
  scout: jsonb("scout"),
  checker: jsonb("checker"),
  final: text("final"),
  reason: text("reason").notNull(),
  refusal: jsonb("refusal"),
  finding: jsonb("finding").notNull(),
  state: text("state").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
  expiresAt: at("expires_at").notNull(),
}, (t) => [index("decisions_owner_state").on(t.ownerId, t.state)]);

export const steps = pgTable("steps", {
  id: text("id").primaryKey(),
  decisionId: text("decision_id").notNull().references(() => decisions.id, { onDelete: "cascade" }),
  ownerId: text("owner_id").notNull().references(() => owners.id, { onDelete: "cascade" }),
  ordinal: integer("ordinal").notNull(),
  kind: text("kind").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  bodyHash: text("body_hash"),
  bodyBytes: text("body_bytes"),
  txId: text("tx_id"),
  validUntil: at("valid_until"),
  signingPath: text("signing_path"),
  state: text("state").notNull(),
  minOut: money("min_out"),
  result: jsonb("result"),
  feeCharged: money("fee_charged"),
  errorCode: text("error_code"),
  createdAt: at("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("steps_one_in_flight_per_owner")
    .on(t.ownerId)
    .where(sql`${t.state} in ('awaiting_signature', 'rechecking', 'submitted', 'unknown')`),
]);

export const spendLedger = pgTable("spend_ledger", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => owners.id, { onDelete: "cascade" }),
  stepId: text("step_id").notNull().references(() => steps.id, { onDelete: "cascade" }),
  hbarValue: money("hbar_value").notNull(),
  at: at("at").notNull().defaultNow(),
  reversedAt: at("reversed_at"),
});

export const hcsRecords = pgTable("hcs_records", {
  id: text("id").primaryKey(),
  topicId: text("topic_id").notNull(),
  sequence: integer("sequence"),
  type: text("type").notNull(),
  decisionId: text("decision_id"),
  agent: text("agent").notNull(),
  payload: jsonb("payload").notNull(),
  submittedAt: at("submitted_at"),
  confirmedAt: at("confirmed_at"),
  txId: text("tx_id"),
}, (t) => [index("hcs_records_decision").on(t.decisionId)]);

export const paidCalls = pgTable("paid_calls", {
  id: text("id").primaryKey(),
  url: text("url").notNull(),
  network: text("network").notNull(),
  amount: money("amount").notNull(),
  settlementTx: text("settlement_tx"),
  responseHash: text("response_hash").notNull(),
  price: text("price").notNull(),
  at: at("at").notNull().defaultNow(),
});

export const agents = pgTable("agents", {
  name: text("name").primaryKey(),
  accountId: text("account_id").notNull(),
  uaid: text("uaid").notNull(),
  identityInput: jsonb("identity_input").notNull(),
  identitySequence: integer("identity_sequence"),
});

export const telegramLinks = pgTable("telegram_links", {
  ownerId: text("owner_id").primaryKey().references(() => owners.id, { onDelete: "cascade" }),
  chatIdEnc: text("chat_id_enc"),
  linkTokenHash: text("link_token_hash"),
  linkedAt: at("linked_at"),
});

export const healthChecks = pgTable("health_checks", {
  id: text("id").primaryKey(),
  dependency: text("dependency").notNull(),
  status: text("status").notNull(),
  latencyMs: integer("latency_ms"),
  detail: text("detail"),
  at: at("at").notNull().defaultNow(),
}, (t) => [index("health_checks_dependency_at").on(t.dependency, t.at)]);

/** Every model call with its usage and cost; also the cache for identical inputs. */
export const modelCalls = pgTable("model_calls", {
  id: text("id").primaryKey(),
  role: text("role").notNull(),
  model: text("model").notNull(),
  inputHash: text("input_hash").notNull(),
  output: jsonb("output").notNull(),
  inputTokens: integer("input_tokens").notNull(),
  cachedInputTokens: integer("cached_input_tokens").notNull(),
  outputTokens: integer("output_tokens").notNull(),
  costUsd: numeric("cost_usd", { precision: 14, scale: 8 }).notNull(),
  at: at("at").notNull().defaultNow(),
}, (t) => [index("model_calls_lookup").on(t.role, t.model, t.inputHash), index("model_calls_at").on(t.at)]);
