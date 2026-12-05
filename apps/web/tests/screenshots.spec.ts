import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import type { CheckResult } from "@rell/core";

const SCREENSHOT_DIR = join(import.meta.dirname, "../../../screenshots");
const SAVED_CHECKS_DIR = join(import.meta.dirname, "../src/data/saved-checks");
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

/** 0.0.2 is Hedera's treasury account and exists on testnet; 0.0.9999999999 returns 404 from the testnet mirror node. */
const EXISTING_TESTNET_ACCOUNT = "0.0.2";
const MISSING_TESTNET_ACCOUNT = "0.0.9999999999";

async function capture(page: Page, testInfo: TestInfo, screen: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  const viewport = page.viewportSize();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (viewport !== null && height > viewport.height) await page.setViewportSize({ width: viewport.width, height });
  await page.screenshot({ path: join(SCREENSHOT_DIR, `${screen}-${testInfo.project.name}.png`), fullPage: true });
}

async function holdApi(page: Page, pattern: string): Promise<void> {
  await page.route(`${API_URL}${pattern}`, () => undefined);
}

async function blockApi(page: Page, pattern: string): Promise<void> {
  await page.route(`${API_URL}${pattern}`, (route) => route.abort("connectionrefused"));
}

function savedChecks(): CheckResult[] {
  let files: string[];
  try {
    files = readdirSync(SAVED_CHECKS_DIR).filter((file) => file.endsWith(".json"));
  } catch {
    return [];
  }
  return files.map((file) => JSON.parse(readFileSync(join(SAVED_CHECKS_DIR, file), "utf8")) as CheckResult);
}

test("findings, loading", async ({ page }, testInfo) => {
  await holdApi(page, "/api/check/**");
  await page.goto(`/a/${EXISTING_TESTNET_ACCOUNT}`);
  await expect(page.getByText("Reading your account")).toBeVisible();
  await capture(page, testInfo, "findings-loading");
});

test("findings, invalid ID", async ({ page }, testInfo) => {
  await page.goto("/a/not-an-account");
  await expect(page.getByText("Use an account ID like 0.0.1234567.").first()).toBeVisible();
  await capture(page, testInfo, "findings-invalid");
});

test("findings, data source down", async ({ page }, testInfo) => {
  await blockApi(page, "/api/check/**");
  await page.goto(`/a/${EXISTING_TESTNET_ACCOUNT}`);
  await expect(page.getByText("Can't reach Hedera's public data. Nothing changed.")).toBeVisible({ timeout: 15_000 });
  await capture(page, testInfo, "findings-source-down");
});

test("findings, account not found", async ({ page }, testInfo) => {
  await blockApi(page, "/api/check/**");
  await page.goto(`/a/${MISSING_TESTNET_ACCOUNT}`);
  await expect(page.getByText(`No account ${MISSING_TESTNET_ACCOUNT} on testnet.`)).toBeVisible({ timeout: 15_000 });
  await capture(page, testInfo, "findings-not-found");
});

for (const check of savedChecks()) {
  test(`findings, saved check ${check.accountId}`, async ({ page }, testInfo) => {
    await page.route(`${API_URL}/api/check/**`, (route) => route.fulfill({ json: check }));
    const query = check.network === "mainnet" ? "?network=mainnet" : "";
    await page.goto(`/a/${check.accountId}${query}`);
    await expect(page.getByRole("heading", { level: 1, name: check.accountId })).toBeVisible();
    await capture(page, testInfo, `findings-${check.network}-${check.accountId}`);

    const why = page.getByRole("button", { name: /^Why:/ }).first();
    if ((await why.count()) > 0) {
      await why.click();
      await expect(page.getByRole("complementary", { name: "Why" })).toBeVisible();
      await capture(page, testInfo, `findings-why-${check.network}-${check.accountId}`);
    }
  });
}

test("approve, loading", async ({ page }, testInfo) => {
  await holdApi(page, "/api/decisions");
  await page.goto("/me/approve/pending");
  await expect(page.getByText("Reading your account")).toBeVisible();
  await capture(page, testInfo, "approve-loading");
});

test("approve, API unreachable", async ({ page }, testInfo) => {
  await blockApi(page, "/api/decisions");
  await page.goto("/me/approve/pending");
  await expect(page.getByText("Can't reach Hedera's public data. Nothing changed.")).toBeVisible();
  await capture(page, testInfo, "approve-source-down");
});
