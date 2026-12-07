// Error formatter against recorded API error shapes (AlterLab #43313).
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import { formatErrorResult, computeRetryDelayMs, isTerminal429 } from "../dist/errors.js";
import { AlterLabClient } from "../dist/client.js";

const text = (r) => r.content[0].text;

test("FastAPI 422 field errors reach the agent", () => {
  const body = {
    detail: [
      { loc: ["body", "formats", 0], msg: "value is not a valid enumeration member", type: "type_error.enum" },
      { loc: ["body", "timeout"], msg: "ensure this value is less than or equal to 300", type: "x" },
    ],
  };
  const t = text(formatErrorResult({ status: 422, detail: JSON.stringify(body.detail), body, requestId: "req-1" }));
  assert.match(t, /formats\.0: value is not a valid enumeration member/);
  assert.match(t, /timeout: ensure this value is less than or equal to 300/);
  assert.match(t, /Request ID: req-1/);
});

test("envelope errors[] and next_action/hint are carried verbatim", () => {
  const body = {
    errors: [{ field: "wait_for", message: "must be a CSS selector" }],
    error: {
      code: "validation_error",
      next_action: { type: "fix_request", params: { field: "wait_for" }, retryable: false },
      hint: "Pass a selector such as #main",
      request_id: "abc123",
    },
  };
  const t = text(formatErrorResult({ status: 422, detail: "x", body }));
  assert.match(t, /wait_for: must be a CSS selector/);
  assert.match(t, /Next action: fix_request/);
  assert.match(t, /"field":"wait_for"/);
  assert.match(t, /Hint: Pass a selector such as #main/);
  assert.match(t, /Request ID: abc123/);
});

test("failed-scrape 422 keeps next_action, tier_failures, suggestion, protection_type", () => {
  const body = {
    detail: "anti_bot_blocked: Blocked",
    error: {
      error_code: "anti_bot_blocked",
      message: "Blocked",
      protection_type: "cloudflare",
      suggestion: "retry with use_proxy",
      tier_failures: [{ tier: 1, reason: "403" }],
      next_action: "retry_with_proxy",
    },
  };
  const t = text(formatErrorResult({ status: 422, detail: body.detail, body }));
  assert.match(t, /Next action: retry_with_proxy/);
  assert.match(t, /Protection detected: cloudflare/);
  assert.match(t, /Tier failures: .*403/);
  assert.match(t, /retry with use_proxy/);
});

test("402 balance vs block is distinguished by code", () => {
  const bal = text(formatErrorResult({ status: 402, body: { detail: { error: "insufficient_balance", message: "Low" } } }));
  assert.match(bal, /Insufficient balance/);
  assert.match(bal, /Add funds/);
  const blk = text(
    formatErrorResult({
      status: 402,
      body: { detail: "x", error: { code: "target_blocked", message: "Target blocked", next_action: "use_browser_tier" } },
    }),
  );
  assert.doesNotMatch(blk, /Insufficient balance|Add funds/);
  assert.match(blk, /target_blocked/);
  assert.match(blk, /Next action: use_browser_tier/);
});

test("403 copy no longer claims sites cannot be scraped", () => {
  const t = text(formatErrorResult({ status: 403, detail: "blocked" }));
  assert.doesNotMatch(t, /cannot be scraped|block all scrapers/i);
  assert.match(t, /render_js: true/);
});

test("429 text carries scope, limit and retry_after_seconds; terminal says no retry", () => {
  const body = {
    detail: { error: "spend_limit_exceeded", message: "Daily spend limit reached", scope: "daily", limit: 5, retry_after_seconds: 3600 },
  };
  const t = text(formatErrorResult({ status: 429, body }));
  assert.match(t, /scope: daily/);
  assert.match(t, /limit: 5/);
  assert.match(t, /retry after: 3600s/);
  assert.match(t, /not retried/);
  assert.ok(isTerminal429(body));
  assert.ok(isTerminal429({ detail: { error: "repeat_failure_backoff" } }));
  assert.ok(!isTerminal429({ detail: { error: "rate_limit_exceeded" } }));
});

test("Retry-After parses seconds and HTTP-date, with jitter", () => {
  assert.equal(computeRetryDelayMs("2", 0, 0, () => 0), 2000);
  assert.equal(computeRetryDelayMs("2", 0, 0, () => 1), 2500);
  const now = Date.parse("2026-12-07T10:00:00Z");
  assert.equal(computeRetryDelayMs("Mon, 07 Dec 2026 10:00:04 GMT", 0, now, () => 0), 4000);
  assert.equal(computeRetryDelayMs("Mon, 07 Dec 2026 09:00:00 GMT", 0, now, () => 0), 0);
  assert.equal(computeRetryDelayMs(null, 1, 0, () => 0), 2000);
  assert.ok(!Number.isNaN(computeRetryDelayMs("garbage", 0)));
});

test("timeout error points at job polling", () => {
  const e = new Error("aborted");
  e.name = "TimeoutError";
  assert.match(text(formatErrorResult(e, { url: "https://x" })), /alterlab_get_job/);
});

async function withServer(handler, fn) {
  const hits = [];
  const srv = http.createServer((req, res) => {
    hits.push(Date.now());
    handler(req, res, hits.length);
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  try {
    const client = new AlterLabClient({ apiKey: "k", apiUrl: `http://127.0.0.1:${srv.address().port}` });
    await fn(client, hits);
  } finally {
    srv.close();
  }
}

test("client: terminal 429 is not retried and body is preserved", async () => {
  await withServer(
    (req, res) => {
      res.writeHead(429, { "content-type": "application/json", "retry-after": "1", "x-request-id": "rid9" });
      res.end(JSON.stringify({ detail: { error: "spend_limit_exceeded", message: "m", scope: "daily" } }));
    },
    async (client, hits) => {
      await assert.rejects(client.getBalance(), (e) => {
        assert.equal(e.status, 429);
        assert.equal(e.requestId, "rid9");
        assert.equal(e.body.detail.error, "spend_limit_exceeded");
        return true;
      });
      assert.equal(hits.length, 1);
    },
  );
});

test("client: Retry-After beyond the 30s budget is not slept on", async () => {
  await withServer(
    (req, res) => {
      res.writeHead(429, { "content-type": "application/json", "retry-after": "120" });
      res.end(JSON.stringify({ detail: { error: "rate_limit_exceeded" } }));
    },
    async (client, hits) => {
      await assert.rejects(client.getBalance(), (e) => e.status === 429);
      assert.equal(hits.length, 1);
    },
  );
});

test("client: transient 503 with HTTP-date Retry-After retries then succeeds", async () => {
  await withServer(
    (req, res, n) => {
      if (n === 1) {
        res.writeHead(503, { "retry-after": new Date(Date.now() + 1000).toUTCString() });
        return res.end("{}");
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    },
    async (client, hits) => {
      const r = await client.getBalance();
      assert.equal(r.ok, true);
      assert.equal(hits.length, 2);
    },
  );
});

// ---- Recorded production bodies (captured 2026-12-07, internal test identity) ----
import { readFileSync } from "node:fs";
const rec = JSON.parse(
  readFileSync(new URL("./fixtures/prod-error-bodies.json", import.meta.url), "utf8"),
);
const fromRecorded = (k) => {
  const f = rec[k];
  const d = f.body?.detail;
  return formatErrorResult({
    status: f.status,
    detail: typeof d === "string" ? d : JSON.stringify(d || f.body),
    body: f.body,
    requestId: f.request_id,
  });
};

test("recorded: validation 422 (invalid enum) names the field and allowed values", () => {
  const t = text(fromRecorded("validation_422_invalid_enum"));
  assert.match(t, /mode/);
  assert.match(t, /Input should be 'auto', 'html', 'js', 'pdf' or 'ocr'/);
});

test("recorded: validation 422 (missing field) names body.url", () => {
  const t = text(fromRecorded("validation_422_missing_field"));
  assert.match(t, /url/);
  assert.match(t, /Field required/);
});

test("recorded: validation 422 (invalid url) carries the field message", () => {
  const t = text(fromRecorded("validation_422_invalid_url"));
  assert.match(t, /Input should be a valid URL/);
});

test("recorded: failed-scrape 422 keeps next_action, tier_failures, request_id", () => {
  const t = text(fromRecorded("failed_scrape_422_sync"));
  assert.match(t, /anti_bot_blocked|challenged this attempt/);
  assert.match(t, /Next action: wait/);
  assert.match(t, /retry_after/);
  assert.match(t, /Tier failures:/);
  assert.match(t, /Request ID: 9ddfc7871678435284991b2a193f4635/);
  assert.doesNotMatch(t, /cannot be scraped/i);
});
