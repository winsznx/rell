import { serve } from "@hono/node-server";
import { createDatabase } from "@rell/db";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { Store } from "./store.ts";

const config = loadConfig();
const store = new Store(createDatabase(config.databaseUrl));
const app = createApp(config, store);

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(JSON.stringify({ level: "info", message: "rell server listening", port: info.port, network: config.network }));
});
