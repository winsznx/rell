import { serve } from "@hono/node-server";
import { AnthropicDecisionModel, type DecisionModel, UnavailableDecisionModel } from "@rell/agents";
import { createDatabase } from "@rell/db";
import { createApp } from "./app.ts";
import { Audit } from "./audit.ts";
import { loadConfig } from "./config.ts";
import { Store } from "./store.ts";
import { startWatcher } from "./watcher.ts";

const config = loadConfig();
const store = new Store(createDatabase(config.databaseUrl));
const audit = await Audit.create(config, store);
const model: DecisionModel = config.modelApiKey ? new AnthropicDecisionModel(config.modelApiKey) : new UnavailableDecisionModel();
const app = createApp({ config, store, audit, model });
if (process.env.WATCHER !== "0") startWatcher({ config, store, audit, model });

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(
    JSON.stringify({ level: "info", message: "rell server listening", port: info.port, network: config.network, topic: config.hcsTopicId, model: config.modelApiKey ? "configured" : "unavailable", killSwitch: config.killSwitch }),
  );
});
