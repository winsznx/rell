import { BudgetedDecisionModel, type DecisionModel, OpenAIDecisionModel, UnavailableDecisionModel } from "@rell/agents";
import { createDatabase } from "@rell/db";
import { Audit } from "./audit.ts";
import { loadConfig } from "./config.ts";
import { Store } from "./store.ts";
import { Telegram } from "./telegram.ts";
import { PgUsageStore, logBudgetEvent } from "./usage.ts";
import { startWatcher, watchOnce } from "./watcher.ts";

/** Runs only the five-minute watcher, in its own process, next to the API (PRD 22). */
const config = loadConfig();
const store = new Store(createDatabase(config.databaseUrl));
const audit = await Audit.create(config, store);
const model: DecisionModel = config.modelApiKey
  ? new BudgetedDecisionModel(new OpenAIDecisionModel(config.modelApiKey), new PgUsageStore(store), { dailyCalls: config.modelDailyCalls, dailyCostUsd: config.modelDailyCostUsd }, logBudgetEvent)
  : new UnavailableDecisionModel();
const telegram = new Telegram(process.env.TELEGRAM_BOT_TOKEN?.trim() || null, store, config.webOrigins[0] ?? "");
const deps = { config, store, audit, model, telegram };

console.log(JSON.stringify({ level: "info", component: "watcher", message: "worker started", network: config.network, model: config.modelApiKey ? config.scoutModel : "unavailable" }));
await watchOnce(deps);
startWatcher(deps);
