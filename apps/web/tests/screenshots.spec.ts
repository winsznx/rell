import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { CheckResult } from "@rell/core";
import { API_URL, capture, SCREENSHOT_DIR } from "./support/capture";

const SAVED_CHECKS_DIR = join(import.meta.dirname, "../src/data/saved-checks");

/** 0.0.2 is Hedera's treasury account and exists on testnet; 0.0.9999999999 returns 404 from the testnet mirror node. */
const EXISTING_TESTNET_ACCOUNT = "0.0.2";
const MISSING_TESTNET_ACCOUNT = "0.0.9999999999";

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

test("landing", async ({ page }, testInfo) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Claim what's worth it. Close what's left open." })).toBeVisible();
  await capture(page, testInfo, "landing");
});

test("landing, invalid ID", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Account ID" }).fill("1234");
  await page.getByRole("button", { name: "Check my account" }).first().click();
  await expect(page.getByText("Use an account ID like 0.0.1234567.")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(SCREENSHOT_DIR, `landing-invalid-${testInfo.project.name}.png`) });
});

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
  const sellable = check.findings.find((finding) => finding.kind === "airdrop" && finding.verdict === "do");
  if (sellable === undefined) continue;
  test(`review, saved check ${check.network} ${check.accountId}`, async ({ page }, testInfo) => {
    await page.route(`${API_URL}/api/check/**`, (route) => route.fulfill({ json: check }));
    const query = check.network === "mainnet" ? "?network=mainnet" : "";
    await page.goto(`/a/${check.accountId}/review/${sellable.id}${query}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Reading your account")).toHaveCount(0);
    await expect(page.getByText("Preview of what you would sign")).toBeVisible();
    await expect(page.getByText("You get at least")).toBeVisible();
    await capture(page, testInfo, `review-${check.network}-${check.accountId}`);
  });
}

test("approve, loading", async ({ page }, testInfo) => {
  await holdApi(page, "/api/**");
  await page.goto("/me/approve/pending");
  await expect(page.getByText("Reading your account")).toBeVisible();
  await capture(page, testInfo, "approve-loading");
});

test("approve, API unreachable", async ({ page }, testInfo) => {
  await blockApi(page, "/api/**");
  await page.goto("/me/approve/pending");
  await expect(page.getByText("Can't reach Hedera's public data. Nothing changed.")).toBeVisible();
  await capture(page, testInfo, "approve-source-down");
});
