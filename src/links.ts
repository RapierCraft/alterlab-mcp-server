// Links shown to users by the running server. All are tagged so we can tell
// that the visit came from this MCP server.
const UTM = "utm_source=mcp&utm_medium=sdk";

export const SIGNUP_URL = `https://alterlab.io/signup?${UTM}`;
export const API_KEYS_URL = `https://alterlab.io/dashboard/api-keys?${UTM}`;
export const BILLING_URL = `https://alterlab.io/dashboard/billing?${UTM}`;

/** Add the tracking parameters to a link the API returned, keeping its own query. */
export function withUtm(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set("utm_source", "mcp");
  parsed.searchParams.set("utm_medium", "sdk");
  return parsed.toString();
}
