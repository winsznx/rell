import { connection } from "next/server";
import { API_BASE_URL } from "./api";

/** Server-side read of a public Rell route. Null means the API could not answer. */
export async function fetchPublic<T>(path: string): Promise<T | null> {
  await connection();
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!response.ok) {
      console.warn(`Public route ${path} answered ${response.status}`);
      return null;
    }
    return (await response.json()) as T;
  } catch (cause) {
    console.warn(`Public route ${path} unreachable`, cause instanceof Error ? cause.message : cause);
    return null;
  }
}
