import { test } from "node:test";
import assert from "node:assert/strict";
import { runCli } from "../dist/cli.js";

test("status unwraps /v1/account data envelope and prints billing proof and 1-click topup", async () => {
  const lines = [];
  const prevKey = process.env.SUPRSONIC_API_KEY;
  process.env.SUPRSONIC_API_KEY = "omk_test_env";
  try {
    const code = await runCli(["status"], {
      say: (m) => lines.push(m),
      err: (m) => lines.push(`ERR:${m}`),
      fetchImpl: async (url) => {
        assert.equal(String(url), "https://suprsonic.ai/v1/account");
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              email: "dev@example.com",
              plan: "Free",
              credits: 4,
              balance_usd: 0,
              billing_proof: {
                window_days: 30,
                calls_succeeded: 7,
                calls_failed: 2,
                credits_charged: 21,
                failed_credits_charged: 0,
              },
              topup_url: "https://suprsonic.ai/api/subscription/pack-pay/tok_abc",
              topup_offer: { price_usd: 9, credits: 500 },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });
    assert.equal(code, 0);
    const out = lines.join("\n");
    assert.match(out, /Signed in \(SUPRSONIC_API_KEY\): dev@example\.com, Free, 4 credits/);
    assert.match(out, /Last 30d billing proof: 7 succeeded \(21 cr\), 2 failed \(0 cr charged\)/);
    assert.match(out, /Add 500 prepaid credits \(\$9 once, 1-click checkout\): https:\/\/suprsonic\.ai\/api\/subscription\/pack-pay\/tok_abc/);
  } finally {
    if (prevKey === undefined) delete process.env.SUPRSONIC_API_KEY;
    else process.env.SUPRSONIC_API_KEY = prevKey;
  }
});

test("status shows confirm_email welcome credits and suppresses paid pack nags", async () => {
  const lines = [];
  const prevKey = process.env.SUPRSONIC_API_KEY;
  process.env.SUPRSONIC_API_KEY = "omk_test_env";
  try {
    const code = await runCli(["status"], {
      say: (m) => lines.push(m),
      err: (m) => lines.push(`ERR:${m}`),
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: {
              email: "unconfirmed@example.com",
              plan: "Free",
              credits: 0,
              balance_usd: 0,
              welcome_credits: {
                status: "confirm_email",
                credits: 25,
                email: "unconfirmed@example.com",
                action_url: "https://suprsonic.ai/app/api",
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    });
    assert.equal(code, 0);
    const out = lines.join("\n");
    assert.match(out, /confirm your email \(unconfirmed@example\.com\) to unlock 25 free credits/);
    assert.match(out, /npx suprsonic-ai-sdk resend/);
    assert.doesNotMatch(out, /Add 500 prepaid credits/);
  } finally {
    if (prevKey === undefined) delete process.env.SUPRSONIC_API_KEY;
    else process.env.SUPRSONIC_API_KEY = prevKey;
  }
});

test("usage defaults to 7 days and reads api_calls_credits and failed_credits_charged from /v1/usage data envelope", async () => {
  const lines = [];
  const prevKey = process.env.SUPRSONIC_API_KEY;
  process.env.SUPRSONIC_API_KEY = "omk_test_env";
  try {
    const code = await runCli(["usage"], {
      say: (m) => lines.push(m),
      err: (m) => lines.push(`ERR:${m}`),
      fetchImpl: async (url) => {
        assert.equal(String(url), "https://suprsonic.ai/v1/usage?days=7&limit=10");
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              summary: {
                calls_total: 15,
                calls_failed: 3,
                api_calls_credits: 24,
                api_calls_usd: 0,
                failed_credits_charged: 0,
              },
              balance: { credits: 1, balance_usd: 0 },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });
    assert.equal(code, 0);
    const out = lines.join("\n");
    assert.match(out, /Usage ledger \(last 7d, 0 credits to check\):/);
    assert.match(out, /Succeeded: 12 calls \(24 credits charged\)/);
    assert.match(out, /Failed:\s+3 calls \(0 credits charged, billed only on success\)/);
    assert.match(out, /Balance:\s+1 credits/);

    const errLines = [];
    const code403 = await runCli(["usage", "--days", "30"], {
      say: () => {},
      err: (m) => errLines.push(m),
      fetchImpl: async (url) => {
        assert.equal(String(url), "https://suprsonic.ai/v1/usage?days=30&limit=10");
        return new Response(
          JSON.stringify({
            success: false,
            error: { status: 403, message: "Upgrade to Max to use extended API history." },
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        );
      },
    });
    assert.equal(code403, 1);
    assert.match(errLines.join("\n"), /Upgrade to Max to use extended API history\. Pass --days 7/);
  } finally {
    if (prevKey === undefined) delete process.env.SUPRSONIC_API_KEY;
    else process.env.SUPRSONIC_API_KEY = prevKey;
  }
});

test("resend posts to /v1/account/resend-confirmation", async () => {
  const lines = [];
  const prevKey = process.env.SUPRSONIC_API_KEY;
  process.env.SUPRSONIC_API_KEY = "omk_test_env";
  try {
    const code = await runCli(["resend"], {
      say: (m) => lines.push(m),
      err: (m) => lines.push(`ERR:${m}`),
      fetchImpl: async (url, init) => {
        assert.equal(String(url), "https://suprsonic.ai/v1/account/resend-confirmation");
        assert.equal(init?.method, "POST");
        return new Response(
          JSON.stringify({
            success: true,
            data: { result: "sent", email: "dev@example.com", credits: 25 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });
    assert.equal(code, 0);
    assert.match(lines.join("\n"), /Confirmation link sent to your email \(dev@example\.com\)\. Open it to unlock 25 free credits\./);
  } finally {
    if (prevKey === undefined) delete process.env.SUPRSONIC_API_KEY;
    else process.env.SUPRSONIC_API_KEY = prevKey;
  }
});

test("topup fetches 1-click signed Stripe checkout links from /v1/account/topup", async () => {
  const lines = [];
  const prevKey = process.env.SUPRSONIC_API_KEY;
  process.env.SUPRSONIC_API_KEY = "omk_test_env";
  try {
    const code = await runCli(["topup", "balance"], {
      say: (m) => lines.push(m),
      err: (m) => lines.push(`ERR:${m}`),
      fetchImpl: async (url) => {
        assert.equal(String(url), "https://suprsonic.ai/v1/account/topup?source=ai-sdk-cli-topup&pack=balance");
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              plan: "Free",
              credits: 20,
              checkout_url: "https://suprsonic.ai/api/subscription/pack-pay/signed-bal",
              selected_offer: {
                id: "balance_25",
                alias: "balance",
                kind: "volume_balance",
                name: "Suprsonic API balance $25",
                price_usd: 25,
                url: "https://suprsonic.ai/api/subscription/pack-pay/signed-bal",
              },
              offers: [],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });
    assert.equal(code, 0);
    const out = lines.join("\n");
    assert.match(out, /Suprsonic API balance \$25.*prepaid balance/);
    assert.match(out, /pack-pay\/signed-bal/);
  } finally {
    if (prevKey === undefined) delete process.env.SUPRSONIC_API_KEY;
    else process.env.SUPRSONIC_API_KEY = prevKey;
  }
});
