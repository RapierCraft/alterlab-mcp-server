/**
 * Key resolution at startup.
 *
 *   1. ALTERLAB_API_KEY environment variable
 *   2. ~/.alterlab/config.json
 *   3. In a terminal: browser approval (see signup.ts), or paste a key
 *   4. Otherwise (an MCP client started us): no key; the server still starts and
 *      tool calls return the approval link
 *
 * All user-facing output goes to stderr — stdout is reserved for MCP protocol.
 */

import * as readline from "readline";
import { execFile } from "child_process";
import {
  type Config,
  getApiUrl,
  loadConfig,
  loadConfigFromFile,
  saveConfigToFile,
} from "./config.js";
import { API_KEYS_URL } from "./links.js";
import { pollSignup, startSignup, type PendingSignup } from "./signup.js";

// ---------------------------------------------------------------------------
// Browser launcher
// ---------------------------------------------------------------------------

function openBrowser(url: string): void {
  // Validate URL before passing to shell — accept only http(s) schemes to
  // prevent shell injection if the device server returns a malicious URL.
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    process.stderr.write(`  (Could not parse browser URL — copy and open manually)\n`);
    return;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    process.stderr.write(`  (Unexpected URL scheme '${parsed.protocol}' — skipping auto-open)\n`);
    return;
  }

  // Use execFile (not exec) to avoid shell interpretation of the URL.
  // The URL is passed as a standalone argument — no shell quoting needed.
  const platform = process.platform;
  let bin: string;
  if (platform === "win32") {
    bin = "cmd";
  } else if (platform === "darwin") {
    bin = "open";
  } else {
    bin = "xdg-open";
  }

  const args = platform === "win32" ? ["/c", "start", "", url] : [url];
  execFile(bin, args, () => {
    // Ignore errors — if the browser doesn't open, the user can copy the URL
  });
}

// ---------------------------------------------------------------------------
// Browser approval (terminal)
// ---------------------------------------------------------------------------

/** Returns true once the key is approved, stored and set on `config`. */
export async function runBrowserApproval(config: Config): Promise<boolean> {
  let pending: PendingSignup;
  try {
    pending = await startSignup(config.apiUrl, "terminal setup");
  } catch (err) {
    process.stderr.write(`  Browser sign-in unavailable (${String(err)})\n`);
    return false;
  }

  process.stderr.write(
    [
      "",
      "  ── AlterLab Authentication ─────────────────────────────",
      "  Open this link, sign in or create a free account, and approve:",
      `  ${pending.url}`,
      "",
      `  Approval code: ${pending.userCode}`,
      "  ──────────────────────────────────────────────────────────",
      "",
    ].join("\n"),
  );
  openBrowser(pending.url);

  process.stderr.write("  Waiting for approval");
  for (;;) {
    await new Promise((r) => setTimeout(r, pending.intervalMs));
    process.stderr.write(".");
    const state = await pollSignup(config, pending);
    if (state === "approved") {
      process.stderr.write(" ✓\n\n");
      return true;
    }
    if (state !== "pending") {
      process.stderr.write(`\n  Sign-in ${state}.\n`);
      return false;
    }
  }
}

// ---------------------------------------------------------------------------
// Manual paste fallback
// ---------------------------------------------------------------------------

function promptForApiKey(): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stderr, // write prompt to stderr
      terminal: false,
    });

    process.stderr.write(
      [
        "",
        "  ── AlterLab API Key Setup ─────────────────────────────",
        `  Get your API key at: ${API_KEYS_URL}`,
        "",
        "  Paste your API key: ",
      ].join("\n"),
    );

    rl.once("line", (line) => {
      rl.close();
      resolve(line.trim());
    });
  });
}

// ---------------------------------------------------------------------------
// Countdown with keypress detection
// ---------------------------------------------------------------------------

/**
 * Display a countdown on stderr and return true if the user presses a key
 * before the timeout expires, or false if the timeout expires with no input.
 *
 * Uses raw mode stdin so that a single keypress (no Enter required) is enough
 * to interrupt the countdown. stdin is always restored to non-raw mode inside
 * finish() before the promise resolves.
 *
 * Safe to call only when process.stdin.isTTY is true — setRawMode is not
 * available in non-TTY contexts and will throw otherwise.
 *
 * @param timeoutMs - Total countdown duration in milliseconds (default 5000)
 * @returns true if keypress detected before timeout, false if timeout expired
 */
async function waitForKeypressOrTimeout(timeoutMs = 5_000): Promise<boolean> {
  const TICK_MS = 100; // update interval for progress display
  const BAR_WIDTH = 10; // width of the progress bar in characters

  let keypressDetected = false;

  // Enable raw mode so we receive individual keypresses without Enter.
  // Guard with isTTY (caller must also check) and a try/catch in case the
  // terminal does not support raw mode (e.g., some CI pseudo-TTYs).
  let rawModeEnabled = false;
  try {
    process.stdin.setRawMode(true);
    rawModeEnabled = true;
  } catch {
    // setRawMode unavailable — fall through without keypress detection.
    // The countdown will still display and expire normally.
  }

  return new Promise<boolean>((resolve) => {
    let ticksDone = 0;
    let resolved = false;

    const finish = (pressed: boolean): void => {
      if (resolved) return;
      resolved = true;

      // Clear the countdown line from stderr
      process.stderr.write("\r\x1b[K");

      // Restore stdin before resolving
      try {
        if (rawModeEnabled) {
          process.stdin.setRawMode(false);
        }
        process.stdin.pause();
      } catch {
        // ignore cleanup errors
      }

      keypressDetected = pressed;
      resolve(pressed);
    };

    // Keypress handler — any key press interrupts the countdown
    const onData = (_chunk: Buffer): void => {
      finish(true);
    };

    if (rawModeEnabled) {
      process.stdin.resume();
      process.stdin.once("data", onData);
    }

    // Tick function — renders the countdown progress bar on stderr
    const tick = (): void => {
      if (resolved) return;

      ticksDone += 1;
      const elapsed = ticksDone * TICK_MS;
      const remaining = Math.max(0, timeoutMs - elapsed);
      const remainingSeconds = Math.ceil(remaining / 1_000);

      const filled = Math.round((elapsed / timeoutMs) * BAR_WIDTH);
      const empty = BAR_WIDTH - filled;
      const bar = "█".repeat(filled) + "░".repeat(empty);

      process.stderr.write(
        `\r  [${bar}] ${remainingSeconds}s — press any key to enter an existing key instead`,
      );

      if (elapsed >= timeoutMs) {
        if (rawModeEnabled) {
          process.stdin.removeListener("data", onData);
        }
        finish(false);
      } else {
        setTimeout(tick, TICK_MS);
      }
    };

    // Initial render before first tick
    const bar0 = "░".repeat(BAR_WIDTH);
    const secs0 = Math.ceil(timeoutMs / 1_000);
    process.stderr.write(
      `\r  [${bar0}] ${secs0}s — press any key to enter an existing key instead`,
    );

    setTimeout(tick, TICK_MS);
  });
}

// ---------------------------------------------------------------------------
// Main exported function
// ---------------------------------------------------------------------------

/** Placeholders copied from install snippets are treated as "no key". */
function isPlaceholder(key: string): boolean {
  return /^(your[_-]api[_-]key|sk_live_(\.\.\.|your_key(_here)?)|\$\{.*\})$/i.test(key.trim());
}

/**
 * Return the API key config. Without a key in a non-terminal (an MCP client
 * subprocess) `apiKey` is empty and tool calls handle sign-in (KeyGate).
 */
export async function ensureAuth(): Promise<Config> {
  const envConfig = loadConfig();
  if (envConfig && !isPlaceholder(envConfig.apiKey)) {
    return envConfig;
  }
  delete process.env.ALTERLAB_API_KEY;

  const fileConfig = loadConfigFromFile();
  if (fileConfig) {
    return fileConfig;
  }

  const config: Config = { apiKey: "", apiUrl: getApiUrl() };

  if (!process.stdin.isTTY) {
    process.stderr.write(
      "  No AlterLab API key yet: the first tool call returns a browser approval link.\n",
    );
    return config;
  }

  process.stderr.write(
    [
      "",
      "  ╔══════════════════════════════════════════════════════╗",
      "  ║  AlterLab MCP Server — First Run Setup              ║",
      "  ╚══════════════════════════════════════════════════════╝",
      "",
      "  No API key found. Let's get you authenticated.",
      "",
      "  → A browser will open to authenticate in 5 seconds...",
      "",
    ].join("\n"),
  );

  // 5-second countdown — lets the user choose manual paste instead
  const userPressedKey = await waitForKeypressOrTimeout(5_000);

  if (userPressedKey) {
    process.stderr.write("  (Switching to manual key entry)\n\n");
  } else if (await runBrowserApproval(config)) {
    process.stderr.write("  ✓ Signed in\n\n");
    return config;
  }

  config.apiKey = await promptForApiKey();
  if (!config.apiKey) {
    process.stderr.write("\n  Error: No API key provided. Exiting.\n\n");
    process.exit(1);
  }

  try {
    saveConfigToFile(config.apiKey);
    process.stderr.write("  ✓ API key saved to ~/.alterlab/config.json\n\n");
  } catch (err) {
    process.stderr.write(`  Warning: Could not save config file: ${String(err)}\n`);
  }

  return config;
}
