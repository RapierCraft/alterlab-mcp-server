# Changelog

## [Unreleased]

### Changed

- The server now starts without an API key. Tool calls return a browser approval link; the key is picked up without restarting the client and stored in `~/.alterlab/config.json`.
- Terminal sign-in uses the same approval flow (the old `/auth/device` endpoints did not exist).

### Fixed

- Sign-up and dashboard links no longer point to `app.alterlab.io`, which does not resolve (#793).
- Removed the Smithery badge and install command (there is no listing).
- `alterlab_scrape` and `alterlab_batch_scrape` return the page content again: the API's compact agent response (no `billing`) was reported as an async job. The server now requests the full response, so `alterlab_screenshot` gets its `screenshot_url`.

## [1.13.42] - 2026-12-17

- Sync the shared tool definitions with AlterLab

## [1.13.41] - 2026-12-11

- Sync the shared tool definitions with AlterLab

## [1.13.40] - 2026-12-09

- npm package homepage points at alterlab.io instead of the GitHub README, so auto-ingested directory listings link to the product.

## [1.13.39] - 2026-12-07

- Sync the shared tool definitions with AlterLab

## [1.13.38] - 2026-12-07

- Errors: field-level validation messages, `next_action`, `hint`, `tier_failures`, `protection_type` and `request_id` now reach the agent; 402 separates balance from target blocks by code; removed the "cannot be scraped" copy.
- Retries: parse both Retry-After forms, add jitter, cap total wait at 30s, never retry terminal 429s (`spend_limit_exceeded`, `repeat_failure_backoff`); 429 text keeps scope, limit and retry-after.
- Requests now have a client-side timeout, and a timeout points at `alterlab_get_job` polling.

## [1.13.37] - 2026-12-05

- Sync the shared tool definitions with AlterLab

## [1.13.36] - 2026-12-03

- Docs: hosted remote MCP option (`https://mcp.alterlab.io/mcp`, OAuth) and per-tool examples for Claude Code, Cursor and VS Code.

## [1.13.35] - 2026-12-01

- Sync the shared tool definitions with AlterLab

## [1.13.34] - 2026-11-30

- Docs: Cursor and VS Code install badges, hosted brand mark in README.
- Registry: republish so the entry carries `websiteUrl`.

## [1.13.33] - 2026-11-24

- Sync the shared tool definitions with AlterLab

## [1.13.32] - 2026-11-23

- Sync the shared tool definitions with AlterLab

## [1.13.31] - 2026-11-21

- Sync the shared tool definitions with AlterLab

## [1.13.30] - 2026-11-18

- Sync the shared tool definitions with AlterLab

## [1.13.29] - 2026-11-16

- Sync the shared tool definitions with AlterLab

## [1.13.28] - 2026-11-16

- Sync the shared tool definitions with AlterLab

## [1.13.27] - 2026-11-15

- Sync the shared tool definitions with AlterLab

## [1.13.26] - 2026-11-13

- Sync the shared tool definitions with AlterLab

## [1.13.25] - 2026-11-12

- Sync the shared tool definitions with AlterLab

## [1.13.24] - 2026-11-12

- Sync the shared tool definitions with AlterLab

## [1.13.23] - 2026-11-12

- Sync the shared tool definitions with AlterLab

## [1.13.22] - 2026-11-11

- Sync the shared tool definitions with AlterLab

## [1.13.21] - 2026-11-11

- Sync the shared tool definitions with AlterLab

## [1.13.20] - 2026-11-11

- Sync the shared tool definitions with AlterLab

## [1.13.19] - 2026-11-11

- Sync the shared tool definitions with AlterLab

## [1.13.18] - 2026-11-10

- Sync the shared tool definitions with AlterLab

## [1.13.17] - 2026-11-10

- Sync the shared tool definitions with AlterLab

## [1.13.16] - 2026-11-10

- Sync the shared tool definitions with AlterLab

## [1.13.15] - 2026-11-10

- Sync the shared tool definitions with AlterLab

## [1.13.14] - 2026-11-10

- Sync the shared tool definitions with AlterLab

## [1.13.13] - 2026-11-10

- Sync the shared tool definitions with AlterLab

## [1.13.12] - 2026-11-10

- Sync the shared tool definitions with AlterLab

## [1.13.11] - 2026-11-09

- Sync the shared tool definitions with AlterLab

## [1.13.10] - 2026-11-09

- Sync the shared tool definitions with AlterLab

## [1.13.9] - 2026-11-09

- Sync the shared tool definitions with AlterLab

## [1.13.8] - 2026-11-08

- Sync the shared tool definitions with AlterLab

## [1.13.7] - 2026-11-08

- Sync the shared tool definitions with AlterLab

## [1.13.6] - 2026-11-08

- Sync the shared tool definitions with AlterLab

## [1.13.5] - 2026-11-08

- Sync the shared tool definitions with AlterLab

## [1.13.4] - 2026-11-08

- Sync the shared tool definitions with AlterLab

## [1.13.3] - 2026-11-07

- Sync the shared tool definitions with AlterLab

## [1.13.2] - 2026-11-07

- Sync the shared tool definitions with AlterLab

## [1.13.1] - 2026-11-07

- Sync the shared tool definitions with AlterLab

## [1.13.0] - 2026-11-07

- `alterlab_search` now defaults to unified search with content (engine `auto`, `scrape_results` true, concise agent preset, standard latency tier), matching the AlterLab API default since #39130.
- Opt out with `scrape_results: false` (unified result list only) or an explicit `engine` of duckduckgo, google, bing or yahoo (that engine's behaviour; content only when `scrape_results` is true).
- New `concise` and `mode` parameters; search request schema snapshot refreshed.

## [1.12.11] - 2026-11-06

- Sync the shared tool definitions with AlterLab

## [1.12.10] - 2026-11-05

- Sync the shared tool definitions with AlterLab

## [1.12.9] - 2026-11-04

- Sync the shared tool definitions with AlterLab

## [1.12.8] - 2026-11-04

- Sync the shared tool definitions with AlterLab

## [1.12.7] - 2026-11-04

- Sync the shared tool definitions with AlterLab

## [1.12.6] - 2026-11-04

- Sync the shared tool definitions with AlterLab

## [1.12.5] - 2026-11-04

- Sync the shared tool definitions with AlterLab

## [1.12.4] - 2026-11-04

- Sync the shared tool definitions with AlterLab

## [1.12.3] - 2026-11-04

- Sync the shared tool definitions with AlterLab

## [1.12.2] - 2026-11-04

- Sync the shared tool definitions with AlterLab

## [1.12.1] - 2026-11-04

- Sync the shared tool definitions with AlterLab

## [1.12.0] - 2026-11-03

- Register a title and MCP tool annotations (readOnlyHint, destructiveHint, idempotentHint, openWorldHint) on every tool; shared tools take them from the synced tool definitions

## [1.11.7] - 2026-11-03

- Sync the shared tool definitions with AlterLab

## [1.11.6] - 2026-11-03

- Sync the shared tool definitions with AlterLab

## [1.11.5] - 2026-11-03

- Sync the shared tool definitions with AlterLab

## [1.11.4] - 2026-11-03

- Sync the shared tool definitions with AlterLab

## [1.11.3] - 2026-11-03

- Sync the shared tool definitions with AlterLab

## [1.11.2] - 2026-11-03

- Sync the shared tool definitions with AlterLab

## [1.11.1] - 2026-11-03

- Sync the shared tool definitions with AlterLab

## 1.11.0

### Changed
- Tool descriptions for `alterlab_scrape`, `alterlab_extract`, `alterlab_screenshot`, `alterlab_crawl`, `alterlab_search`, `alterlab_map`, `alterlab_batch_scrape`, `alterlab_batch` and `alterlab_estimate_cost` now come from the platform's shared tool source (`src/shared/tool-definitions.json`), so the npm server, the hosted server at `mcp.alterlab.io` and the agent skill present the same tool-selection text. Tools without a shared entry keep their local description.

### Added
- `src/shared/tool-definitions.json`, the shared tool source synced from AlterLab.

## 1.10.0

### Added
- `server.json` now advertises the hosted Streamable HTTP endpoint (`https://mcp.alterlab.io/mcp`, OAuth) in `remotes`, so the Official MCP Registry entry lists it alongside the npm stdio package.
- Releases are cut automatically when the version changes on `main` (`release.yml`).

## 1.9.0

Consolidated tool schemas to parity with the current AlterLab API (#615). Supersedes the stale
`ecosystem-sync` PRs and `sync` issues (#385-#613).

### Added
- `alterlab_scrape`: `headers`, `extraction_template`, `sync_policy`, `wait_until`, `screenshot`, `enable_scroll`, `pdf_format`, `ocr_language`, `embeddings`, and the full `advanced` set as flat parameters: `generate_pdf`, `ocr`, `use_own_proxy`, `use_system_proxy`, `proxy_integration_id`, `wait_condition`, `include_iframes`, `flatten_shadow_dom`, `skip_tls_verification`, `section_filter`, `session_headers`, `sticky_session`, `sticky_session_ttl`, `actions`.
- `alterlab_batch`: batch-level `session_id`, `export`, `extraction_schema`, `extraction_prompt`, `extraction_provider`, `extraction_profile`; per URL `method`, `body`, `content_type`, `advanced` (full set), `location`, `cost_controls`, `extraction_prompt`, `extraction_provider`, `extraction_profile`, `extraction_template`, `include_raw_html`; `formats` now accepts `content` and `raw`.
- `alterlab_crawl`: `budget`, `priority`, `extraction`, `extraction_template`, `extraction_provider`, `change_tracking`, `webhook`, `storage`, `cache`, `cache_ttl`, `force_refresh`, `screenshot`, `delay`, `depth_strategy`; `extraction_profile` and `formats` enums widened.
- `alterlab_search`: `engine` (duckduckgo/google/bing); `formats` accepts `content`.
- `alterlab_create_session`: `consent`, `headers`, `expires_at`, `notes`, `auto_refresh_enabled`, `notify_before_expiry`, `notify_on_failure`, `organization_id`, `shared`; cookies may be cookie objects. `alterlab_update_session` gains the notification/auto-refresh flags.
- `alterlab_screenshot`: `timeout`, `use_proxy`, `proxy_country`, `session_id`, `cookies`, `location`. `alterlab_estimate_cost`: `method`, `use_own_proxy`, `screenshot`, `generate_pdf`, `ocr`, `render_js="auto"`.
- New tool `alterlab_get_job` and 202 handling: a scrape that outlives the synchronous window now reports its `job_id` instead of failing.
- `screenshot_url`, `pdf_url`, `ocr_results`, captured cookie names and `job_id` are shown in scrape output.
- Schema-parity test (`npm test`) against `spec/request-schemas.json`; refresh with `npm run update-spec-snapshot`.

### Fixed
- `alterlab_create_session` always failed with `CONSENT_REQUIRED`; the required `consent` field is now sent. `user_agent` (not accepted by the API) is removed; pass a User-Agent via `headers`.
- `alterlab_scrape` sent `session_id`, `cookies`, `prefer_cost`, `prefer_speed`, `fail_fast` and `template` at the top level where the API ignores them. They now go to `advanced.*`, `cost_controls.*` and `extraction_template`.
- `alterlab_get_usage` called a non-existent endpoint; it now uses `GET /api/v1/usage` and reports balance, credits used this period and tier.
- Sessions list/create no longer use a trailing slash (avoided a redirect).
- Crawl: removed `block_images` (not accepted by crawl `advanced`).
- Bounds aligned with the API: URL max length 2083, `include/exclude_patterns` max 50 items, `sitemap_path` max 500, `extract.content` max 500,000, `extraction_model` max 256, integer `timeout`/`cache_ttl`.
- Pricing text: tier prices (T1 $0.0002, T2 $0.0003, T3 $0.002, T3.5 $0.0025, T4 $0.004, T5 $0.02), add-ons, POST 1.5x, BYOP 20% discount, search $0.001 (duckduckgo) / $0.004 (google, bing). README tables corrected.
- Version strings in the client User-Agent and server banner now track package.json.

### Behaviour changes
- Optional scrape/crawl/estimate parameters are omitted when unset instead of being sent with local defaults (`render_js`, `use_proxy`, `scroll_to_load`, `remove_cookie_banners`, `block_images`, `max_response_bytes`, `scroll_count`), so API defaults apply.
