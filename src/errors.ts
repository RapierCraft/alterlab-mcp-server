import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { API_KEYS_URL, BILLING_URL } from "./links.js";

export interface ApiError {
  status: number;
  detail?: string;
  url?: string;
  /** Parsed JSON error body, when the response had one. */
  body?: unknown;
  /** X-Request-ID response header (or body request_id). */
  requestId?: string;
  /** Raw Retry-After response header. */
  retryAfter?: string;
}

/** Structured view of an API error body (envelope from AlterLab #40689 plus legacy shapes). */
export interface ParsedErrorBody {
  message?: string;
  code?: string;
  fieldErrors: string[];
  nextAction?: string;
  hint?: string;
  suggestion?: string;
  protectionType?: string;
  tierFailures?: string;
  requestId?: string;
  scope?: string;
  limit?: string;
  retryAfterSeconds?: number;
}

const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v : typeof v === "number" ? String(v) : undefined;
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function describeNextAction(v: unknown): string | undefined {
  if (typeof v === "string") return v.trim() || undefined;
  if (!isObj(v)) return undefined;
  const parts: string[] = [];
  const type = str(v.type) ?? str(v.reason_class) ?? str(v.reason);
  if (type) parts.push(type);
  for (const k of ["message", "guidance", "description"]) {
    const m = str(v[k]);
    if (m) parts.push(m);
  }
  if (isObj(v.params) && Object.keys(v.params).length > 0) {
    parts.push(`params ${JSON.stringify(v.params)}`);
  }
  if (typeof v.retryable === "boolean") parts.push(`retryable: ${v.retryable}`);
  const retry = v.retry_after_s ?? v.retry_after_seconds;
  if (typeof retry === "number") parts.push(`retry after ${retry}s`);
  const docs = str(v.docs) ?? str(v.docs_url);
  if (docs) parts.push(docs);
  return parts.length ? parts.join(" - ") : JSON.stringify(v);
}

function fieldLine(e: unknown): string | undefined {
  if (typeof e === "string") return e;
  if (!isObj(e)) return undefined;
  const msg = str(e.message) ?? str(e.msg) ?? str(e.detail);
  const loc = Array.isArray(e.loc)
    ? e.loc.filter((p) => p !== "body" && p !== "query").join(".")
    : (str(e.field) ?? str(e.path) ?? str(e.param));
  if (!msg) return undefined;
  return loc ? `${loc}: ${msg}` : msg;
}

/** Pull every actionable field out of an error body, tolerating all known shapes. */
export function parseErrorBody(body: unknown): ParsedErrorBody {
  const out: ParsedErrorBody = { fieldErrors: [] };
  if (!isObj(body)) return out;
  const detail = body.detail;
  const err = isObj(body.error) ? body.error : undefined;
  const detailObj = isObj(detail) ? detail : undefined;

  const lists: unknown[] = [];
  if (Array.isArray(body.errors)) lists.push(...body.errors);
  if (Array.isArray(detail)) lists.push(...detail);
  if (err && Array.isArray(err.errors)) lists.push(...err.errors);
  if (detailObj && Array.isArray(detailObj.errors)) lists.push(...detailObj.errors);
  for (const e of lists) {
    const line = fieldLine(e);
    if (line) out.fieldErrors.push(line);
  }

  for (const src of [err, detailObj, body]) {
    if (!src) continue;
    out.message ??= str(src.message);
    out.code ??=
      str(src.code) ?? str(src.error_code) ?? (typeof src.error === "string" ? src.error : undefined);
    out.nextAction ??= describeNextAction(src.next_action);
    out.hint ??= str(src.hint);
    out.suggestion ??= str(src.suggestion);
    out.protectionType ??= str(src.protection_type);
    out.requestId ??= str(src.request_id);
    out.scope ??= str(src.scope) ?? str(src.limit_type);
    out.limit ??= str(src.limit) ?? str(src.limit_value);
    if (out.retryAfterSeconds === undefined) {
      const r = src.retry_after_seconds ?? src.retry_after;
      if (typeof r === "number") out.retryAfterSeconds = r;
    }
    if (out.tierFailures === undefined && src.tier_failures != null) {
      out.tierFailures =
        typeof src.tier_failures === "string" ? src.tier_failures : JSON.stringify(src.tier_failures);
    }
  }
  if (!out.message && typeof detail === "string") out.message = detail;
  return out;
}

const BALANCE_CODES = new Set([
  "insufficient_balance",
  "insufficient_credits",
  "insufficient_funds",
  "balance_exhausted",
]);

/** Terminal 429s: retrying cannot succeed until a limit resets or the cause changes. */
const TERMINAL_429_CODES = new Set(["spend_limit_exceeded", "repeat_failure_backoff"]);

export function isTerminal429(body: unknown): boolean {
  const code = parseErrorBody(body).code;
  return code !== undefined && TERMINAL_429_CODES.has(code);
}

/**
 * Delay before a retry. Handles both Retry-After forms (delta-seconds and
 * HTTP-date), falls back to exponential backoff, and adds up to 25% jitter.
 */
export function computeRetryDelayMs(
  retryAfter: string | null | undefined,
  retryCount: number,
  now: number = Date.now(),
  random: () => number = Math.random,
): number {
  let base: number | undefined;
  const raw = retryAfter?.trim();
  if (raw) {
    if (/^\d+(\.\d+)?$/.test(raw)) {
      base = parseFloat(raw) * 1000;
    } else {
      const at = Date.parse(raw);
      if (!Number.isNaN(at)) base = Math.max(0, at - now);
    }
  }
  if (base === undefined) base = Math.min(1000 * 2 ** retryCount, 8000);
  return Math.round(base + base * 0.25 * random());
}

function guidance(p: ParsedErrorBody): string {
  const lines: string[] = [];
  if (p.fieldErrors.length) {
    lines.push("Field errors:\n" + p.fieldErrors.map((f) => `- ${f}`).join("\n"));
  }
  if (p.nextAction) lines.push(`Next action: ${p.nextAction}`);
  if (p.hint) lines.push(`Hint: ${p.hint}`);
  if (p.suggestion && p.suggestion !== p.hint) lines.push(`Suggestion: ${p.suggestion}`);
  if (p.protectionType) lines.push(`Protection detected: ${p.protectionType}`);
  if (p.tierFailures) lines.push(`Tier failures: ${p.tierFailures}`);
  return lines.join("\n");
}

function withTrailer(text: string, p: ParsedErrorBody, requestId?: string): string {
  const g = guidance(p);
  const rid = requestId ?? p.requestId;
  return text + (g ? `\n\n${g}` : "") + (rid ? `\n\nRequest ID: ${rid}` : "");
}

export function formatErrorResult(
  error: ApiError | Error,
  context?: { url?: string },
): CallToolResult {
  if (error instanceof Error) {
    // Network/timeout errors
    const url = context?.url ? ` for ${context.url}` : "";
    if (error.name === "AbortError" ||
      error.name === "TimeoutError" || error.message.includes("timeout")) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text:
              `Request timed out${url}.\n\n` +
              "Suggested actions:\n" +
              "- If a job id was returned (HTTP 202), poll it with `alterlab_get_job` instead of re-running the scrape (polling is free; re-running is billed again)\n" +
              "- If a job id was returned (HTTP 202), poll it with `alterlab_get_job` instead of re-running the scrape (polling is free; re-running is billed again)\n" +
              "- Increase the `timeout` parameter (max 300s)\n" +
              "- Try with `render_js: false` if JS rendering is enabled\n" +
              "- The page may be very slow to load; try again later",
          },
        ],
      };
    }
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Request failed${url}: ${error.message}`,
        },
      ],
    };
  }

  const url = error.url
    ? ` for ${error.url}`
    : context?.url
      ? ` for ${context.url}`
      : "";
  const parsed = parseErrorBody(error.body);
  const detail = parsed.message || error.detail || "Unknown error";
  const reply = (text: string): CallToolResult => ({
    isError: true,
    content: [{ type: "text", text: withTrailer(text, parsed, error.requestId) }],
  });

  switch (error.status) {
    case 400:
      return reply(
        `Bad request${url}: ${detail}\n\n` +
          "Check the parameters and try again. Common issues:\n" +
          "- Invalid URL format\n" +
          "- Unsupported mode for this URL type",
      );

    case 401:
      return reply(
        "Authentication failed: Invalid API key.\n\n" +
          "Check that ALTERLAB_API_KEY is set correctly, or remove it and delete " +
          "~/.alterlab/config.json to sign in by browser approval.\n" +
          `Get a new key at: ${API_KEYS_URL}`,
      );

    case 402: {
      if (parsed.code && BALANCE_CODES.has(parsed.code)) {
        return reply(
          `Insufficient balance${url}: ${detail}\n\n` +
            "Suggested actions:\n" +
            "- Use `alterlab_check_balance` to see your current balance\n" +
            `- Add funds at: ${BILLING_URL}\n` +
            "- Use `alterlab_estimate_cost` to check costs before scraping",
        );
      }
      if (parsed.code) {
        // Any other 402 code is not a balance problem (for example a
        // target-side block reported as 402): do not tell the agent to add funds.
        return reply(
          `Request failed${url} (HTTP 402, ${parsed.code}): ${detail}\n\n` +
            "This is not necessarily a balance problem. Follow the next action below; " +
            "use `alterlab_check_balance` only if the code says balance or credits.",
        );
      }
      return reply(
        `Payment required${url}: ${detail}\n\n` +
          "The response did not say whether this is a balance problem or a blocked target.\n" +
          "- Use `alterlab_check_balance` to rule out a balance shortfall\n" +
          "- If the balance is fine, retry with `render_js: true` or `use_proxy: true`",
      );
    }

    case 403:
      return reply(
        `Access denied${url}: ${detail}\n\n` +
          "The site blocked this request. This is a detection problem to work around, not a dead end. Suggested actions:\n" +
          "- Follow the next action above when one is given\n" +
          "- Try `render_js: true` - headless browser bypass (escalates to tier 4, $0.004/req)\n" +
          "- Try `use_proxy: true` - premium proxy rotation (+$0.0002/req)\n" +
          "- Try both together (`render_js: true, use_proxy: true`)\n" +
          "- Use `alterlab_estimate_cost` to preview cost before retrying",
      );

    case 422:
      return reply(`Validation error${url}: ${detail}`);

    case 429: {
      const bits: string[] = [];
      if (parsed.scope) bits.push(`scope: ${parsed.scope}`);
      if (parsed.limit) bits.push(`limit: ${parsed.limit}`);
      const retry =
        parsed.retryAfterSeconds ??
        (error.retryAfter && /^\d+$/.test(error.retryAfter.trim())
          ? Number(error.retryAfter)
          : undefined);
      if (retry !== undefined) bits.push(`retry after: ${retry}s`);
      const terminal = isTerminal429(error.body);
      return reply(
        `${terminal ? "Limit reached" : "Rate limited"}${url}${parsed.code ? ` (${parsed.code})` : ""}.\n\n` +
          (parsed.message ? `${parsed.message}\n` : "") +
          (bits.length ? `${bits.join(", ")}\n` : "") +
          (terminal
            ? "Retrying will not help until the limit resets or the cause changes; the request was not retried."
            : "Wait the indicated time before trying again. Transient limits are retried automatically (up to 30s total wait)."),
      );
    }

    case 504: {
      // The API returns credits_status and estimated_completion_s in the 504 body
      let creditsNote = "";
      let completionNote = "";
      const b = isObj(error.body) ? error.body : undefined;
      const d = b && isObj(b.detail) ? b.detail : b;
      let src: Record<string, unknown> | undefined = d;
      if (!src && error.detail) {
        try {
          const j = JSON.parse(error.detail);
          if (isObj(j)) src = j;
        } catch {
          // detail is plain text, not JSON - use default messaging
        }
      }
      if (src?.credits_status) creditsNote = `\nCredits: ${String(src.credits_status)}`;
      if (src?.estimated_completion_s) {
        completionNote = `\nEstimated completion: ~${String(src.estimated_completion_s)}s`;
      }
      return reply(
        `Gateway timeout${url}.\n\n` +
          "The scraping job may still be running on the server.\n" +
          "Do NOT retry immediately - credits may have been consumed.\n" +
          "Wait and check your balance before retrying." +
          creditsNote +
          completionNote,
      );
    }

    default:
      return reply(`API error (${error.status})${url}: ${detail}`);
  }
}
