import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { TelegramLink } from "@rell/core";
import { telegramLinks } from "@rell/db";
import { eq } from "drizzle-orm";
import type { Hono } from "hono";
import type { AppEnv } from "./app.ts";
import { requireOwner } from "./auth.ts";
import { apiError } from "./http.ts";
import type { Store } from "./store.ts";

/** Chat IDs are stored encrypted with DATA_KEY (PRD 16, 19). */
function cipherKey(): Buffer | null {
  const raw = process.env.DATA_KEY;
  return raw ? createHash("sha256").update(raw).digest() : null;
}

export function encrypt(plain: string): string {
  const key = cipherKey();
  if (!key) throw new Error("DATA_KEY is required to store Telegram chats");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decrypt(packed: string): string {
  const key = cipherKey();
  if (!key) throw new Error("DATA_KEY is required to read Telegram chats");
  const raw = Buffer.from(packed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

export class Telegram {
  private username: string | null = null;

  constructor(
    private readonly token: string | null,
    private readonly store: Store,
    private readonly appUrl: string,
  ) {}

  get enabled(): boolean {
    return this.token !== null && cipherKey() !== null;
  }

  private async api<T>(method: string, body: unknown): Promise<T> {
    const res = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = (await res.json()) as { ok: boolean; result: T; description?: string };
    if (!json.ok) throw new Error(`Telegram ${method} failed: ${json.description ?? res.status}`);
    return json.result;
  }

  async botUsername(): Promise<string> {
    if (!this.username) this.username = (await this.api<{ username: string }>("getMe", {})).username;
    return this.username;
  }

  /** Notices only. Telegram cannot approve anything (AC13.2). */
  async notifyOwner(ownerId: string, text: string): Promise<void> {
    if (!this.enabled) return;
    const [link] = await this.store.db.select().from(telegramLinks).where(eq(telegramLinks.ownerId, ownerId)).limit(1);
    if (!link?.chatIdEnc) return;
    await this.api("sendMessage", { chat_id: decrypt(link.chatIdEnc), text, disable_web_page_preview: true });
  }

  register(app: Hono<AppEnv>): void {
    const auth = requireOwner(this.store);
    app.post("/api/telegram/link", auth, async (c) => {
      if (!this.enabled) return apiError(c, 503, "source_unavailable", "Telegram notices aren't set up on this server. Browser notices only.");
      const token = randomBytes(18).toString("base64url");
      const owner = c.get("owner");
      const values = { linkTokenHash: sha256(token), chatIdEnc: null, linkedAt: null };
      await this.store.db.insert(telegramLinks).values({ ownerId: owner.ownerId, ...values }).onConflictDoUpdate({ target: telegramLinks.ownerId, set: values });
      return c.json({ url: `https://t.me/${await this.botUsername()}?start=${token}`, expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() } satisfies TelegramLink);
    });

    app.delete("/api/telegram/link", auth, async (c) => {
      await this.store.db.delete(telegramLinks).where(eq(telegramLinks.ownerId, c.get("owner").ownerId));
      return c.json({ ok: true });
    });

    app.get("/api/telegram/link", auth, async (c) => {
      const [link] = await this.store.db.select().from(telegramLinks).where(eq(telegramLinks.ownerId, c.get("owner").ownerId)).limit(1);
      return c.json({ enabled: this.enabled, linked: Boolean(link?.chatIdEnc), linkedAt: link?.linkedAt?.toISOString() ?? null });
    });

    app.post("/webhooks/telegram", async (c) => {
      if (!this.enabled || c.req.header("x-telegram-bot-api-secret-token") !== process.env.TELEGRAM_WEBHOOK_SECRET) return c.body(null, 401);
      const update = (await c.req.json().catch(() => null)) as { message?: { chat?: { id?: number }; text?: string } } | null;
      const text = update?.message?.text ?? "";
      const chatId = update?.message?.chat?.id;
      const match = text.match(/^\/start\s+([A-Za-z0-9_-]+)$/);
      if (match?.[1] && chatId !== undefined) {
        const [link] = await this.store.db.select().from(telegramLinks).where(eq(telegramLinks.linkTokenHash, sha256(match[1]))).limit(1);
        if (link) {
          await this.store.db.update(telegramLinks).set({ chatIdEnc: encrypt(String(chatId)), linkTokenHash: null, linkedAt: new Date() }).where(eq(telegramLinks.ownerId, link.ownerId));
          await this.api("sendMessage", { chat_id: chatId, text: "We'll message you when something needs a signature." });
        }
      }
      return c.json({ ok: true });
    });
  }

  proposalNotice(count: number): string {
    return `Rell has ${count} proposal${count === 1 ? "" : "s"} waiting for your signature. Open ${this.appUrl}/me to review. Rell never asks for your recovery phrase.`;
  }
}
