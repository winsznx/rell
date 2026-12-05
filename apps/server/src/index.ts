import { serve } from "@hono/node-server";
import { BudgetedDecisionModel, type DecisionModel, OpenAIDecisionModel, UnavailableDecisionModel } from "@rell/agents";
import { createDatabase } from "@rell/db";
import { createApp } from "./app.ts";
import { Audit } from "./audit.ts";
import { loadConfig } from "./config.ts";
import { Store } from "./store.ts";
import { PgUsageStore, logBudgetEvent } from "./usage.ts";
import { Telegram } from "./telegram.ts";
import { startWatcher } from "./watcher.ts";

const config = loadConfig();
const store = new Store(createDatabase(config.databaseUrl));
const audit = await Audit.create(config, store);
const model: DecisionModel = config.modelApiKey
  ? new BudgetedDecisionModel(new OpenAIDecisionModel(config.modelApiKey), new PgUsageStore(store), { dailyCalls: config.modelDailyCalls, dailyCostUsd: config.modelDailyCostUsd }, logBudgetEvent)
  : new UnavailableDecisionModel();
const telegram = new Telegram(process.env.TELEGRAM_BOT_TOKEN?.trim() || null, store, config.webOrigins[0] ?? "");
const app = createApp({ config, store, audit, model, telegram });
if (process.env.WATCHER !== "0") startWatcher({ config, store, audit, model, telegram });

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(
    JSON.stringify({ level: "info", message: "rell server listening", port: info.port, network: config.network, topic: config.hcsTopicId, model: config.modelApiKey ? "configured" : "unavailable", killSwitch: config.killSwitch }),
  );
});
