import { test as base } from "@playwright/test";
import type { Page } from "@playwright/test";
import { API_URL } from "./capture";
import { signInAsDemoOwner } from "./test-signer";
import type { TestSession } from "./test-signer";

interface OwnerFixtures {
  ownerPage: Page;
}

interface OwnerWorkerFixtures {
  ownerSession: TestSession;
}

/** `ownerPage` is a page whose browser holds only the demo owner's session cookie, signed in from Node. */
export const test = base.extend<OwnerFixtures, OwnerWorkerFixtures>({
  ownerSession: [
    // Playwright requires the destructuring form for fixture arguments.
    async ({}, use) => {
      await use(await signInAsDemoOwner(API_URL));
    },
    { scope: "worker" },
  ],
  ownerPage: async ({ page, context, ownerSession }, use) => {
    await context.addCookies([{ name: "rell_session", value: ownerSession.token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
    await use(page);
  },
});

export { expect } from "@playwright/test";
