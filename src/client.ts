import { type Config } from "./config.js";
import { type ApiError, computeRetryDelayMs, isTerminal429 } from "./errors.js";
import {
  type BalanceResponse,
  type BalanceWarning,
  type BatchRequest,
  type BatchResponse,
  type BatchStatusResponse,
  type BetaFeatureListResponse,
  type BetaFeatureMyResponse,
  type BetaFeatureToggleResponse,
  type CostEstimate,
  type CrawlCancelResponse,
  type CrawlRequest,
  type CrawlResponse,
  type CrawlStatusResponse,
  type ExtractRequest,
  type ExtractResponse,
  type MapRequest,
  type MapResponse,
  type SearchRequest,
  type SearchResponse,
  type Session,
  type SessionCreateRequest,
  type SessionCreateResponse,
  type SessionDetailResponse,
  type SessionListResponse,
  type SessionRefreshRequest,
  type SessionUpdateRequest,
  type SessionValidateResponse,
  type JobStatusResponse,
  type UnifiedScrapeRequest,
  type UnifiedScrapeResponse,
  type UsageResponse,
} from "./types.js";

// Read version from package.json at build time is complex with ESM,
// so we hardcode it and keep in sync with package.json.
export const VERSION = "1.13.42";
const MAX_RETRIES = 2;
/** Total time spent sleeping between retries never exceeds this. */
const MAX_TOTAL_RETRY_WAIT_MS = 30_000;
/** Default client-side request timeout; scrape calls extend it by their own `timeout`. */
const DEFAULT_REQUEST_TIMEOUT_MS = 120_000;

export class AlterLabClient {
  /** Read on every request: the key can arrive after startup (see signup.ts). */
  private config: Config;
  private apiUrl: string;
  private userAgent: string;
  private sourceHeader: string;

  /**
   * Stores the most recent balance warning parsed from response headers.
   * Updated after every successful API call. Null when no warning headers
   * were present in the last response, or before the first call.
   */
  private _lastBalanceWarning: BalanceWarning | null = null;

  constructor(config: Config) {
    this.config = config;
    this.apiUrl = config.apiUrl;
    this.userAgent = `alterlab-mcp-server/${VERSION}`;
    this.sourceHeader = `mcp-server/${VERSION}`;
  }

  /**
   * Returns the balance warning from the most recent API response, or null
   * if no warning headers were present. Tool handlers call this after each
   * API request to append a proactive warning when balance is low.
   */
  getLastBalanceWarning(): BalanceWarning | null {
    return this._lastBalanceWarning;
  }

  /**
   * Parse X-AlterLab-Balance and X-AlterLab-Balance-Warning headers from an
   * HTTP response and store the result. Both headers must be present and the
   * warning level must be 'low', 'critical', or 'exhausted' — otherwise the
   * stored warning is cleared to null (healthy balance = no warning).
   */
  private parseBalanceWarningHeaders(response: Response): void {
    const balanceHeader = response.headers.get("X-AlterLab-Balance");
    const warningHeader = response.headers.get("X-AlterLab-Balance-Warning");

    if (!balanceHeader || !warningHeader) {
      this._lastBalanceWarning = null;
      return;
    }

    const level = warningHeader.trim().toLowerCase();
    if (level !== "low" && level !== "critical" && level !== "exhausted") {
      // Healthy balance or unknown level — clear warning
      this._lastBalanceWarning = null;
      return;
    }

    // Parse the dollar amount from the balance header (e.g. '$0.42')
    const balanceStr = balanceHeader.trim();
    const parsed = parseFloat(balanceStr.replace(/[^0-9.]/g, ""));
    const balance_usd = isNaN(parsed) ? null : parsed;

    this._lastBalanceWarning = {
      level: level as BalanceWarning["level"],
      balance: balanceStr,
      balance_usd,
    };
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    retryCount = 0,
    waitedMs = 0,
  ): Promise<T> {
    const url = `${this.apiUrl}${path}`;
    const headers: Record<string, string> = {
      "X-API-Key": this.config.apiKey,
      "User-Agent": this.userAgent,
      "X-AlterLab-Source": this.sourceHeader,
      "Content-Type": "application/json",
    };

    const bodyTimeoutS =
      body && typeof body === "object" && typeof (body as { timeout?: unknown }).timeout === "number"
        ? (body as { timeout: number }).timeout
        : 0;
    const timeoutMs = Math.max(DEFAULT_REQUEST_TIMEOUT_MS, bodyTimeoutS * 1000 + 15_000);

    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });

    // Retry transient errors (429, 503) - NOT 504 (credits may be consumed).
    // Terminal 429s (spend limit, repeat-failure backoff) cannot succeed on retry.
    if ((response.status === 429 || response.status === 503) && retryCount < MAX_RETRIES) {
      const errorBody = await response
        .clone()
        .json()
        .catch(() => undefined);
      if (!(response.status === 429 && isTerminal429(errorBody))) {
        const delay = computeRetryDelayMs(response.headers.get("Retry-After"), retryCount);
        if (waitedMs + delay <= MAX_TOTAL_RETRY_WAIT_MS) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          return this.request<T>(method, path, body, retryCount + 1, waitedMs + delay);
        }
      }
    }

    if (!response.ok) {
      // Still parse balance warning headers on error responses - the server may
      // send them even on 402/4xx to alert about the balance state.
      this.parseBalanceWarningHeaders(response);

      let errorBody: unknown;
      let detail: string | undefined;
      try {
        errorBody = await response.json();
        const eb = errorBody as { detail?: unknown };
        detail =
          typeof eb?.detail === "string"
            ? eb.detail
            : JSON.stringify(eb?.detail || errorBody);
      } catch {
        detail = response.statusText;
      }
      const apiError: ApiError = {
        status: response.status,
        detail,
        body: errorBody,
        requestId: response.headers.get("X-Request-ID") ?? undefined,
        retryAfter: response.headers.get("Retry-After") ?? undefined,
      };
      throw apiError;
    }

    // Parse balance warning headers from successful responses
    this.parseBalanceWarningHeaders(response);

    return (await response.json()) as T;
  }

  async scrape(params: UnifiedScrapeRequest): Promise<UnifiedScrapeResponse> {
    return this.request<UnifiedScrapeResponse>(
      "POST",
      "/api/v1/scrape",
      // Without this the API sends MCP callers a compact body that drops
      // screenshot_url, pdf_url, title, extraction and truncation details.
      { response: "full", ...params },
    );
  }

  async getJob(jobId: string): Promise<JobStatusResponse> {
    return this.request<JobStatusResponse>(
      "GET",
      `/api/v1/jobs/${encodeURIComponent(jobId)}`,
    );
  }

  async estimate(params: UnifiedScrapeRequest): Promise<CostEstimate> {
    return this.request<CostEstimate>(
      "POST",
      "/api/v1/scrape/estimate",
      params,
    );
  }

  async getBalance(): Promise<BalanceResponse> {
    return this.request<BalanceResponse>("GET", "/api/v1/billing/balance");
  }

  async getUsage(): Promise<UsageResponse> {
    return this.request<UsageResponse>("GET", "/api/v1/usage");
  }

  async listSessions(): Promise<SessionListResponse> {
    return this.request<SessionListResponse>("GET", "/api/v1/sessions");
  }

  async createSession(
    params: SessionCreateRequest,
  ): Promise<SessionCreateResponse> {
    return this.request<SessionCreateResponse>(
      "POST",
      "/api/v1/sessions",
      params,
    );
  }

  async validateSession(sessionId: string): Promise<SessionValidateResponse> {
    return this.request<SessionValidateResponse>(
      "POST",
      `/api/v1/sessions/${sessionId}/validate`,
    );
  }

  async getSession(sessionId: string): Promise<SessionDetailResponse> {
    return this.request<SessionDetailResponse>(
      "GET",
      `/api/v1/sessions/${sessionId}`,
    );
  }

  async updateSession(
    sessionId: string,
    params: SessionUpdateRequest,
  ): Promise<SessionDetailResponse> {
    return this.request<SessionDetailResponse>(
      "PATCH",
      `/api/v1/sessions/${sessionId}`,
      params,
    );
  }

  async refreshSession(
    sessionId: string,
    params: SessionRefreshRequest,
  ): Promise<SessionDetailResponse> {
    return this.request<SessionDetailResponse>(
      "POST",
      `/api/v1/sessions/${sessionId}/refresh`,
      params,
    );
  }

  async deleteSession(sessionId: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(
      "DELETE",
      `/api/v1/sessions/${sessionId}`,
    );
  }

  // ============================================================================
  // Crawl methods
  // ============================================================================

  async startCrawl(params: CrawlRequest): Promise<CrawlResponse> {
    return this.request<CrawlResponse>("POST", "/api/v1/crawl", params);
  }

  async getCrawlStatus(crawlId: string): Promise<CrawlStatusResponse> {
    return this.request<CrawlStatusResponse>("GET", `/api/v1/crawl/${crawlId}`);
  }

  async cancelCrawl(crawlId: string): Promise<CrawlCancelResponse> {
    return this.request<CrawlCancelResponse>(
      "DELETE",
      `/api/v1/crawl/${crawlId}`,
    );
  }

  // ============================================================================
  // Search method
  // ============================================================================

  async search(params: SearchRequest): Promise<SearchResponse> {
    return this.request<SearchResponse>("POST", "/api/v1/search", params);
  }

  // ============================================================================
  // Map method
  // ============================================================================

  async map(params: MapRequest): Promise<MapResponse> {
    return this.request<MapResponse>("POST", "/api/v1/map", params);
  }

  // ============================================================================
  // Extract method (standalone — bring your own content)
  // ============================================================================

  async extract(params: ExtractRequest): Promise<ExtractResponse> {
    return this.request<ExtractResponse>("POST", "/api/v1/extract", params);
  }

  // ============================================================================
  // Batch methods
  // ============================================================================

  async submitBatch(params: BatchRequest): Promise<BatchResponse> {
    return this.request<BatchResponse>("POST", "/api/v1/batch", params);
  }

  async getBatchStatus(batchId: string): Promise<BatchStatusResponse> {
    return this.request<BatchStatusResponse>("GET", `/api/v1/batch/${batchId}`);
  }

  // ============================================================================
  // Beta features methods
  // ============================================================================

  async listBetaFeatures(): Promise<BetaFeatureListResponse> {
    return this.request<BetaFeatureListResponse>(
      "GET",
      "/api/v1/beta-features",
    );
  }

  async listMyBetaFeatures(): Promise<BetaFeatureMyResponse> {
    return this.request<BetaFeatureMyResponse>(
      "GET",
      "/api/v1/beta-features/my",
    );
  }

  async enableBetaFeature(slug: string): Promise<BetaFeatureToggleResponse> {
    return this.request<BetaFeatureToggleResponse>(
      "POST",
      `/api/v1/beta-features/${slug}/enable`,
    );
  }

  async disableBetaFeature(slug: string): Promise<BetaFeatureToggleResponse> {
    return this.request<BetaFeatureToggleResponse>(
      "POST",
      `/api/v1/beta-features/${slug}/disable`,
    );
  }

  // ============================================================================
  // Screenshot fetch helper
  // ============================================================================

  async fetchScreenshotAsBase64(screenshotUrl: string): Promise<string> {
    // screenshot_url is a relative path like /downloads/screenshots/...
    const fullUrl = screenshotUrl.startsWith("http")
      ? screenshotUrl
      : `${this.apiUrl}${screenshotUrl}`;

    const response = await fetch(fullUrl, {
      headers: {
        "X-API-Key": this.config.apiKey,
        "User-Agent": this.userAgent,
        "X-AlterLab-Source": this.sourceHeader,
      },
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch screenshot: ${response.status} ${response.statusText}`,
      );
    }

    const buffer = await response.arrayBuffer();
    return Buffer.from(buffer).toString("base64");
  }
}
