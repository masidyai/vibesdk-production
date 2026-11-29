/**
 * Cloudflare for SaaS — Custom Hostnames client for Masidy.
 *
 * Automates the whole per-customer domain flow so nothing is done by hand:
 *   create -> poll validation -> tell the user what DNS to add -> delete.
 *
 * Requires an API token with:
 *   Zone -> SSL and Certificates -> Edit   (on the masidy.dev zone)
 *   Zone -> Zone -> Read                   (optional, for zone lookups)
 */

export const ZONE_ID = "b4051fb6d4cbe461e460e4f417f6b5c5";
export const FALLBACK_ORIGIN = "service.masidy.dev";
const API = "https://api.cloudflare.com/client/v4";

export type HostnameStatus =
  | "pending"
  | "active"
  | "active_redeploying"
  | "moved"
  | "deleted"
  | "blocked"
  | "pending_deletion";

export interface ValidationRecord {
  status: string;
  txt_name: string;
  txt_value: string;
}

export interface CustomHostname {
  id: string;
  hostname: string;
  status: HostnameStatus | string;
  ssl: {
    id?: string;
    status: string;
    method: "http" | "txt" | "email" | "cname";
    type: "dv";
    wildcard?: boolean;
    validation_records?: ValidationRecord[];
    validation_errors?: { message: string }[];
  };
  ownership_verification?: { type: string; name: string; value: string };
  ownership_verification_http?: { http_url: string; http_body: string };
  custom_metadata?: Record<string, string>;
}

export interface CreateOptions {
  /** "http" is simplest. Use "txt" when the customer's DNS blocks HTTP validation. */
  method?: "http" | "txt" | "email";
  /** Attach your own user/tenant id so you can look hostnames up later. */
  metadata?: Record<string, string>;
}

export class CloudflareError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly codes: number[] = []
  ) {
    super(message);
    this.name = "CloudflareError";
  }
}

async function cf<T>(
  token: string,
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    result?: T;
    errors?: { code: number; message: string }[];
  };

  if (!res.ok || json.success === false) {
    const errors = json.errors ?? [];
    throw new CloudflareError(
      errors.map((e) => `${e.code}: ${e.message}`).join("; ") ||
        `Cloudflare API ${res.status}`,
      res.status,
      errors.map((e) => e.code)
    );
  }
  return json.result as T;
}

/** Create a custom hostname for a customer domain. */
export async function createCustomHostname(
  token: string,
  hostname: string,
  opts: CreateOptions = {}
): Promise<CustomHostname> {
  const clean = normalizeHostname(hostname);
  return cf<CustomHostname>(token, "POST", `/zones/${ZONE_ID}/custom_hostnames`, {
    hostname: clean,
    ssl: {
      method: opts.method ?? "http",
      type: "dv",
      settings: { min_tls_version: "1.2", http2: "on" },
    },
    ...(opts.metadata ? { custom_metadata: opts.metadata } : {}),
  });
}

/** Fetch one custom hostname by its Cloudflare id. */
export function getCustomHostname(token: string, id: string) {
  return cf<CustomHostname>(token, "GET", `/zones/${ZONE_ID}/custom_hostnames/${id}`);
}

/** Look up by the customer's hostname (used on webhook / page reload). */
export async function findCustomHostname(
  token: string,
  hostname: string
): Promise<CustomHostname | null> {
  const list = await cf<CustomHostname[]>(
    token,
    "GET",
    `/zones/${ZONE_ID}/custom_hostnames?hostname=${encodeURIComponent(
      normalizeHostname(hostname)
    )}`
  );
  return list[0] ?? null;
}

/**
 * Re-run validation. Use when a customer says "I added the CNAME" and the
 * status is still pending. Must resend the same ssl.method/type as the original.
 */
export async function refreshValidation(
  token: string,
  id: string,
  method: "http" | "txt" | "email" = "http"
) {
  return cf<CustomHostname>(
    token,
    "PATCH",
    `/zones/${ZONE_ID}/custom_hostnames/${id}`,
    { ssl: { method, type: "dv" } }
  );
}

/** Remove a custom hostname (customer deleted their domain from your app). */
export async function deleteCustomHostname(token: string, id: string) {
  return cf<{ id: string }>(token, "DELETE", `/zones/${ZONE_ID}/custom_hostnames/${id}`);
}

/**
 * A hostname is only serving real traffic when BOTH the hostname and the
 * certificate are active. Checking only one is the most common bug.
 */
export function isLive(ch: CustomHostname): boolean {
  return ch.status === "active" && ch.ssl.status === "active";
}

export interface DnsInstructions {
  ready: boolean;
  records: { type: string; name: string; value: string; note: string }[];
}

/** Exactly what to show the customer in your UI. */
export function dnsInstructions(ch: CustomHostname): DnsInstructions {
  const records: DnsInstructions["records"] = [];

  if (ch.ssl.method === "txt" && ch.ssl.validation_records?.length) {
    for (const rec of ch.ssl.validation_records) {
      records.push({
        type: "TXT",
        name: rec.txt_name,
        value: rec.txt_value,
        note: "Certificate validation",
      });
    }
  }

  if (ch.ownership_verification) {
    records.push({
      type: "TXT",
      name: ch.ownership_verification.name,
      value: ch.ownership_verification.value,
      note: "Domain ownership verification",
    });
  }

  records.push({
    type: "CNAME",
    name: ch.hostname,
    value: FALLBACK_ORIGIN,
    note: "Routes traffic to Masidy",
  });

  return { ready: isLive(ch), records };
}

/** Strip protocol, path, trailing dot, and lowercase. */
export function normalizeHostname(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
}

/** Reject hostnames that can never be valid custom hostnames. */
export function validateHostname(input: string): { ok: true; hostname: string } | { ok: false; reason: string } {
  const hostname = normalizeHostname(input);
  if (!hostname) return { ok: false, reason: "Enter a domain." };
  if (hostname.startsWith("*.")) {
    return { ok: false, reason: "Wildcard domains require an Enterprise plan." };
  }
  if (hostname === "masidy.dev" || hostname.endsWith(".masidy.dev")) {
    return { ok: false, reason: "That domain is already hosted by Masidy." };
  }
  if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(hostname)) {
    return { ok: false, reason: "That doesn't look like a valid domain." };
  }
  return { ok: true, hostname };
}
