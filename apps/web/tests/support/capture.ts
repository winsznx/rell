import { join } from "node:path";
import type { Page, TestInfo } from "@playwright/test";

export const SCREENSHOT_DIR = join(import.meta.dirname, "../../../../screenshots");
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

/** Full-page capture with the viewport grown to the document, so sticky bars sit where they would at rest. */
export async function capture(page: Page, testInfo: TestInfo, screen: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  const viewport = page.viewportSize();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (viewport !== null && height > viewport.height) await page.setViewportSize({ width: viewport.width, height });
  await page.screenshot({ path: join(SCREENSHOT_DIR, `${screen}-${testInfo.project.name}.png`), fullPage: true });
}
