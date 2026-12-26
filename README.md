# suprsonic-ai-sdk

[Suprsonic](https://suprsonic.ai?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme) tools for the [Vercel AI SDK](https://ai-sdk.dev): one API key gives a model Google web, News, Scholar, Shopping and Maps search, web scraping, multi-source research, screenshots, work email finding and verification, company enrichment, site intel, image generation and transcription.

Each tool's description and arguments come from Suprsonic's API registry, the same definitions its hosted MCP server gives a model, so the model sees exactly what each capability takes and returns.

## Install

```bash
npm install suprsonic-ai-sdk ai
```

Works with AI SDK 5 and later. Set `SUPRSONIC_API_KEY` (create a key with 25 free credits at [suprsonic.ai/get-api-key](https://suprsonic.ai/get-api-key?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)).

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

Credits are bought once, with no subscription, and never expire. A search costs 1 credit for Google's results (`mode: "serp"`) and 2 for a written answer with citations (the default); a fast scrape costs 1.

- [$9 Starter Pack (500 credits)](https://suprsonic.ai/get-api-key?buy_pack=starter_500&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- [$29 Developer Pack (2,500 credits)](https://suprsonic.ai/get-api-key?buy_pack=dev_29&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- [$99 Pro Pack (9,000 credits)](https://suprsonic.ai/get-api-key?buy_pack=pro_99&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme) (10% bonus)
- [$250 Growth Pack (23,000 credits)](https://suprsonic.ai/get-api-key?buy_pack=volume_250&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme) (15% bonus)
- [$290 Pro Annual Pass (24,000 non-expiring credits, +17% bonus, saves $58 vs 12x$29/mo)](https://suprsonic.ai/get-api-key?buy_pack=annual_pro_290&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- [$25 prepaid balance](https://suprsonic.ai/get-api-key?buy_pack=balance_25&utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme), priced per 1,000 calls (from $1/1k fast scrapes, $3/1k Google SERP)
- Keyless pay-per-call (no signup or API key): 28 endpoints at [suprsonic.ai/pay-per-call](https://suprsonic.ai/pay-per-call) ($0.01 to $0.18/call via x402 Base USDC or Stripe MPP)

## Links

- Zero-login live tester: [suprsonic.ai/playground](https://suprsonic.ai/playground?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- Developer Briefs (Claude, Perplexity, Gemini, Apify): [suprsonic.ai/briefs](https://suprsonic.ai/briefs?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- Docs: [suprsonic.ai/docs/api](https://suprsonic.ai/docs/api?utm_source=ai-sdk&utm_medium=npm&utm_campaign=readme)
- Hosted MCP servers: `https://suprsonic.ai/v1/mcp` (or focused `/v1/mcp/{web,enrich,voice,video}`)
- Python: `pip install suprsonic` (LangChain, CrewAI, LlamaIndex, OpenAI Agents and more)

MIT licensed.

## Docker Hub Multi-Arch Suite, Interactive Playground & Self-Serve Packs

- **12 multi-arch (`linux/amd64` + `linux/arm64`) Docker Hub containers:** [`hub.docker.com/u/suprsonicai`](https://hub.docker.com/u/suprsonicai) (`mcp-server`, `yt-dlp-suprsonic`, `yt-dlp-api`, `youtube-dataset-downloader`, `youtube-transcript`, `video-ad-breakdown`, `video-clip`, `bulk-video-downloader`, `tiktok-downloader`, `instagram-reels-downloader`, `twitter-video-downloader`, and `facebook-video-downloader`)
- **Starter templates & `docker-compose.yml`:** [github.com/founden-bot/suprsonic-mcp-cookbook](https://github.com/founden-bot/suprsonic-mcp-cookbook) (`v0.5.0`)
- **Interactive API Playground (zero login):** [suprsonic.ai/playground](https://suprsonic.ai/playground?utm_source=github&utm_medium=readme)
- **Free API key (25 credits, no card) & non-expiring Stripe packs ($0 on failed calls):** $9 Starter (500 cr), $29 Dev (2,500 cr), $99 Pro (9,000 cr), **$290 Pro Annual Pass (24,000 cr)** at [suprsonic.ai/plans](https://suprsonic.ai/plans?utm_source=github&utm_medium=readme)

## 1-Click Login, Official MCP OCI Containers & Self-Serve Pricing

- **1-click terminal login (saves `~/.config/suprsonic/key`, 25 free credits, no card):** `uvx suprsonic login`
- **5 Official MCP Registry OCI Docker Containers (1-click in-chat device login, no env var required):** `docker run --rm -i -v ~/.config/suprsonic:/root/.config/suprsonic suprsonicai/mcp-server` (plus `web-mcp-server`, `video-mcp-server`, `voice-mcp-server`, `enrichment-mcp-server`)
- **Scale on Stripe (failed calls cost $0):** [Start 7-day Pro trial ($0 today, then $29/mo)](https://suprsonic.ai/app/subscription?plan=pro&sent_by=suprsonic_ai_sdk&screen_hint=signup) | [$9 Starter Pack (500 cr)](https://suprsonic.ai/get-api-key?buy_pack=starter_500&utm_source=github&utm_medium=suprsonic_ai_sdk) | [$29 Developer Pack (2,500 cr)](https://suprsonic.ai/get-api-key?buy_pack=dev_29&utm_source=github&utm_medium=suprsonic_ai_sdk) | [$290 Pro Annual Pass (24,000 cr)](https://suprsonic.ai/get-api-key?buy_pack=annual_pro_290&utm_source=github&utm_medium=suprsonic_ai_sdk)
