// The API answers agent callers (X-AlterLab-Source: mcp-server) with a compact 200 body
// {url, status, content, cost, warnings[, job_id, suggestions]} and no `billing`.
// fixtures/compact-scrape.json is the output of AlterLab's build_minimal_response().
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import http from "node:http";

import { AlterLabClient } from "../dist/client.js";
import { scrapeSchema, handleScrape } from "../dist/tools/scrape.js";
import { screenshotSchema, handleScreenshot } from "../dist/tools/screenshot.js";
import { simpleBatchSchema, handleSimpleBatch } from "../dist/tools/simple_batch.js";

const fixtures = JSON.parse(
  readFileSync(new URL("./fixtures/compact-scrape.json", import.meta.url), "utf8"),
);
const URL_ = "https://example.com";

const clientReturning = (body) => ({
  scrape: async () => body,
  getLastBalanceWarning: () => null,
});
const scrape = async (body) =>
  (await handleScrape(clientReturning(body), scrapeSchema.parse({ url: URL_ }))).content[0].text;

test("a compact 200 returns the page content, cost and job id", async () => {
  const text = await scrape(fixtures.markdown);
  assert.match(text, /This domain is for use in documentation examples\./);
  assert.doesNotMatch(text, /Scrape accepted|undefined|null/);
  assert.match(text, /Source: https:\/\/example\.com\/ \| Status: 200 \| Tier: curl/);
  assert.match(text, /Cost: 200 credits \| Job: 11111111-1111-4111-8111-111111111111/);
});

test("a compact cached result without a job id keeps content, warnings and the next step", async () => {
  assert.equal(fixtures.warned_cached.job_id, undefined);
  const text = await scrape(fixtures.warned_cached);
  assert.match(text, /Plain string body/);
  assert.doesNotMatch(text, /Scrape accepted|Job ID|undefined/);
  assert.match(text, /Warning: Served from cache\./);
  assert.match(text, /Warning: Very little text \(code: thin_content\)/);
  assert.match(text, /Next step: .*monitor reports when it changes.*alterlab_monitor/);
  assert.match(text, /"cron":"0 9 \* \* \*"/);
});

test("a 202 job envelope is still reported as asynchronous", async () => {
  const text = await scrape({ job_id: "j-202", sync_downgraded: true, status: "processing" });
  assert.match(text, /still running/);
  assert.match(text, /alterlab_get_job.*j-202/);
});

test("batch scrape and screenshot do not mistake a compact body for a job", async () => {
  const batch = await handleSimpleBatch(
    clientReturning(fixtures.markdown),
    simpleBatchSchema.parse({ urls: [URL_] }),
  );
  assert.match(batch.content[0].text, /documentation examples/);

  const shot = await handleScreenshot(
    clientReturning(fixtures.markdown),
    screenshotSchema.parse({ url: URL_ }),
  );
  assert.doesNotMatch(shot.content[0].text, /Scrape accepted/);
});

test("scrape requests ask for the full response shape", async () => {
  let sent;
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      sent = JSON.parse(raw);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(fixtures.markdown));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const client = new AlterLabClient({
      apiKey: "sk_test_x",
      apiUrl: `http://127.0.0.1:${server.address().port}`,
    });
    await client.scrape({ url: URL_ });
    assert.equal(sent.response, "full");
  } finally {
    server.close();
  }
});
