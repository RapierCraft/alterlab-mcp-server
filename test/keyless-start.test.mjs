// The server starts without an API key and signs in by browser approval.
// Runs the built server over stdio against a mock AlterLab API.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const SERVER = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const KEY = "sk_live_test_SECRET_do_not_print_0123456789";

async function mockApi() {
  const state = { status: "pending", signupStatus: 201, signups: [], acks: [], apiKeys: [] };
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const send = (code, body) => {
        res.writeHead(code, { "Content-Type": "application/json" });
        res.end(JSON.stringify(body));
      };
      if (req.method === "POST" && req.url === "/api/v1/agent/signup") {
        state.signups.push(JSON.parse(raw));
        if (state.signupStatus !== 201) return send(state.signupStatus, { detail: "no" });
        const n = state.signups.length;
        return send(201, {
          signup_id: `signup-${n}`,
          user_code: `CODE-000${n}`,
          verification_uri_complete: `https://alterlab.io/agent/approve?code=CODE-000${n}`,
          poll_interval: 1,
          expires_in: 900,
        });
      }
      if (req.method === "POST" && req.url.endsWith("/ack")) {
        state.acks.push(JSON.parse(raw));
        return send(200, { acknowledged: true });
      }
      if (req.method === "GET" && req.url.startsWith("/api/v1/agent/signup/")) {
        return send(
          200,
          state.status === "approved"
            ? { status: "approved", api_key: KEY, delivery_id: "d1" }
            : { status: state.status },
        );
      }
      state.apiKeys.push(req.headers["x-api-key"]);
      return send(401, { detail: "mock" });
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { state, server, url: `http://127.0.0.1:${server.address().port}` };
}

async function session(env = {}) {
  const api = await mockApi();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "alterlab-mcp-"));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER],
    env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home, ALTERLAB_API_URL: api.url, ...env },
    stderr: "pipe",
  });
  let stderr = "";
  transport.stderr.on("data", (c) => (stderr += c));
  const client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(transport);
  return {
    api,
    client,
    configPath: path.join(home, ".alterlab", "config.json"),
    stderr: () => stderr,
    usage: () => client.callTool({ name: "alterlab_get_usage", arguments: {} }),
    async close() {
      await client.close();
      api.server.close();
      fs.rmSync(home, { recursive: true, force: true });
    },
  };
}

const text = (r) => r.content[0].text;

test("starts and lists tools with no key, without calling the API", async () => {
  const s = await session();
  try {
    const { tools } = await s.client.listTools();
    assert.equal(tools.length, 26);
    assert.equal(s.api.state.signups.length, 0);
  } finally {
    await s.close();
  }
});

test("a tool call with no key returns one approval link; parallel calls share it", async () => {
  const s = await session();
  try {
    const results = await Promise.all([
      s.usage(),
      s.client.callTool({ name: "alterlab_scrape", arguments: { url: "https://example.com" } }),
    ]);
    for (const r of results) {
      assert.equal(r.isError, true);
      assert.match(text(r), /agent\/approve\?code=CODE-0001&utm_source=mcp&utm_medium=sdk/);
      assert.match(text(r), /\*\*Approval code: CODE-0001\*\*/);
    }
    // Still pending: the same link again, no second signup (the API rate limits them).
    assert.match(text(await s.usage()), /CODE-0001/);
    assert.deepEqual(s.api.state.signups, [{ agent_name: "AlterLab MCP (test-client)" }]);
    assert.equal(s.api.state.apiKeys.length, 0);
  } finally {
    await s.close();
  }
});

test("picks up the key after approval without a restart and never prints it", async () => {
  const s = await session();
  try {
    await s.usage();
    s.api.state.status = "approved";
    const after = await s.usage();
    assert.deepEqual(s.api.state.apiKeys, [KEY]); // the tool ran with the new key
    assert.doesNotMatch(JSON.stringify(after), /SECRET/);
    assert.doesNotMatch(s.stderr(), /SECRET/);
    assert.equal(JSON.parse(fs.readFileSync(s.configPath, "utf-8")).apiKey, KEY);
    if (process.platform !== "win32") {
      assert.equal(fs.statSync(s.configPath).mode & 0o777, 0o600);
    }
    assert.deepEqual(s.api.state.acks, [{ delivery_id: "d1" }]);
  } finally {
    await s.close();
  }
});

test("collects an approved key even if no tool is called again", async () => {
  const s = await session();
  try {
    await s.usage();
    s.api.state.status = "approved";
    for (let i = 0; i < 50 && !s.api.state.acks.length; i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(s.api.state.acks.length, 1);
    assert.ok(fs.existsSync(s.configPath));
  } finally {
    await s.close();
  }
});

test("denied and expired requests lead to a new link", async () => {
  const s = await session();
  try {
    await s.usage();
    s.api.state.status = "denied";
    assert.match(text(await s.usage()), /denied/);
    s.api.state.status = "pending";
    assert.match(text(await s.usage()), /CODE-0002/);
    s.api.state.status = "expired";
    assert.match(text(await s.usage()), /CODE-0003/);
  } finally {
    await s.close();
  }
});

test("a rate limited signup gives a short fallback with a tagged signup link", async () => {
  const s = await session();
  try {
    s.api.state.signupStatus = 429;
    const t = text(await s.usage());
    assert.match(t, /too many sign-in requests/);
    assert.match(t, /alterlab\.io\/signup\?utm_source=mcp&utm_medium=sdk/);
  } finally {
    await s.close();
  }
});

test("an install-snippet placeholder key counts as no key", async () => {
  const s = await session({ ALTERLAB_API_KEY: "YOUR_API_KEY" });
  try {
    assert.match(text(await s.usage()), /CODE-0001/);
  } finally {
    await s.close();
  }
});
