/**
 * The part of Suprsonic's tools that no framework owns: the definitions, the key, and one call to the Agent API
 * answered in the shape a model reads. The AI SDK tools here and the LangChain.js tools (langchain-suprsonic) are built
 * on it, so every framework package calls Suprsonic the same way. It imports no framework.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SUPRSONIC_TOOL_DEFINITIONS, type SuprsonicToolId } from "./ai-tools.generated.js";

export { SUPRSONIC_TOOL_DEFINITIONS, type SuprsonicToolId };

export interface SuprsonicToolOptions {
  /** A Suprsonic API key (omk_...). Defaults to process.env.SUPRSONIC_API_KEY. */
  apiKey?: string;
  /** The API's address. Defaults to https://suprsonic.ai. */
  baseUrl?: string;
}

/** How a framework package names itself: its User-Agent product token, and the utm source its links carry. */
export interface SuprsonicCaller {
  /** The User-Agent of its calls, such as `suprsonic-ai-sdk/0.1.3`, so calls are counted for its framework. */
  userAgent: string;
  /** Its utm_source, such as `ai-sdk`. */
  source: string;
}

interface SuprsonicError {
  title?: string;
  status?: number;
  detail?: string;
  error_category?: string;
  /** The next step in words: for a key out of credits, what it can buy to keep going and its price. */
  alternative_action?: string | null;
  /** That step's own checkout link. */
  payment_url?: string | null;
  /** Every way to pay, each with its price and whether it recurs. */
  offers?: unknown[] | null;
  /** When the account has free welcome credits waiting on email confirmation (status: confirm_email | held). */
  welcome_credits?: Record<string, unknown> | null;
}

interface SuprsonicEnvelope {
  success?: boolean;
  data?: Record<string, unknown> | null;
  error?: SuprsonicError | null;
  detail?: unknown;
}

// Base64 media a capability answers with: kept out of what the model reads, which gets the hosted URL where there is one.
const MEDIA_FIELDS = ["b64_json", "image_base64", "audio_base64"] as const;

/** Where a key out of credits is topped up: the key page opens Stripe Checkout for the pack after sign-in. */
export function topUpUrl(source: string): string {
  return `https://suprsonic.ai/get-api-key?buy_pack=starter_500&utm_source=${source}&utm_medium=npm&utm_campaign=out_of_credits`;
}

/** Where a key is created. */
export function keyUrl(source: string): string {
  return `https://suprsonic.ai/get-api-key?utm_source=${source}&utm_medium=npm&utm_campaign=api_key`;
}

/** Read the key saved by `npx suprsonic login` or `uvx suprsonic login` (`~/.config/suprsonic/key`), or "". */
export function savedKey(): string {
  try {
    const root = (typeof process !== "undefined" ? process.env?.XDG_CONFIG_HOME : "")?.trim() || path.join(os.homedir(), ".config");
    return fs.readFileSync(path.join(root, "suprsonic", "key"), "utf8").trim();
  } catch {
    return "";
  }
}

/** The key a tool calls with: the one passed, else SUPRSONIC_API_KEY, else ~/.config/suprsonic/key. */
export function keyOf(options: SuprsonicToolOptions, caller: SuprsonicCaller): string {
  const key = (
    options.apiKey ??
    (typeof process !== "undefined" ? process.env.SUPRSONIC_API_KEY : undefined) ??
    savedKey()
  ).trim();
  if (!key) {
    throw new Error(
      `Suprsonic API key is required. Run \`npx suprsonic-ai-sdk login\` (25 free credits, no card, saves ~/.config/suprsonic/key), set SUPRSONIC_API_KEY, or pass { apiKey }. Or create a key at ${keyUrl(caller.source)}`,
    );
  }
  return key;
}

/** The API's address without a trailing slash. */
export function baseUrlOf(options: SuprsonicToolOptions): string {
  return (options.baseUrl ?? "https://suprsonic.ai").replace(/\/$/, "");
}

async function call(
  key: string,
  baseUrl: string,
  caller: SuprsonicCaller,
  capability: SuprsonicToolId,
  params: Record<string, unknown>,
): Promise<{ data: Record<string, unknown> | null; error: SuprsonicError | null }> {
  const response = await fetch(`${baseUrl}/v1/agent`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "User-Agent": caller.userAgent,
    },
    body: JSON.stringify({ capability, params }),
  });
  let body: SuprsonicEnvelope;
  try {
    body = (await response.json()) as SuprsonicEnvelope;
  } catch {
    return { data: null, error: { title: "Suprsonic answered with no JSON", status: response.status } };
  }
  // A refusal before the capability runs (401, 429) answers {"detail": ...} without the envelope.
  if (body.success === undefined && body.detail !== undefined) {
    const detail =
      typeof body.detail === "object" && body.detail !== null
        ? (body.detail as SuprsonicError)
        : { title: String(body.detail), status: response.status };
    return { data: null, error: detail };
  }
  if (!body.success) return { data: null, error: body.error ?? { title: "Suprsonic call failed", status: response.status } };
  return { data: body.data ?? {}, error: null };
}

/**
 * One capability called with a model's input, answered as the model should read it: the data, or the error with the
 * API's own next step (alternative_action) and, when the key is out of credits, where to add them (the API's
 * payment_url, the pack that pays the refused call) and every way to pay (offers). Base64 media is left out.
 *
 * Until 0.1.5 a refusal kept only its title and detail, so a model using these tools read "add credits" and a link,
 * never what the step costs ("$9 buys 500 credits once, with no subscription"), which the API leads its refusal with.
 */
export async function runSuprsonicTool(
  id: SuprsonicToolId,
  input: Record<string, unknown>,
  key: string,
  baseUrl: string,
  caller: SuprsonicCaller,
): Promise<Record<string, unknown>> {
  const { data, error } = await call(key, baseUrl, caller, id, input);
  if (error) {
    const outOfCredits = error.status === 402 || error.error_category === "billing";
    return {
      error: error.title ?? "Suprsonic call failed",
      detail: error.detail ?? null,
      ...(error.alternative_action ? { alternative_action: error.alternative_action } : {}),
      ...(error.welcome_credits && typeof error.welcome_credits === "object"
        ? { welcome_credits: error.welcome_credits }
        : {}),
      ...(outOfCredits
        ? {
            add_credits: error.payment_url || topUpUrl(caller.source),
            ...(Array.isArray(error.offers) && error.offers.length ? { offers: error.offers } : {}),
          }
        : {}),
    };
  }
  const result: Record<string, unknown> = { ...(data ?? {}) };
  for (const field of MEDIA_FIELDS) {
    if (field in result) {
      delete result[field];
      result.media_omitted = `${field} removed from the model's view; read it from the Suprsonic API directly.`;
    }
  }
  return result;
}
