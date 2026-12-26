import { generateText, stepCountIs } from "ai";
import { webSearch, scrape, companyEnrich } from "suprsonic-ai-sdk";

// Requires SUPRSONIC_API_KEY (25 free credits at https://suprsonic.ai/get-api-key)
// and your chosen model provider key (e.g. OPENAI_API_KEY or ANTHROPIC_API_KEY).
async function main() {
  const { text } = await generateText({
    model: "openai/gpt-5.4-mini",
    prompt: "Search for stripe.com latest developer changelog, enrich stripe.com, and summarize 3 key updates.",
    tools: {
      webSearch: webSearch(),
      scrape: scrape(),
      companyEnrich: companyEnrich(),
    },
    stopWhen: stepCountIs(5),
  });
  console.log(text);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
