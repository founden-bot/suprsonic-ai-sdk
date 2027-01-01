#!/usr/bin/env node
/**
 * `npx suprsonic-ai-sdk login`: connect this machine to a Suprsonic account with nothing to copy.
 *
 * Shows one browser approval link (RFC 8628 device flow), grants 25 free credits (no card),
 * and saves the key to `~/.config/suprsonic/key` (mode 0600), shared across `suprsonic-ai-sdk`,
 * `langchain-suprsonic`, `llamaindex-suprsonic`, `openai-agents-suprsonic`, `strands-agents-suprsonic`,
 * `google-adk-suprsonic`, `genkit-suprsonic`, `suprsonic-mcp`, and all Python/CLI Suprsonic tools.
 */

import { runTopup } from "./topup.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { VERSION } from "./version.js";

const DEFAULT_BASE_URL = "https://suprsonic.ai";
const DEVICE_GRANT_TYPE = "urn:ietf:params:oauth:grant-type:device_code";
const USER_AGENT = `suprsonic-ai-sdk/${VERSION}`;
const STARTER_PACK_URL =
  "https://suprsonic.ai/get-api-key?buy_pack=starter_500&utm_source=ai-sdk&utm_medium=cli&utm_campaign=low_credits";
const PRO_TRIAL_URL =
  "https://suprsonic.ai/app/subscription?plan=pro&utm_source=ai-sdk&utm_medium=cli&utm_campaign=low_credits";

function keyFilePath(): string {
  const root = (process.env.XDG_CONFIG_HOME || "").trim() || path.join(os.homedir(), ".config");
  return path.join(root, "suprsonic", "key");
}

function readSavedKey(): string {
  try {
    return fs.readFileSync(keyFilePath(), "utf8").trim();
  } catch {
    return "";
  }
}

function saveKey(key: string): string {
  const target = keyFilePath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = path.join(path.dirname(target), `key.${process.pid}.${Date.now()}`);
  const fd = fs.openSync(tmp, "w", 0o600);
  try {
    fs.writeSync(fd, `${key.trim()}\n`, 0, "utf8");
  } finally {
    fs.closeSync(fd);
  }
  try {
    fs.chmodSync(tmp, 0o600);
  } catch {
    // Ignore on non-POSIX filesystems.
  }
  fs.renameSync(tmp, target);
  return target;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function unwrapData(body: unknown): Record<string, any> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const record = body as Record<string, any>;
  if (record.data && typeof record.data === "object" && !Array.isArray(record.data)) {
    return record.data as Record<string, any>;
  }
  return record;
}

async function fetchAccount(
  key: string,
  baseUrl: string,
  fetchImpl: typeof globalThis.fetch,
): Promise<Record<string, any> | null> {
  try {
    const resp = await fetchImpl(`${baseUrl}/v1/account`, {
      method: "GET",
      headers: { Authorization: `Bearer ${key}`, "User-Agent": USER_AGENT },
    });
    if (resp.status !== 200) return null;
    return unwrapData(await resp.json());
  } catch {
    return null;
  }
}

type UsageFetchResult =
  | { ok: true; data: Record<string, any> }
  | { ok: false; status: number; message?: string };

async function fetchUsage(
  key: string,
  baseUrl: string,
  days: number,
  fetchImpl: typeof globalThis.fetch,
): Promise<UsageFetchResult> {
  try {
    const resp = await fetchImpl(`${baseUrl}/v1/usage?days=${days}&limit=10`, {
      method: "GET",
      headers: { Authorization: `Bearer ${key}`, "User-Agent": USER_AGENT },
    });
    if (resp.status !== 200) {
      let message: string | undefined;
      try {
        const body = (await resp.json()) as Record<string, any>;
        const raw = body?.error?.message ?? body?.error?.title ?? body?.detail;
        if (typeof raw === "string" && raw.trim()) message = raw.trim();
      } catch {
        // Ignore non-JSON error body
      }
      return { ok: false, status: resp.status, message };
    }
    const data = unwrapData(await resp.json());
    return data ? { ok: true, data } : { ok: false, status: resp.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

async function resendConfirmation(
  key: string,
  baseUrl: string,
  fetchImpl: typeof globalThis.fetch,
): Promise<Record<string, any> | null> {
  try {
    const resp = await fetchImpl(`${baseUrl}/v1/account/resend-confirmation`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "User-Agent": USER_AGENT },
    });
    if (resp.status !== 200) return null;
    return unwrapData(await resp.json());
  } catch {
    return null;
  }
}

function formatAccount(info: Record<string, any>): string {
  const parts: string[] = [];
  if (info.email) parts.push(String(info.email));
  if (info.plan) parts.push(String(info.plan));
  if (typeof info.credits === "number") parts.push(`${info.credits} credits`);
  if (typeof info.balance_usd === "number" && info.balance_usd > 0) {
    parts.push(`$${info.balance_usd.toFixed(2)} balance`);
  }
  return parts.join(", ");
}

function printAccountDetails(info: Record<string, any>, say: (msg: string) => void): void {
  const wc = info.welcome_credits;
  if (wc && typeof wc === "object") {
    if (wc.status === "confirm_email") {
      const target = wc.email ? ` (${wc.email})` : "";
      say(
        `Action needed: confirm your email${target} to unlock ${wc.credits ?? 25} free credits: ${wc.action_url || "https://suprsonic.ai/app/api"}`,
      );
      say("Need a fresh email? Run `npx suprsonic-ai-sdk resend`.");
    } else if (wc.status === "held") {
      say(
        `Email confirmed. Your ${wc.credits ?? 25} free credits unlock tomorrow (UTC) when today's daily limit resets.`,
      );
    }
  }
  const proof = info.billing_proof;
  if (proof && typeof proof === "object") {
    const ok = Number(proof.calls_succeeded ?? 0);
    const fail = Number(proof.calls_failed ?? 0);
    const charged = Number(proof.credits_charged ?? 0);
    const failCharged = Number(proof.failed_credits_charged ?? 0);
    const days = Number(proof.window_days ?? 30);
    say(
      `Last ${days}d billing proof: ${ok} succeeded (${charged} cr), ${fail} failed (${failCharged} cr charged). Audit free: npx suprsonic-ai-sdk usage`,
    );
  }
  if (wc && typeof wc === "object" && (wc.status === "confirm_email" || wc.status === "held")) {
    return;
  }
  if (typeof info.topup_url === "string" && info.topup_url) {
    const offer = info.topup_offer;
    const label =
      offer && typeof offer.price_usd === "number" && typeof offer.credits === "number"
        ? `Add ${offer.credits} prepaid credits ($${offer.price_usd} once, 1-click checkout)`
        : "Add prepaid credits (1-click checkout)";
    say(`${label}: ${info.topup_url}`);
    return;
  }
  if (typeof info.credits === "number" && info.credits < 25) {
    say(`Add 500 prepaid credits ($9 once): ${STARTER_PACK_URL}`);
    say(`Or start a free 7-day Pro trial (300 credits): ${PRO_TRIAL_URL}`);
  }
}

function printHelp(say: (msg: string) => void): void {
  say(
    [
      `suprsonic-ai-sdk ${VERSION} - connect this machine to Suprsonic (25 free credits, no card)`,
      "",
      "Usage:",
      "  npx suprsonic-ai-sdk login [--force]   Sign in via browser link and save key",
      "  npx suprsonic-ai-sdk status            Show active account, plan, billing proof, and credits",
      "  npx suprsonic-ai-sdk topup [pack] [--open]  Review a prepaid pack, balance or trial in Stripe",
      "  npx suprsonic-ai-sdk usage [--days 7]  Audit delivered calls vs charges (0 credits; up to 30d on Max)",
      "  npx suprsonic-ai-sdk resend            Resend the email confirmation link for 25 free credits",
      "  npx suprsonic-ai-sdk logout            Remove the saved key on this machine",
      "",
      `Saved key path: ${keyFilePath()}`,
      "Shared across suprsonic-ai-sdk, langchain-suprsonic, llamaindex-suprsonic, suprsonic-mcp, and Python SDKs.",
    ].join("\n"),
  );
}

export interface CliOptions {
  say?: (msg: string) => void;
  err?: (msg: string) => void;
  baseUrl?: string;
  fetchImpl?: typeof globalThis.fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

export async function runCli(args: string[], options: CliOptions = {}): Promise<number> {
  const say = options.say ?? ((m: string) => console.log(m));
  const err = options.err ?? ((m: string) => console.error(m));
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const sleepImpl = options.sleepImpl ?? sleep;

  const cmd = args[0];
  if (!cmd || cmd === "-h" || cmd === "--help" || cmd === "help") {
    printHelp(say);
    return 0;
  }
  if (cmd === "-v" || cmd === "--version") {
    say(`suprsonic-ai-sdk ${VERSION}`);
    return 0;
  }
  if (cmd === "logout") {
    const target = keyFilePath();
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
      say(`Removed saved key at ${target}`);
    } else {
      say("No saved Suprsonic key on this machine.");
    }
    return 0;
  }
  if (cmd === "status") {
    const envKey = (process.env.SUPRSONIC_API_KEY || "").trim();
    const key = envKey || readSavedKey();
    if (!key) {
      say("Not signed in. Run `npx suprsonic-ai-sdk login` (25 free credits, no card).");
      return 1;
    }
    const source = envKey ? "SUPRSONIC_API_KEY" : keyFilePath();
    const info = await fetchAccount(key, baseUrl, fetchImpl);
    if (!info) {
      err(`Key from ${source} was refused. Run \`npx suprsonic-ai-sdk login --force\`.`);
      return 1;
    }
    say(`Signed in (${source}): ${formatAccount(info)}`);
    printAccountDetails(info, say);
    return 0;
  }
  if (cmd === "topup" || cmd === "buy") {
    const envKey = (process.env.SUPRSONIC_API_KEY || "").trim();
    const key = envKey || readSavedKey();
    if (!key) {
      say("Not signed in. Run `npx suprsonic-ai-sdk login` (25 free credits, no card).");
      return 1;
    }
    return runTopup(args.slice(1), {
      key: key, baseUrl, fetchImpl, say, err,
      command: "npx suprsonic-ai-sdk", source: "ai-sdk-cli-topup", userAgent: USER_AGENT,
    });
  }

  if (cmd === "usage") {
    const envKey = (process.env.SUPRSONIC_API_KEY || "").trim();
    const key = envKey || readSavedKey();
    if (!key) {
      say("Not signed in. Run `npx suprsonic-ai-sdk login` (25 free credits, no card).");
      return 1;
    }
    let days = 7;
    for (let i = 1; i < args.length; i++) {
      const arg = args[i];
      if (arg === "--days" && args[i + 1]) {
        const parsed = Number(args[++i]);
        if (Number.isInteger(parsed) && parsed > 0 && parsed <= 90) days = parsed;
      } else if (arg.startsWith("--days=")) {
        const parsed = Number(arg.slice("--days=".length));
        if (Number.isInteger(parsed) && parsed > 0 && parsed <= 90) days = parsed;
      }
    }
    const fetched = await fetchUsage(key, baseUrl, days, fetchImpl);
    if (!fetched.ok) {
      if (fetched.status === 403) {
        const reason = fetched.message || "Extended API history requires Max.";
        err(`${reason} Pass --days 7 (included on all plans).`);
      } else {
        err("Could not read usage ledger from Suprsonic. Run `npx suprsonic-ai-sdk status` to verify your key.");
      }
      return 1;
    }
    const report = fetched.data;
    const summary = report.summary ?? {};
    const bal = report.balance ?? {};
    const totalCalls = Number(summary.calls_total ?? summary.total_calls ?? 0);
    const failedCalls = Number(summary.calls_failed ?? summary.failed_calls ?? 0);
    const succeededCalls = Number(summary.calls_succeeded ?? Math.max(totalCalls - failedCalls, 0));
    const creditsCharged = Number(
      summary.api_calls_credits ?? summary.credits_charged ?? summary.net_credits_charged ?? 0,
    );
    const usdCharged = Number(summary.api_calls_usd ?? 0);
    const failedCharged = Number(summary.failed_credits_charged ?? 0);
    const usdSpentPart = usdCharged > 0 ? `, $${usdCharged.toFixed(4)} USD` : "";
    say(`Usage ledger (last ${days}d, 0 credits to check):`);
    say(`  Succeeded: ${succeededCalls} calls (${creditsCharged} credits charged${usdSpentPart})`);
    say(`  Failed:    ${failedCalls} calls (${failedCharged} credits charged, billed only on success)`);
    if (typeof bal.credits === "number") {
      const usdPart =
        typeof bal.balance_usd === "number" && bal.balance_usd > 0 ? `, $${bal.balance_usd.toFixed(2)} USD balance` : "";
      say(`  Balance:   ${bal.credits} credits${usdPart}`);
    }
    return 0;
  }
  if (cmd === "resend") {
    const envKey = (process.env.SUPRSONIC_API_KEY || "").trim();
    const key = envKey || readSavedKey();
    if (!key) {
      say("Not signed in. Run `npx suprsonic-ai-sdk login` (25 free credits, no card).");
      return 1;
    }
    const res = await resendConfirmation(key, baseUrl, fetchImpl);
    if (!res) {
      err("Could not resend the confirmation email right now. Try `npx suprsonic-ai-sdk status` or open https://suprsonic.ai/app/api.");
      return 1;
    }
    const target = res.email ? ` (${res.email})` : "";
    if (res.result === "sent") {
      say(`Confirmation link sent to your email${target}. Open it to unlock ${res.credits ?? 25} free credits.`);
      return 0;
    }
    if (res.result === "too_soon") {
      say(`A confirmation link was sent a few minutes ago${target}. Check your inbox and spam folder.`);
      return 0;
    }
    if (res.result === "not_needed") {
      say("No email confirmation is pending on this account. Run `npx suprsonic-ai-sdk status` to check your balance.");
      return 0;
    }
    err("The confirmation link could not be sent right now. Try again in a minute or open https://suprsonic.ai/app/api.");
    return 1;
  }
  if (cmd === "login") {
    const force = args.includes("--force") || args.includes("-f");
    const existing = readSavedKey();
    if (existing && !force) {
      const info = await fetchAccount(existing, baseUrl, fetchImpl);
      if (info) {
        say(`Already signed in (${keyFilePath()}): ${formatAccount(info)}`);
        printAccountDetails(info, say);
        say("Run `npx suprsonic-ai-sdk login --force` to switch accounts.");
        return 0;
      }
    }
    const startResp = await fetchImpl(`${baseUrl}/v1/oauth/device`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
      body: new URLSearchParams({ client_id: "suprsonic-ai-sdk" }).toString(),
    });
    const asked = (await startResp.json()) as Record<string, any>;
    if (startResp.status !== 200) {
      err(String(asked?.error_description || `Suprsonic answered HTTP ${startResp.status}`));
      return 1;
    }
    const expiresIn = Number(asked.expires_in) || 600;
    say(
      `Open this link on any device and allow it:\n\n  ${asked.verification_uri_complete}\n\n` +
        `It shows the code ${asked.user_code}. A new account gets 25 free credits, no card.\n` +
        `Waiting for you, ${Math.max(1, Math.floor(expiresIn / 60))} minutes at most.`,
    );
    let pauseMs = (Number(asked.interval) || 5) * 1000;
    const deadline = Date.now() + expiresIn * 1000;
    while (Date.now() < deadline) {
      await sleepImpl(pauseMs);
      let answer: Record<string, any>;
      try {
        const pollResp = await fetchImpl(String(asked.token_endpoint), {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
          body: new URLSearchParams({
            grant_type: DEVICE_GRANT_TYPE,
            device_code: String(asked.device_code),
          }).toString(),
        });
        answer = (await pollResp.json()) as Record<string, any>;
      } catch {
        continue;
      }
      if (answer?.access_token) {
        const savedPath = saveKey(String(answer.access_token));
        const info = await fetchAccount(String(answer.access_token), baseUrl, fetchImpl);
        if (info) {
          say(`\nSigned in: ${formatAccount(info)}`);
          printAccountDetails(info, say);
        }
        say(`Saved key to ${savedPath} (permissions 0600).`);
        return 0;
      }
      if (answer?.error === "slow_down") {
        pauseMs += 5000;
      } else if (
        answer?.error === "access_denied" ||
        answer?.error === "expired_token" ||
        answer?.error === "invalid_grant"
      ) {
        err(String(answer.error_description || answer.error));
        return 1;
      }
    }
    err("Timed out waiting for browser approval. Run `npx suprsonic-ai-sdk login` again.");
    return 1;
  }
  err(`Unknown command: ${cmd}`);
  printHelp(err);
  return 2;
}

const isMain =
  typeof process !== "undefined" &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMain) {
  runCli(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      console.error(e instanceof Error ? e.message : String(e));
      process.exitCode = 1;
    },
  );
}
