// An omitted use_proxy means "the platform picks the route"; an explicit false forbids every
// proxy. No tool may turn the first into the second.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { simpleBatchSchema, handleSimpleBatch } from "../dist/tools/simple_batch.js";
import { estimateSchema } from "../dist/tools/estimate.js";
import { buildEstimateRequest } from "../dist/tools/scrape.js";

async function sentAdvanced(params) {
  const sent = [];
  const client = {
    scrape: async (request) => {
      sent.push(request);
      throw new Error("captured");
    },
    getBalance: async () => ({}),
  };
  await handleSimpleBatch(
    client,
    simpleBatchSchema.parse({ urls: ["https://a.test/1"], ...params }),
  ).catch(() => {});
  assert.equal(sent.length, 1);
  return JSON.parse(JSON.stringify(sent[0].advanced));
}

test("batch scrape leaves an omitted use_proxy out of the request", async () => {
  assert.equal("use_proxy" in (await sentAdvanced({})), false);
});

test("batch scrape forwards an explicit use_proxy choice", async () => {
  assert.equal((await sentAdvanced({ use_proxy: false })).use_proxy, false);
  assert.equal((await sentAdvanced({ use_proxy: true })).use_proxy, true);
});

test("estimate leaves an omitted use_proxy out of the request", () => {
  const request = buildEstimateRequest(estimateSchema.parse({ url: "https://a.test/1" }));
  assert.equal("use_proxy" in JSON.parse(JSON.stringify(request.advanced)), false);
});

test("shared tool definitions declare no default for use_proxy", () => {
  const raw = JSON.parse(
    readFileSync(new URL("../src/shared/tool-definitions.json", import.meta.url), "utf8"),
  );
  const tools = Array.isArray(raw) ? raw : raw.tools;
  for (const tool of tools) {
    const schema = tool.inputSchema ?? tool.input_schema ?? tool.parameters;
    const prop = schema?.properties?.use_proxy;
    assert.ok(!prop || !("default" in prop), tool.name);
  }
});
