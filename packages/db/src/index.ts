import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

export * from "./schema.ts";
export { schema };

export type Database = ReturnType<typeof createDatabase>;

export function createDatabase(url: string): ReturnType<typeof drizzle<typeof schema>> {
  const client = postgres(url, { max: 10, prepare: false });
  return drizzle(client, { schema });
}
