/**
 * Suprsonic tools for the Vercel AI SDK (`ai`).
 *
 *   import { generateText, isStepCount } from "ai";
 *   import { webSearch, scrape } from "suprsonic-ai-sdk";
 *
 *   const { text } = await generateText({
 *     model: "openai/gpt-5-mini",
 *     prompt: "What changed in the latest Next.js release?",
 *     tools: { webSearch: webSearch(), scrape: scrape() },
 *     stopWhen: isStepCount(3),
 *   });
 *
 * Every tool reads SUPRSONIC_API_KEY unless `apiKey` is passed. Each one's description and arguments come from
 * Suprsonic's API registry (ai-tools.generated.ts), the same definitions its hosted MCP server gives a model.
 * Use `suprsonicTools()` for every capability at once, or name the ones a model should see.
 */

import { jsonSchema, tool } from "ai";
import {
  SUPRSONIC_TOOL_DEFINITIONS,
  baseUrlOf,
  keyOf,
  keyUrl,
  runSuprsonicTool,
  topUpUrl,
  type SuprsonicCaller,
  type SuprsonicToolId,
  type SuprsonicToolOptions,
} from "./core.js";
import { VERSION } from "./version.js";

export { SUPRSONIC_TOOL_DEFINITIONS, type SuprsonicToolId, type SuprsonicToolOptions };

// Calls are named as this package so they are counted for the AI SDK.
const CALLER: SuprsonicCaller = { userAgent: `suprsonic-ai-sdk/${VERSION}`, source: "ai-sdk" };

/** Where a key out of credits is topped up: the key page opens Stripe Checkout for the pack after sign-in. */
export const SUPRSONIC_TOP_UP_URL = topUpUrl(CALLER.source);
export const SUPRSONIC_KEY_URL = keyUrl(CALLER.source);

/** One Suprsonic capability as an AI SDK tool. */
export function suprsonicTool(id: SuprsonicToolId, options: SuprsonicToolOptions = {}) {
  const definition = SUPRSONIC_TOOL_DEFINITIONS[id];
  const key = keyOf(options, CALLER);
  const baseUrl = baseUrlOf(options);
  return tool({
    description: definition.description,
    inputSchema: jsonSchema<Record<string, unknown>>(definition.inputSchema as Parameters<typeof jsonSchema>[0]),
    execute: (input: Record<string, unknown>) => runSuprsonicTool(id, input, key, baseUrl, CALLER),
  });
}

/** Every Suprsonic capability as AI SDK tools, keyed by capability id, or only the ones named. */
export function suprsonicTools(options: SuprsonicToolOptions = {}, only?: readonly SuprsonicToolId[]) {
  const ids = only ?? (Object.keys(SUPRSONIC_TOOL_DEFINITIONS) as SuprsonicToolId[]);
  return Object.fromEntries(ids.map((id) => [id, suprsonicTool(id, options)]));
}

/** Google web, News, Scholar, Shopping, Maps places and reviews, or a written answer with citations. */
export const webSearch = (options: SuprsonicToolOptions = {}) => suprsonicTool("search", options);
/** Read a page as Markdown or HTML (fast, JavaScript-rendered, or anti-bot). */
export const scrape = (options: SuprsonicToolOptions = {}) => suprsonicTool("scrape", options);
/** A research report built from many web sources. */
export const research = (options: SuprsonicToolOptions = {}) => suprsonicTool("research", options);
/** A rendered screenshot of a page, as a hosted image URL. */
export const screenshot = (options: SuprsonicToolOptions = {}) => suprsonicTool("screenshot", options);
/** A company's firmographics from its domain. */
export const enrichCompany = (options: SuprsonicToolOptions = {}) => suprsonicTool("companies", options);
/** A person's work email from their name and company domain. */
export const findEmail = (options: SuprsonicToolOptions = {}) => suprsonicTool("emails", options);
/** Whether an email address takes mail. */
export const verifyEmail = (options: SuprsonicToolOptions = {}) => suprsonicTool("email-verify", options);
/** A website's tech stack, WHOIS, DNS, SSL and hosting. */
export const siteIntel = (options: SuprsonicToolOptions = {}) => suprsonicTool("site-intel", options);
/** An image from a prompt, as a hosted URL. */
export const generateImage = (options: SuprsonicToolOptions = {}) => suprsonicTool("images", options);
/** The transcript of an audio file, a video or a YouTube link. */
export const transcribe = (options: SuprsonicToolOptions = {}) => suprsonicTool("transcribe", options);
