# suprsonic-ai-sdk

[Suprsonic](https://suprsonic.ai?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme) tools for the [Vercel AI SDK](https://ai-sdk.dev): one API key gives a model Google web, News, Scholar, Shopping and Maps search, web scraping, multi-source research, screenshots, work email finding and verification, company enrichment, site intel, image generation and transcription.

Each tool's description and arguments come from Suprsonic's API registry, the same definitions its hosted MCP server gives a model, so the model sees exactly what each capability takes and returns.

## Install

```bash
npm install suprsonic-ai-sdk ai
```

Works with AI SDK 5 and later. Connect once with zero copy-paste (`npx suprsonic-ai-sdk login`, which saves `~/.config/suprsonic/key` with 25 free credits, no card), or set `SUPRSONIC_API_KEY` from [suprsonic.ai/get-api-key](https://suprsonic.ai/get-api-key?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme). All 6 companion JS framework packages (`langchain-suprsonic`, `llamaindex-suprsonic`, `openai-agents-suprsonic`, `strands-agents-suprsonic`, `google-adk-suprsonic`, `genkit-suprsonic`) share this key automatically.

## Add credits to the same account

Run `npx suprsonic-ai-sdk topup` to see the recommended pack, or `npx suprsonic-ai-sdk topup dev --open` to review the Developer pack in Stripe. The command costs no credits. Keep the link private. You confirm payment in Stripe and continue with the same API key.

## Use

```typescript
import { generateText, isStepCount } from "ai";
import { webSearch, scrape } from "suprsonic-ai-sdk";

const { text } = await generateText({
  model: "openai/gpt-5.4-mini",
  prompt: "What changed in the latest Next.js release? Read the release notes.",
  tools: { webSearch: webSearch(), scrape: scrape() },
  stopWhen: isStepCount(5),
});

console.log(text);
```

Every capability at once, or only the ones named:

```typescript
import { suprsonicTools } from "suprsonic-ai-sdk";

const all = suprsonicTools();
const some = suprsonicTools({}, ["search", "scrape", "companies"]);
const keyed = suprsonicTools({ apiKey: process.env.MY_SUPRSONIC_KEY });
```

### In a Mastra agent

Mastra agents take AI SDK tools as they are:

```typescript
import { Agent } from "@mastra/core/agent";
import { suprsonicTools } from "suprsonic-ai-sdk";

export const researcher = new Agent({
  id: "researcher",
  name: "Researcher",
  model: "openai/gpt-5.4-mini",
  instructions: "Research companies with live web data.",
  tools: suprsonicTools(),
});
```

## Tools

| Tool | What it gives the model |
| --- | --- |
| `webSearch()` | Google web, News, Scholar, Shopping, Maps places and reviews, or a written answer with citations |
| `scrape()` | A page as Markdown or HTML (fast, JavaScript-rendered, or anti-bot) |
| `research()` | A research report built from many web sources |
| `screenshot()` | A rendered screenshot of a page, as a hosted image URL |
| `enrichCompany()` | A company's firmographics from its domain |
| `findEmail()` | A person's work email from their name and company domain |
| `verifyEmail()` | Whether an email address takes mail |
| `siteIntel()` | A website's tech stack, WHOIS, DNS, SSL and hosting |
| `generateImage()` | An image from a prompt, as a hosted URL |
| `transcribe()` | The transcript of an audio file, a video or a YouTube link |

`suprsonicTools()` also holds the rest of the registry (`SUPRSONIC_TOOL_DEFINITIONS` lists them all).

A call that fails costs nothing. When a key runs out of credits, the tool answers the model with the error and a link to add credits instead of throwing, so the agent can tell the user what happened.

## Pricing

Credits are bought once, with no subscription, and are valid for 12 months. A search costs 1 credit for Google's results (`mode: "serp"`) and 2 for a written answer with citations (the default); a fast scrape costs 1.

- [$9 Starter Pack (500 credits)](https://suprsonic.ai/get-api-key?buy_pack=starter_500&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- [$29 Developer Pack (2,500 credits)](https://suprsonic.ai/get-api-key?buy_pack=dev_29&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- [$99 Pro Pack (9,000 credits)](https://suprsonic.ai/get-api-key?buy_pack=pro_99&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme) (10% bonus)
- [$250 Growth Pack (23,000 credits)](https://suprsonic.ai/get-api-key?buy_pack=volume_250&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme) (15% bonus)
- [$290 Pro Annual Pass (24,000 credits valid for 12 months, +17% bonus, saves $58 vs 12x$29/mo)](https://suprsonic.ai/get-api-key?buy_pack=annual_pro_290&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- [$25 prepaid balance](https://suprsonic.ai/get-api-key?buy_pack=balance_25&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme), priced per 1,000 calls (from $1/1k fast scrapes, $3/1k Google SERP)
- Keyless pay-per-call (no signup or API key): 28 endpoints at [suprsonic.ai/pay-per-call](https://suprsonic.ai/pay-per-call) ($0.01 to $0.18/call via x402 Base USDC or Stripe MPP)

## Links

- Zero-login live tester: [suprsonic.ai/playground](https://suprsonic.ai/playground?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- Developer Briefs (Claude, Perplexity, Gemini, Apify): [suprsonic.ai/briefs](https://suprsonic.ai/briefs?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- Docs: [suprsonic.ai/docs/api](https://suprsonic.ai/docs/api?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- Hosted MCP servers: `https://suprsonic.ai/v1/mcp` (or focused `/v1/mcp/{web,enrich,voice,video}`)
- Python: `pip install suprsonic` (LangChain, CrewAI, LlamaIndex, OpenAI Agents and more)

MIT licensed.

## Q1 2027 Live Production Benchmark (Search, Scrape, Enrichment, Speech, Image)

Measured across 100,000+ live production calls (`2026-12-02` to `2027-01-01 UTC`, verifiable live via `curl -s https://suprsonic.ai/api/v1/reliability`; `5,257` failed calls in the last 7 days billed **`$0` / 0 credits**):

| Capability | Endpoint | 30-Day Success | p50 Latency | Credits / Call | Volume Balance Rate |
|---|---|---:|---:|---:|---|
| Google SERP Search | `POST /v1/search` (`serp`) | 99.9% | 1,236 ms | 1 | $3 / 1,000 calls |
| Web Scrape (Markdown) | `POST /v1/scrape` (`fast` / `standard`) | 86.5% / 85.2% | 1,975 ms / 2,047 ms | 1 / 2 | $1 / 1k or $5 / 1k |
| Company Enrichment | `POST /v1/companies/find` | 98.8% | 6,354 ms | 2 | $10 / 1,000 calls |
| Speech (TTS / STT) | `POST /v1/speech/synthesize` / `transcribe` | 97.4% / 96.9% | 3,179 ms / 606 ms | 2 | Credit packs / plans |
| AI Image Generation | `POST /v1/images/generate` | 100.0% | 8,004 ms | 1 to 5 | Credit packs / plans |

- **Copy-paste 5-API starter pipeline (Python & TypeScript):** [suprsonic-mcp-cookbook/starters/q1-2027-five-api-pipeline](https://github.com/founden-bot/suprsonic-mcp-cookbook/tree/main/starters/q1-2027-five-api-pipeline)
- **Zero-login live playground:** [suprsonic.ai/playground](https://suprsonic.ai/playground)
- **1-Click OAuth MCP Install:** [Install in Cursor](https://suprsonic.ai/mcp?client=cursor) | [Install in VS Code](https://suprsonic.ai/mcp?client=vscode) | [Claude Code & Codex](https://suprsonic.ai/mcp)
- **Funding & Auto-Top-Up:** 25 free credits on [suprsonic.ai/get-api-key](https://suprsonic.ai/get-api-key), prepaid Stripe packs from $9 (valid 12 months, optional Auto-Top-Up at 50 credits) on [suprsonic.ai/plans](https://suprsonic.ai/plans), or [Start 7-day Pro Trial ($0 today, 300 credits)](https://suprsonic.ai/app/subscription?plan=pro&sent_by=playground&screen_hint=signup). CLI refill: `npx suprsonic credits` / `suprsonic credits`.
