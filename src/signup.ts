/**
 * Browser-approval sign-in (AlterLab agent signup, /api/v1/agent/signup).
 *
 * The server asks for a key, the human approves one link in a browser (signing
 * in or creating an account on the way), and a poll returns the key once. The
 * key is stored in ~/.alterlab/config.json and is never written to tool output,
 * stdout or stderr.
 */
import {
  type Config,
  loadConfig,
  loadConfigFromFile,
  saveConfigToFile,
} from "./config.js";
import { SIGNUP_URL, withUtm } from "./links.js";

import { VERSION } from "./client.js";
const REQUEST_TIMEOUT_MS = 15_000;

export interface PendingSignup {
  signupId: string;
  url: string;
  userCode: string;
  intervalMs: number;
  /** Local time (ms) at which the approval link stops working. */
  expiresAt: number;
}

export type PollState = "pending" | "approved" | "denied" | "expired";

export class SignupError extends Error {
  constructor(public readonly status?: number) {
    super(status ? `HTTP ${status}` : "network error");
  }
}

async function call(
  apiUrl: string,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "User-Agent": `alterlab-mcp-server/${VERSION}`,
        "X-AlterLab-Source": `mcp-server/${VERSION}`,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new SignupError();
  }
  if (!response.ok) throw new SignupError(response.status);
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    throw new SignupError(response.status);
  }
}

/** Name shown to the human on the approval page (the API allows 2-60 characters). */
export function agentName(clientName?: string): string {
  const client = (clientName ?? "").replace(/[^A-Za-z0-9 ._-]/g, "").trim();
  return (client ? `AlterLab MCP (${client.slice(0, 40)})` : "AlterLab MCP").slice(0, 60);
}

export async function startSignup(apiUrl: string, clientName?: string): Promise<PendingSignup> {
  const data = await call(apiUrl, "POST", "/api/v1/agent/signup", {
    agent_name: agentName(clientName),
  });
  const link = data.verification_uri_complete ?? data.verification_url;
  if (
    typeof data.signup_id !== "string" ||
    typeof data.user_code !== "string" ||
    typeof link !== "string" ||
    !/^https?:\/\//.test(link)
  ) {
    throw new SignupError();
  }
  return {
    signupId: data.signup_id,
    url: withUtm(link),
    userCode: data.user_code,
    intervalMs: Math.max(1, Number(data.poll_interval) || 5) * 1000,
    expiresAt: Date.now() + (Number(data.expires_in) || 900) * 1000,
  };
}

/**
 * Poll once. On approval the key is stored, put into `config`, and the server's
 * redelivery copy is dropped. Network and 5xx/429 failures count as pending.
 */
export async function pollSignup(config: Config, pending: PendingSignup): Promise<PollState> {
  const path = `/api/v1/agent/signup/${encodeURIComponent(pending.signupId)}`;
  let data: Record<string, unknown>;
  try {
    data = await call(config.apiUrl, "GET", path);
  } catch {
    return Date.now() > pending.expiresAt + 60_000 ? "expired" : "pending";
  }
  if (data.status === "denied" || data.status === "expired") return data.status;
  if (data.status !== "approved") return "pending";
  // Approved without a key: it was already delivered and cannot be fetched again.
  if (typeof data.api_key !== "string" || !data.api_key) return "expired";

  config.apiKey = data.api_key;
  try {
    saveConfigToFile(data.api_key);
  } catch {
    process.stderr.write(
      "  Warning: could not save ~/.alterlab/config.json; the key lasts for this session only.\n",
    );
    return "approved";
  }
  if (typeof data.delivery_id === "string") {
    await call(config.apiUrl, "POST", `${path}/ack`, { delivery_id: data.delivery_id }).catch(
      () => undefined, // The server drops the copy by itself after a few minutes.
    );
  }
  return "approved";
}

function approvalMessage(pending: PendingSignup): string {
  const minutes = Math.max(1, Math.round((pending.expiresAt - Date.now()) / 60_000));
  return (
    "AlterLab is not connected yet, so this tool did not run.\n\n" +
    "Show the user this link and code. They sign in or create a free account and click Approve " +
    "if the page shows the same code (only if they started this request):\n\n" +
    `${pending.url}\n\n**Approval code: ${pending.userCode}**\n\n` +
    `The link works for about ${minutes} min. After they approve, call this tool again; ` +
    "no restart or key pasting is needed."
  );
}

function unavailableMessage(error: unknown): string {
  const reason =
    error instanceof SignupError && error.status === 429
      ? "too many sign-in requests from here; try again later"
      : "the sign-in service could not be reached; try again shortly";
  return (
    `AlterLab is not connected, and no approval link could be created (${reason}).\n\n` +
    `Alternative: create a key at ${SIGNUP_URL} and set ALTERLAB_API_KEY in the MCP client config.`
  );
}

/** Holds a server that started without a key until one arrives. */
export class KeyGate {
  private pending?: PendingSignup;
  private starting?: Promise<string | null>;
  private polling?: Promise<PollState>;

  constructor(private readonly config: Config) {}

  /** Null when a key is available; otherwise the text to return from the tool. */
  require(clientName?: string): Promise<string | null> {
    if (this.config.apiKey) return Promise.resolve(null);
    // Parallel tool calls share one signup request.
    this.starting ??= this.advance(clientName).finally(() => {
      this.starting = undefined;
    });
    return this.starting;
  }

  private async advance(clientName?: string): Promise<string | null> {
    // A key may have been added since startup (`--setup` in a terminal).
    const stored = loadConfig() ?? loadConfigFromFile();
    if (stored) {
      this.config.apiKey = stored.apiKey;
      this.pending = undefined;
      return null;
    }

    if (this.pending) {
      const pending = this.pending;
      const state = await this.poll(pending);
      if (this.config.apiKey) return null;
      if (state === "pending") return approvalMessage(pending);
      if (state === "denied") {
        return "The AlterLab sign-in request was denied. Call the tool again for a new link.";
      }
    }

    try {
      this.pending = await startSignup(this.config.apiUrl, clientName);
    } catch (error) {
      return unavailableMessage(error);
    }
    this.watch(this.pending);
    return approvalMessage(this.pending);
  }

  private poll(pending: PendingSignup): Promise<PollState> {
    this.polling ??= pollSignup(this.config, pending)
      .then((state) => {
        if (state !== "pending" && this.pending === pending) this.pending = undefined;
        return state;
      })
      .finally(() => {
        this.polling = undefined;
      });
    return this.polling;
  }

  /** Collect the key as soon as it is approved, even if no tool is called again. */
  private watch(pending: PendingSignup): void {
    setTimeout(async () => {
      if (this.pending !== pending || this.config.apiKey) return;
      await this.poll(pending);
      this.watch(pending);
    }, pending.intervalMs).unref();
  }
}
