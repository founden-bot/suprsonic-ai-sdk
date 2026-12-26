// The tools inside a real AI SDK loop: a mock model calls them, and fetch stands in for Suprsonic's API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateText, isStepCount } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { webSearch, generateImage, suprsonicTools, SUPRSONIC_TOOL_DEFINITIONS, SUPRSONIC_TOP_UP_URL } from "../dist/index.js";
import { VERSION } from "../dist/version.js";

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } };

function modelCalling(toolName, input) {
  return new MockLanguageModelV4({
    doGenerate: [
      { content: [{ type: "tool-call", toolCallId: "c1", toolName, input: JSON.stringify(input) }], finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage, warnings: [] },
      { content: [{ type: "text", text: "done" }], finishReason: { unified: "stop", raw: "stop" }, usage, warnings: [] },
    ],
  });
}

function answering(status, body, seen) {
  return async (url, init) => {
    seen.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(init.body) });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}

test("a tool call reaches the Agent API named as this package", async () => {
  const seen = [];
  globalThis.fetch = answering(200, { success: true, data: { results: [{ title: "Next.js 16" }] }, credits_used: 1 }, seen);
  const { steps } = await generateText({
    model: modelCalling("webSearch", { query: "latest Next.js release" }),
    prompt: "What changed in the latest Next.js release?",
    tools: { webSearch: webSearch({ apiKey: "omk_test" }) },
    stopWhen: isStepCount(3),
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "https://suprsonic.ai/v1/agent");
  assert.equal(seen[0].headers.get("user-agent"), `suprsonic-ai-sdk/${VERSION}`);
  assert.equal(seen[0].headers.get("authorization"), "Bearer omk_test");
  assert.deepEqual(seen[0].body, { capability: "search", params: { query: "latest Next.js release" } });
  assert.deepEqual(steps[0].toolResults[0].output, { results: [{ title: "Next.js 16" }] });
});

test("a key out of credits answers the model with where to add them", async () => {
  const seen = [];
  globalThis.fetch = answering(402, { success: false, error: { title: "Insufficient credits", status: 402, detail: "Add credits", error_category: "billing" } }, seen);
  const { steps } = await generateText({
    model: modelCalling("webSearch", { query: "x" }),
    prompt: "x",
    tools: { webSearch: webSearch({ apiKey: "omk_test" }) },
    stopWhen: isStepCount(3),
  });
  assert.deepEqual(steps[0].toolResults[0].output, { error: "Insufficient credits", detail: "Add credits", add_credits: SUPRSONIC_TOP_UP_URL });
});

test("a key out of credits reads the API's priced next step, its checkout link and every way to pay", async () => {
  // The live 402 (16 Dec 2026): a refusal answers {"detail": <error>} outside the envelope.
  const pack = "https://suprsonic.ai/app/api?buy_pack=starter_500&sent_by=api_402";
  const action = `Keep going now: $9 buys 500 credits once, about 16 more calls like this one, with no subscription, at ${pack}.`;
  const offers = [{ kind: "credit_pack", id: "starter_500", price_usd: 9, credits: 500, calls_like_this: 16, recurring: false, url: pack }];
  const seen = [];
  globalThis.fetch = answering(402, { detail: {
    title: "Insufficient credits", status: 402, error_category: "billing",
    detail: "This call needs 30 credits, and your Suprsonic account has no credits yet.",
    alternative_action: action, payment_url: pack, offers,
  } }, seen);
  const { steps } = await generateText({
    model: modelCalling("webSearch", { query: "x" }),
    prompt: "x",
    tools: { webSearch: webSearch({ apiKey: "omk_test" }) },
    stopWhen: isStepCount(3),
  });
  assert.deepEqual(steps[0].toolResults[0].output, {
    error: "Insufficient credits",
    detail: "This call needs 30 credits, and your Suprsonic account has no credits yet.",
    alternative_action: action,
    add_credits: pack,
    offers,
  });
});

test("a refusal outside the envelope is an error the model reads", async () => {
  const seen = [];
  globalThis.fetch = answering(401, { detail: "Invalid API key" }, seen);
  const { steps } = await generateText({
    model: modelCalling("webSearch", { query: "x" }),
    prompt: "x",
    tools: { webSearch: webSearch({ apiKey: "omk_bad" }) },
    stopWhen: isStepCount(3),
  });
  assert.equal(steps[0].toolResults[0].output.error, "Invalid API key");
});

test("base64 media stays out of what the model reads", async () => {
  const seen = [];
  globalThis.fetch = answering(200, { success: true, data: { url: "https://cdn.example/i.png", b64_json: "AAAA" } }, seen);
  const { steps } = await generateText({
    model: modelCalling("generateImage", { prompt: "a fox" }),
    prompt: "draw a fox",
    tools: { generateImage: generateImage({ apiKey: "omk_test" }) },
    stopWhen: isStepCount(3),
  });
  const output = steps[0].toolResults[0].output;
  assert.equal(output.url, "https://cdn.example/i.png");
  assert.equal("b64_json" in output, false);
  assert.match(output.media_omitted, /b64_json/);
});

test("every capability is a tool, or only the ones named", () => {
  const all = suprsonicTools({ apiKey: "omk_test" });
  assert.deepEqual(Object.keys(all).sort(), Object.keys(SUPRSONIC_TOOL_DEFINITIONS).sort());
  assert.deepEqual(Object.keys(suprsonicTools({ apiKey: "omk_test" }, ["search", "scrape"])), ["search", "scrape"]);
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("no key names npx suprsonic-ai-sdk login and where to get one", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "suprsonic-aisdk-empty-"));
  const saved = process.env.SUPRSONIC_API_KEY;
  const savedXdg = process.env.XDG_CONFIG_HOME;
  delete process.env.SUPRSONIC_API_KEY;
  process.env.XDG_CONFIG_HOME = tmp;
  try {
    assert.throws(() => webSearch(), /npx suprsonic-ai-sdk login[\s\S]*suprsonic\.ai\/get-api-key/);
  } finally {
    if (saved !== undefined) process.env.SUPRSONIC_API_KEY = saved;
    if (savedXdg !== undefined) process.env.XDG_CONFIG_HOME = savedXdg;
    else delete process.env.XDG_CONFIG_HOME;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("reads ~/.config/suprsonic/key saved by npx/uvx suprsonic login when SUPRSONIC_API_KEY is unset", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "suprsonic-aisdk-key-"));
  const saved = process.env.SUPRSONIC_API_KEY;
  const savedXdg = process.env.XDG_CONFIG_HOME;
  delete process.env.SUPRSONIC_API_KEY;
  process.env.XDG_CONFIG_HOME = tmp;
  const dir = path.join(tmp, "suprsonic");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "key"), "omk_from_disk_key\n");
  try {
    const seen = [];
    globalThis.fetch = answering(200, { success: true, data: { results: [] }, credits_used: 1 }, seen);
    await generateText({
      model: modelCalling("webSearch", { query: "saved key test" }),
      prompt: "test",
      tools: { webSearch: webSearch() },
      stopWhen: isStepCount(3),
    });
    assert.equal(seen[0].headers.get("authorization"), "Bearer omk_from_disk_key");
  } finally {
    if (saved !== undefined) process.env.SUPRSONIC_API_KEY = saved;
    if (savedXdg !== undefined) process.env.XDG_CONFIG_HOME = savedXdg;
    else delete process.env.XDG_CONFIG_HOME;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
