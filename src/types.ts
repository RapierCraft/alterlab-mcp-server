// ============================================================================
// API Request Types
// ============================================================================

export type ScrapeAction = { type: string; [key: string]: unknown };

export interface AdvancedOptions {
  render_js?: boolean | "auto";
  screenshot?: boolean;
  markdown?: boolean;
  generate_pdf?: boolean;
  ocr?: boolean;
  use_proxy?: boolean;
  use_own_proxy?: boolean;
  use_system_proxy?: boolean;
  proxy_integration_id?: string;
  proxy_country?: string;
  wait_condition?: string;
  remove_cookie_banners?: boolean;
  include_iframes?: boolean;
  flatten_shadow_dom?: boolean;
  skip_tls_verification?: boolean;
  block_images?: boolean;
  scroll_to_load?: boolean;
  scroll_count?: number;
  section_filter?: {
    min_content_blocks?: number;
    exclude_content_types?: string[];
    content_only?: boolean;
  };
  session_id?: string;
  cookies?: Record<string, string>;
  session_headers?: Record<string, string>;
  sticky_session?: string;
  sticky_session_ttl?: number;
  actions?: ScrapeAction[];
}

export interface LocationOptions {
  country?: string;
  language?: string;
}

export interface CostControls {
  force_tier?: "1" | "2" | "3" | "3.5" | "4";
  max_tier?: "1" | "2" | "3" | "3.5" | "4";
  max_credits?: number;
  prefer_cost?: boolean;
  prefer_speed?: boolean;
  fail_fast?: boolean;
  time_budget?: number;
}

export interface CrawlCostControls {
  max_credits?: number;
  max_tier?: "1" | "2" | "3" | "3.5" | "4";
  force_tier?: "1" | "2" | "3" | "3.5" | "4";
}

export type OutputFormat =
  | "text"
  | "json"
  | "json_v2"
  | "html"
  | "markdown"
  | "rag"
  | "content"
  | "raw";

export type ExtractionProfile =
  | "auto"
  | "product"
  | "article"
  | "job_posting"
  | "faq"
  | "recipe"
  | "event"
  | "ecommerce_homepage"
  | "directory_listing";

export interface EmbeddingsConfig {
  enabled?: boolean;
  model?: "text-embedding-3-small" | "text-embedding-3-large";
  chunk_size?: number;
  chunk_overlap?: number;
}

export interface UnifiedScrapeRequest {
  url: string;
  /** Response shape. The client asks for 'full'; the API defaults MCP callers to 'minimal'. */
  response?: "full" | "minimal";
  mode?: "auto" | "html" | "js" | "pdf" | "ocr";
  method?: "GET" | "POST";
  body?: string;
  content_type?:
    | "application/json"
    | "application/x-www-form-urlencoded"
    | "text/plain"
    | "application/graphql";
  headers?: Record<string, string>;
  sync?: boolean;
  sync_policy?: "auto" | "wait_until_deadline";
  advanced?: AdvancedOptions;
  location?: LocationOptions;
  cost_controls?: CostControls;
  cache?: boolean;
  cache_ttl?: number;
  force_refresh?: boolean;
  include_raw_html?: boolean;
  timeout?: number;
  max_response_bytes?: number;
  formats?: OutputFormat[];
  extraction_schema?: Record<string, unknown>;
  extraction_prompt?: string;
  extraction_provider?: "openai" | "anthropic" | "openrouter" | "groq";
  extraction_model?: string;
  extraction_profile?: ExtractionProfile;
  extraction_template?: ExtractionProfile;
  evidence?: boolean;
  promote_schema_org?: boolean;
  filter_content?: boolean;
  wait_for?: string;
  screenshot?: boolean;
  wait_until?: string;
  enable_scroll?: boolean;
  pdf_format?: string;
  ocr_language?: string;
  embeddings?: EmbeddingsConfig;
}

// ============================================================================
// Crawl Types
// ============================================================================

export interface CrawlAdvancedOptions {
  render_js?: boolean | "auto";
  screenshot?: boolean;
  use_proxy?: boolean;
  wait_for?: string;
  timeout?: number;
  delay?: number;
  depth_strategy?: "eager" | "sequential";
}

export interface CrawlRequest {
  url: string;
  max_pages?: number;
  max_depth?: number;
  include_patterns?: string[];
  exclude_patterns?: string[];
  sitemap?: "include" | "skip" | "only";
  sitemap_path?: string;
  budget?: Record<string, number>;
  priority?: {
    keywords?: string[];
    boost_patterns?: string[];
    demote_patterns?: string[];
  };
  max_concurrency?: number;
  headers?: Record<string, string>;
  formats?: Exclude<OutputFormat, "raw">[];
  extraction?: "auto";
  extraction_schema?: Record<string, unknown>;
  extraction_profile?: ExtractionProfile;
  extraction_template?: ExtractionProfile;
  extraction_provider?: "openai" | "anthropic" | "openrouter" | "groq";
  extraction_model?: string;
  respect_robots?: boolean;
  include_subdomains?: boolean;
  change_tracking?: {
    enabled?: boolean;
    tracking_id?: string;
    mode?: "content" | "structured";
    include_diff?: boolean;
  };
  webhook_url?: string;
  webhook?: {
    url: string;
    events?: string[];
    secret?: string;
    headers?: Record<string, string>;
    metadata?: Record<string, unknown>;
  };
  advanced?: CrawlAdvancedOptions;
  cost_controls?: CrawlCostControls;
  storage?: "redis" | "s3" | "r2";
  cache?: boolean;
  cache_ttl?: number;
  force_refresh?: boolean;
}

export interface CrawlResponse {
  crawl_id: string;
  status: string;
  url: string;
  created_at?: string;
}

export interface CrawlStatusResponse {
  crawl_id: string;
  status: string;
  url: string;
  pages_scraped?: number;
  pages_total?: number;
  credits_used?: number;
  results?: Record<string, unknown>[];
  error?: string;
}

export interface CrawlCancelResponse {
  crawl_id: string;
  status: string;
  pages_scraped?: number;
  credits_refunded?: number;
}

// ============================================================================
// Search Types
// ============================================================================

export interface SearchRequest {
  query: string;
  engine?: "auto" | "duckduckgo" | "google" | "bing" | "yahoo";
  domain?: string;
  num_results?: number;
  page?: number;
  country?: string;
  language?: string;
  time_range?: "hour" | "day" | "week" | "month" | "year";
  safe_search?: boolean;
  scrape_results?: boolean;
  formats?: Exclude<OutputFormat, "raw">[];
  extraction_schema?: Record<string, unknown>;
  /** Concise agent preset for result content (unified search). */
  preset?: "agent";
  /** Latency tier for result content. */
  mode?: "fast" | "standard" | "deep";
}

export interface SearchResponse {
  search_id: string;
  query: string;
  results_requested: number;
  results_count: number;
  credits_used: number;
  results: Record<string, unknown>[];
  cost_breakdown?: Record<string, unknown>;
  featured_snippet?: Record<string, unknown>;
  knowledge_panel?: Record<string, unknown>;
  people_also_ask?: Record<string, unknown>[];
}

// ============================================================================
// Map Types
// ============================================================================

export interface MapRequest {
  url: string;
  max_pages?: number;
  max_depth?: number;
  include_patterns?: string[];
  exclude_patterns?: string[];
  search?: string;
  sitemap?: "skip" | "include" | "only";
  sitemap_path?: string;
  include_metadata?: boolean;
  include_subdomains?: boolean;
  respect_robots?: boolean;
}

export interface MapResponse {
  map_id: string;
  total_urls: number;
  urls: Record<string, unknown>[];
  sitemap_found: boolean;
  robots_txt?: Record<string, unknown>;
  credits_used: number;
}

// ============================================================================
// Extract Types
// ============================================================================

export interface ExtractRequest {
  content: string;
  content_type?: "html" | "text" | "markdown";
  extraction_schema?: Record<string, unknown>;
  extraction_profile?:
    | "auto"
    | "product"
    | "article"
    | "job_posting"
    | "faq"
    | "recipe"
    | "event"
    | "ecommerce_homepage"
    | "directory_listing";
  extraction_template?:
    | "auto"
    | "product"
    | "article"
    | "job_posting"
    | "faq"
    | "recipe"
    | "event"
    | "ecommerce_homepage"
    | "directory_listing";
  extraction_prompt?: string;
  extraction_model?: string;
  extraction_provider?: "openai" | "anthropic" | "openrouter" | "groq";
  formats?: (
    | "text"
    | "json"
    | "json_v2"
    | "html"
    | "markdown"
    | "rag"
    | "content"
    | "raw"
  )[];
  source_url?: string;
  evidence?: boolean;
  cache?: "auto" | "skip" | "only";
  cache_ttl?: number;
}

/**
 * Per-call extraction transparency metadata returned in POST /v1/extract responses.
 *
 * Provides full context about how the extraction was performed: which LLM provider
 * and model were used, token counts, AlterLab's invocation fee, latency, and whether
 * a cached result was served. Token counts are null when no LLM was invoked.
 */
export interface ExtractionMetadata {
  /** Extraction mode: 'byok' when BYOK key was used, 'algorithmic' otherwise. */
  mode: string;
  /** LLM provider used (openai, anthropic, openrouter, groq), or null if no LLM ran. */
  provider?: string | null;
  /** LLM model ID used for extraction, or null if no LLM ran. */
  model?: string | null;
  /** Prompt token count reported by the provider, or null if unavailable. */
  input_tokens?: number | null;
  /** Completion token count reported by the provider, or null if unavailable. */
  output_tokens?: number | null;
  /** AlterLab invocation fee charged in microcents (net of any refunds). */
  cost_microcents: number;
  /** Whether a cached extraction result was served. */
  cached: boolean;
  /** End-to-end extraction latency in milliseconds. */
  latency_ms: number;
}

export interface ExtractResponse {
  extract_id: string;
  formats: Record<string, unknown>;
  credits_used: number;
  model_used?: string;
  extraction_method: string;
  /** Extraction profile applied (if any). */
  extraction_profile?: string;
  content_size_chars: number;
  /**
   * Full extraction context including provider, model, token usage,
   * invocation cost, latency, and cache status. Populated on every call.
   */
  extraction_metadata?: ExtractionMetadata;
  /**
   * True when the LLM extraction result was served from Redis cache.
   * When true, no LLM call was made and the BYOK invocation fee was not charged.
   */
  cache_hit?: boolean;
}

// ============================================================================
// Batch Types
// ============================================================================

export interface BatchItemRequest {
  url: string;
  mode?: "auto" | "html" | "js" | "pdf" | "ocr";
  method?: "GET" | "POST";
  body?: string;
  content_type?:
    | "application/json"
    | "application/x-www-form-urlencoded"
    | "text/plain"
    | "application/graphql";
  advanced?: AdvancedOptions;
  location?: LocationOptions;
  cost_controls?: CostControls;
  formats?: OutputFormat[];
  extraction_schema?: Record<string, unknown>;
  extraction_prompt?: string;
  extraction_provider?: "openai" | "anthropic" | "openrouter" | "groq";
  extraction_profile?: ExtractionProfile;
  extraction_template?: ExtractionProfile;
  cache?: boolean;
  include_raw_html?: boolean;
  timeout?: number;
  wait_for?: string;
}

export interface BatchRequest {
  urls: BatchItemRequest[];
  session_id?: string;
  webhook_url?: string;
  export?: {
    integration_id: string;
    prefix?: string;
    format?: "jsonl" | "csv" | "json";
  };
  extraction_schema?: Record<string, unknown>;
  extraction_prompt?: string;
  extraction_provider?: "openai" | "anthropic" | "openrouter" | "groq";
  extraction_profile?:
    | "auto"
    | "product"
    | "article"
    | "job_posting"
    | "faq"
    | "recipe"
    | "event";
}

export interface BatchResponse {
  batch_id: string;
  status: string;
  total_urls: number;
  estimated_credits: number;
  job_ids?: string[];
}

export interface BatchStatusResponse {
  batch_id: string;
  status: string;
  total_urls: number;
  completed?: number;
  failed?: number;
  credits_used?: number;
  items?: Record<string, unknown>[];
}

// ============================================================================
// Session Types
// ============================================================================

export interface Session {
  id: string;
  name: string;
  domain: string;
  status: "active" | "expired" | "invalid";
  created_at: string;
  updated_at: string;
  last_used_at?: string;
  expires_at?: string;
  cookie_count: number;
}

export interface SessionListResponse {
  sessions: Session[];
  total: number;
}

export type SessionCookies =
  | Record<string, string>
  | Record<string, unknown>[];

export interface SessionCreateRequest {
  name: string;
  domain: string;
  cookies?: SessionCookies;
  headers?: Record<string, string>;
  consent: boolean;
  expires_at?: string;
  notes?: string;
  auto_refresh_enabled?: boolean;
  notify_before_expiry?: boolean;
  notify_on_failure?: boolean;
  organization_id?: string;
  shared?: boolean;
}

export interface SessionCreateResponse {
  id: string;
  name: string;
  domain: string;
  status: "active";
  created_at: string;
}

export interface SessionValidateResponse {
  id: string;
  name: string;
  domain: string;
  status: "active" | "expired" | "invalid";
  valid: boolean;
  reason?: string;
}

export interface SessionDetailResponse {
  id: string;
  name: string;
  domain: string;
  cookie_names: string[];
  header_names?: string[];
  status: string;
  expires_at?: string;
  last_validated_at?: string;
  consecutive_failures: number;
  last_used_at?: string;
  total_requests: number;
  successful_requests: number;
  success_rate: number;
  notes?: string;
  expiry_status?: string;
  created_at: string;
  updated_at: string;
}

export interface SessionUpdateRequest {
  name?: string;
  cookies?: SessionCookies;
  headers?: Record<string, string>;
  expires_at?: string;
  notes?: string;
  auto_refresh_enabled?: boolean;
  notify_before_expiry?: boolean;
  notify_on_failure?: boolean;
}

export interface SessionRefreshRequest {
  cookies?: SessionCookies;
  headers?: Record<string, string>;
}

// ============================================================================
// API Response Types
// ============================================================================

export interface ContentTruncationInfo {
  /** Always true when this object is present. */
  truncated: boolean;
  /** Number of bytes at which the content was cut before processing. */
  truncated_at_bytes: number;
  /** Original content size in bytes before truncation. */
  original_size_bytes: number;
  /**
   * Why truncation occurred:
   * - 'readability_input_cap': HTML exceeded 2 MB before Readability processing
   * - 'readability_output_cap': extracted text exceeded the output size cap
   * - 'response_body_cap': raw response body exceeded max_response_bytes limit
   */
  truncation_reason:
    | "readability_input_cap"
    | "readability_output_cap"
    | "response_body_cap";
}

export interface TierEscalationDetail {
  tier: string;
  result: "success" | "failed" | "skipped";
  credits: number;
  duration_ms?: number;
  error?: string;
}

export interface BillingDetails {
  total_credits: number;
  tier_used: string;
  escalations: TierEscalationDetail[];
  savings: number;
  optimization_suggestion?: string;
  byop_applied?: boolean;
  final_cost_microcents?: number;
}

export interface QualityWarning {
  code: string;
  reason: string;
  word_count: number;
  content_size_bytes: number;
}

export interface RedirectHop {
  url: string;
  status_code: number;
}

/**
 * Body of a 202 response to POST /api/v1/scrape: either an async job
 * (sync=false) or a sync request downgraded because it outlived the
 * synchronous wait window. Has no `billing` or `content`.
 */
export interface AsyncScrapeAccepted {
  job_id: string;
  poll_url?: string;
  sync_downgraded?: boolean;
  reason?: string;
  credits_status?: string;
  estimated_completion_s?: number;
  suggestion?: string;
  credits_note?: string;
  status?: string;
}

export interface UnifiedScrapeResponse {
  job_id?: string;
  url: string;
  final_url?: string;
  redirected?: boolean;
  redirect_chain?: RedirectHop[];
  status_code: number;
  content: string | Record<string, unknown>;
  title?: string;
  published_at?: string;
  author?: string;
  metadata?: Record<string, unknown>;
  headers: Record<string, string>;
  cached: boolean;
  response_time_ms: number;
  size_bytes: number;
  structured_content?: Record<string, unknown>[];
  raw_html?: string;
  screenshot_url?: string;
  pdf_url?: string;
  filtered_content?: Record<string, unknown>;
  extraction_result?: Record<string, unknown>;
  action_results?: Record<string, unknown>[];
  ocr_results?: Record<string, unknown>[];
  captured_cookies?: Record<string, unknown>;
  embeddings?: Record<string, unknown>;
  content_hash?: string;
  warning?: string;
  domain_warning?: string;
  domain_difficulty?: Record<string, unknown>;
  tier_cap_warning?: Record<string, unknown>;
  content_truncated?: ContentTruncationInfo;
  quality_warning?: QualityWarning;
  billing: BillingDetails;
  extraction_method?: string;
  version?: string;
  suggestions?: ScrapeSuggestion[];
}

/**
 * The compact 200 body the API gives agent callers (`response: "minimal"`,
 * the default for `X-AlterLab-Source: mcp-server`). It has no `billing`.
 */
export interface CompactScrapeResponse {
  url: string;
  status: number;
  content: string | Record<string, unknown> | null;
  cost: { credits: number | null; tier: string | null };
  warnings: (string | Record<string, unknown>)[];
  job_id?: string;
  suggestions?: ScrapeSuggestion[];
}

/** Recurring-use next step attached to some successful scrapes. */
export interface ScrapeSuggestion {
  reason: string;
  tool?: string | null;
  endpoint: string;
  create: Record<string, unknown>;
}

/** Body of GET /api/v1/jobs/{job_id} (untyped in the OpenAPI spec). */
export interface JobStatusResponse {
  job_id?: string;
  status: string;
  error?: unknown;
  result?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface CostEstimate {
  url: string;
  estimated_tier: string;
  estimated_credits: number;
  confidence: "low" | "medium" | "high";
  max_possible_credits: number;
  reasoning: string;
}

export interface BalanceResponse {
  balance_microcents: number;
  balance_display: string;
  total_deposited_cents: number;
  total_spent_cents: number;
}

/**
 * Balance warning data parsed from X-AlterLab-Balance and
 * X-AlterLab-Balance-Warning response headers.
 *
 * The backend sends these headers on every API response so the client can
 * surface proactive warnings to the user without requiring a dedicated
 * balance check call.
 */
export interface BalanceWarning {
  /** Balance level as reported by the header: 'low', 'critical', or 'exhausted'. */
  level: "low" | "critical" | "exhausted";
  /** Human-readable balance amount from X-AlterLab-Balance (e.g. '$0.42'). */
  balance: string;
  /** Raw balance in dollars parsed from the header, or null if unparseable. */
  balance_usd: number | null;
}

// ============================================================================
// Beta Features Types
// ============================================================================

export type BetaFeatureStatus = "hidden" | "beta" | "ga";

export interface BetaFeatureListItem {
  slug: string;
  name: string;
  description: string;
  status: BetaFeatureStatus;
  created_at: string;
  /** True if the current user has opted in to this feature. */
  enabled: boolean;
}

export interface BetaFeatureListResponse {
  features: BetaFeatureListItem[];
  total: number;
}

export interface BetaFeatureMyResponse {
  /** Sorted list of feature slugs accessible to the requesting user (GA + opted-in beta). */
  features: string[];
}

export interface BetaFeatureToggleResponse {
  feature_slug: string;
  enabled: boolean;
  message: string;
}

// ============================================================================
// Tier Info
// ============================================================================

export const TIER_NAMES: Record<string, string> = {
  "1": "curl",
  "2": "http",
  "3": "stealth",
  "3.5": "lightjs",
  "4": "browser",
  "5": "captcha",
};

export const TIER_PRICES: Record<string, string> = {
  "1": "$0.0002",
  "2": "$0.0003",
  "3": "$0.002",
  "3.5": "$0.0025",
  "4": "$0.004",
  "5": "$0.02",
};

// ============================================================================
// Auth / User Types
// ============================================================================

/**
 * Structured rate-limit tier information derived from an account's balance.
 * Matches the TierInfo Pydantic model in services/api/app/schemas/auth.py.
 * Returned as part of UserResponse to give API consumers a single place
 * to read their current rate-limit tier without a separate usage call.
 */
export interface TierInfo {
  /** Human-readable tier name, e.g. 'Free', 'Basic', 'Growth'. */
  name: string;
  /** Machine-readable tier identifier, e.g. 'free', 'basic', 'growth'. */
  slug: string;
  /** Maximum API requests per minute allowed at this tier. */
  requests_per_minute: number;
  /** Maximum number of concurrent scrape requests allowed at this tier. */
  concurrent_requests: number;
  /** Minimum account balance (USD) required to qualify for this tier. */
  min_balance_usd: number;
  /** Upper balance threshold (USD) for this tier. null means no upper limit. */
  max_balance_usd: number | null;
  /** Slug of the next higher tier, or null if already at the top tier. */
  next_tier_slug: string | null;
  /** Balance (USD) needed to reach the next tier, or null if at top tier. */
  next_tier_threshold_usd: number | null;
}

/**
 * Current authenticated user with balance-based tier info.
 * Matches the UserResponse Pydantic model in services/api/app/schemas/auth.py.
 * Returned by GET /api/v1/auth/me.
 */
export interface UserResponse {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  created_at: string;
  subscription_tier: string;
  credits_remaining: number;
  credits_total: number;
  welcome_shown: boolean;
  reduced_bonus: boolean;
  /** Structured rate-limit tier details for the current balance level. */
  tier_info?: TierInfo | null;
}

// ============================================================================
// Usage / Spending Types
// ============================================================================

export interface UsageDomainEntry {
  domain: string;
  credits_used: number;
  requests: number;
}

/**
 * Account usage returned by GET /api/v1/usage: balance, credits consumed in
 * the current billing period, tier and entitlement source.
 */
export interface UsageResponse {
  /** Current balance in microcents (1,000,000 microcents = $1). */
  balance_microcents: number;
  /** Deprecated duplicate of the balance in legacy credit units. */
  credits_available?: number;
  /** Credits consumed in the current billing period. */
  credits_used_month: number;
  /** Account tier name. */
  account_tier: string;
  /** "balance" or "enterprise_override". */
  entitlement_source: string;
  /** Start of the current usage period (ISO 8601). */
  period_start: string;
  /** End of the current usage period (ISO 8601). */
  period_end: string;
}
