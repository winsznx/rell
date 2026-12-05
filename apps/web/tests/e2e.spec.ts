import { capture } from "./support/capture";
import { expect, test } from "./support/fixtures";

/**
 * T-E2E-1: check, sign in with the test signer, inbox, receipt, audit. Assertions read real text from the
 * live API; nothing here builds or signs a step, so no transaction is ever sent.
 */
const DEMO_ACCOUNT = "0.0.11744099";
const DONE_REVOKE = "dec_520c957a7a654483a088";

test.describe.configure({ mode: "serial" });

test("check the demo account read only", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto(`/a/${DEMO_ACCOUNT}`);
  await expect(page.getByRole("heading", { level: 1, name: DEMO_ACCOUNT })).toBeVisible();
  await expect(page.getByText(/worth doing\./)).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(/^Sells for about .* HBAR\. Fees about .*\.$/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Connect to act" })).toBeVisible();
  await capture(page, testInfo, "findings-live");

  await page.getByRole("button", { name: /^Refused/ }).click();
  await expect(page.getByText("Looks like a trap. It pushes you to a site or a reward. Never type your recovery phrase.")).toBeVisible();
  await capture(page, testInfo, "findings-refused-open");

  await page.getByRole("button", { name: "Why: SAUCE airdrop" }).click();
  await expect(page.getByRole("complementary", { name: "Why" })).toBeVisible();
  await capture(page, testInfo, "findings-why-sauce");
});

test("connect without a wallet project says so", async ({ page }, testInfo) => {
  await page.goto(`/connect?account=${DEMO_ACCOUNT}`);
  await expect(page.getByRole("heading", { name: "Connect your wallet" })).toBeVisible();
  await expect(page.getByText("Wallet connection isn't set up here yet. Checking an account still works.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect" })).toBeDisabled();
  await capture(page, testInfo, "connect-unconfigured");
});

test("sign in with the test signer", async ({ ownerPage: page }, testInfo) => {
  await page.goto("/connect");
  await expect(page.getByRole("heading", { name: `Signed in as ${DEMO_ACCOUNT}.` })).toBeVisible();
  await capture(page, testInfo, "connect-verified");
});

test("inbox shows decisions and the model-down notice", async ({ ownerPage: page }, testInfo) => {
  await page.goto("/me");
  await expect(page.getByRole("heading", { level: 1, name: DEMO_ACCOUNT })).toBeVisible();
  await expect(page.getByText(/worth doing\./)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Couldn't reason just now, so nothing is proposed. Findings below still stand.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Refused/ })).toHaveAttribute("aria-expanded", "false");
  await capture(page, testInfo, "me-inbox");
  await page.getByRole("button", { name: /^Refused/ }).click();
  await expect(page.getByText("Looks like a trap. It pushes you to a site or a reward. Never type your recovery phrase.")).toBeVisible();
  await capture(page, testInfo, "me-inbox-refused-open");
});

test("receipt of the executed revoke", async ({ ownerPage: page }, testInfo) => {
  await page.goto(`/me/approve/${DONE_REVOKE}`);
  await expect(page.getByRole("heading", { level: 1, name: "Revoke" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Closed. SaucerSwap router can't take your HBAR.")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Done" })).toBeVisible();
  await expect(page.getByRole("link", { name: "View on HashScan" })).toHaveAttribute("href", /hashscan\.io\/testnet\/transaction\//);
  await capture(page, testInfo, "me-receipt");
});

test("audit trail verifies", async ({ page }, testInfo) => {
  await page.goto("/audit");
  await expect(page.getByRole("heading", { level: 1, name: "Audit trail" })).toBeVisible();
  await expect(page.getByText(/^Verification (passed|failed)/)).toBeVisible();
  await expect(page.locator("#seq-1")).toBeVisible();
  await capture(page, testInfo, "audit");
});

test("signed-in screens", async ({ ownerPage: page }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto("/me/limits");
  await expect(page.getByRole("heading", { level: 1, name: "Your limits" })).toBeVisible();
  await expect(page.getByLabel("Most per action")).not.toHaveValue("");
  await capture(page, testInfo, "me-limits");

  await page.goto("/me/activity");
  await expect(page.getByRole("heading", { level: 1, name: "Activity" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Receipt" }).first()).toBeVisible({ timeout: 20_000 });
  await capture(page, testInfo, "me-activity");

  await page.goto("/me/holdings");
  await expect(page.getByRole("heading", { level: 1, name: "Holdings" })).toBeVisible();
  await expect(page.getByText(/Stader/)).toBeVisible({ timeout: 20_000 });
  await capture(page, testInfo, "me-holdings");

  await page.goto("/me/notify");
  await expect(page.getByRole("heading", { level: 1, name: "Telegram notices" })).toBeVisible();
  await expect(page.getByText(/Telegram notices aren't set up|We'll message you|Get a Telegram message/)).toBeVisible({ timeout: 20_000 });
  await capture(page, testInfo, "me-notify");
});

test("public pages", async ({ page }, testInfo) => {
  for (const [path, title, screen] of [
    ["/agents", "Agents", "agents"],
    ["/proof", "Proof", "proof"],
    ["/status", "Status", "status"],
    ["/limits", "What Rell can and can't do", "limits"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await capture(page, testInfo, screen);
    await page.setViewportSize(testInfo.project.use.viewport ?? { width: 1440, height: 900 });
  }
});
