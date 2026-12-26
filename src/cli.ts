#!/usr/bin/env node
/**
 * `npx suprsonic-ai-sdk login`: connect this machine to a Suprsonic account with nothing to copy.
 *
 * Shows one browser approval link (RFC 8628 device flow), grants 25 free credits (no card),
 * and saves the key to `~/.config/suprsonic/key` (mode 0600), shared across `suprsonic-ai-sdk`,
 * `langchain-suprsonic`, `llamaindex-suprsonic`, `openai-agents-suprsonic`, `strands-agents-suprsonic`,
 * `google-adk-suprsonic`, `genkit-suprsonic`, `suprsonic-mcp`, and all Python/CLI Suprsonic tools.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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

async function fetchAccount(key: string): Promise<Record<string, any> | null> {
  try {
    const resp = await fetch(`${DEFAULT_BASE_URL}/v1/account`, {
      method: "GET",
      headers: { Authorization: `Bearer ${key}`, "User-Agent": USER_AGENT },
    });
    if (resp.status !== 200) return null;
    return (await resp.json()) as Record<string, any>;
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

function printHelp(): void {
  console.log(
    [
      `suprsonic-ai-sdk ${VERSION} - connect this machine to Suprsonic (25 free credits, no card)`,
      "",
      "Usage:",
      "  npx suprsonic-ai-sdk login [--force]   Sign in via browser link and save key",
      "  npx suprsonic-ai-sdk status            Show active account, plan, and credits",
      "  npx suprsonic-ai-sdk logout            Remove the saved key on this machine",
      "",
      `Saved key path: ${keyFilePath()}`,
      "Shared across suprsonic-ai-sdk, langchain-suprsonic, llamaindex-suprsonic, suprsonic-mcp, and Python SDKs.",
    ].join("\n"),
  );
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const cmd = args[0];
  if (!cmd || cmd === "-h" || cmd === "--help" || cmd === "help") {
    printHelp();
    return 0;
  }
  if (cmd === "-v" || cmd === "--version") {
    console.log(`suprsonic-ai-sdk ${VERSION}`);
    return 0;
  }
  if (cmd === "logout") {
    const target = keyFilePath();
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
      console.log(`Removed saved key at ${target}`);
    } else {
      console.log("No saved Suprsonic key on this machine.");
    }
    return 0;
  }
  if (cmd === "status") {
    const envKey = (process.env.SUPRSONIC_API_KEY || "").trim();
    const key = envKey || readSavedKey();
    if (!key) {
      console.log("Not signed in. Run `npx suprsonic-ai-sdk login` (25 free credits, no card).");
      return 1;
    }
    const source = envKey ? "SUPRSONIC_API_KEY" : keyFilePath();
    const info = await fetchAccount(key);
    if (!info) {
      console.error(`Key from ${source} was refused. Run \`npx suprsonic-ai-sdk login --force\`.`);
      return 1;
    }
    console.log(`Signed in (${source}): ${formatAccount(info)}`);
    if (typeof info.credits === "number" && info.credits < 25) {
      console.log(`Add 500 non-expiring credits ($9 once): ${STARTER_PACK_URL}`);
      console.log(`Or start a free 7-day Pro trial (300 credits): ${PRO_TRIAL_URL}`);
    }
    return 0;
  }
  if (cmd === "login") {
    const force = args.includes("--force") || args.includes("-f");
    const existing = readSavedKey();
    if (existing && !force) {
      const info = await fetchAccount(existing);
      if (info) {
        console.log(`Already signed in (${keyFilePath()}): ${formatAccount(info)}`);
        console.log("Run `npx suprsonic-ai-sdk login --force` to switch accounts.");
        return 0;
      }
    }
    const startResp = await fetch(`${DEFAULT_BASE_URL}/v1/oauth/device`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
      body: new URLSearchParams({ client_id: "suprsonic-ai-sdk" }).toString(),
    });
    const asked = (await startResp.json()) as Record<string, any>;
    if (startResp.status !== 200) {
      console.error(String(asked?.error_description || `Suprsonic answered HTTP ${startResp.status}`));
      return 1;
    }
    const expiresIn = Number(asked.expires_in) || 600;
    console.log(
      `Open this link on any device and allow it:\n\n  ${asked.verification_uri_complete}\n\n` +
        `It shows the code ${asked.user_code}. A new account gets 25 free credits, no card.\n` +
        `Waiting for you, ${Math.max(1, Math.floor(expiresIn / 60))} minutes at most.`,
    );
    let pauseMs = (Number(asked.interval) || 5) * 1000;
    const deadline = Date.now() + expiresIn * 1000;
    while (Date.now() < deadline) {
      await sleep(pauseMs);
      let answer: Record<string, any>;
      try {
        const pollResp = await fetch(String(asked.token_endpoint), {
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
        const info = await fetchAccount(String(answer.access_token));
        if (info) console.log(`\nSigned in: ${formatAccount(info)}`);
        console.log(`Saved key to ${savedPath} (permissions 0600).`);
        return 0;
      }
      if (answer?.error === "slow_down") {
        pauseMs += 5000;
      } else if (
        answer?.error === "access_denied" ||
        answer?.error === "expired_token" ||
        answer?.error === "invalid_grant"
      ) {
        console.error(String(answer.error_description || answer.error));
        return 1;
      }
    }
    console.error("Timed out waiting for browser approval. Run `npx suprsonic-ai-sdk login` again.");
    return 1;
  }
  console.error(`Unknown command: ${cmd}`);
  printHelp();
  return 2;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  },
);
