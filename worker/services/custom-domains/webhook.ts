/**
 * Webhook receiver for "SSL for SaaS Custom Hostnames" notifications.
 *
 * Cloudflare sends these to a destination you configure in
 * Notifications -> Webhooks. When you set a secret on that webhook, Cloudflare
 * includes it in the `cf-webhook-auth` header on every request. Reject anything
 * that is missing or mismatched.
 *
 * Docs: /cloudflare-for-platforms/cloudflare-for-saas/security/certificate-management/webhook-definitions/
 *
 * IMPORTANT: a webhook is a hint, not the source of truth. Always re-fetch the
 * custom hostname before you flip a domain to "live" in your database.
 */

import {
  getCustomHostname,
  isLive,
  type CustomHostname,
} from "./custom-domains";

export type EventType =
  | "ssl.custom_hostname_certificate.validation.succeeded"
  | "ssl.custom_hostname_certificate.validation.failed"
  | "ssl.custom_hostname_certificate.issuance.succeeded"
  | "ssl.custom_hostname_certificate.issuance.failed"
  | "ssl.custom_hostname_certificate.deployment.succeeded"
  | "ssl.custom_hostname_certificate.deployment.failed"
  | "ssl.custom_hostname_certificate.renewal.succeeded"
  | "ssl.custom_hostname_certificate.renewal.failed"
  | "ssl.custom_hostname_certificate.renewal.upcoming_certificate_expiration_notification"
  | "ssl.custom_hostname_certificate.deletion.succeeded"
  | "ssl.custom_hostname_certificate.deletion.failed";

export interface WebhookPayload {
  metadata: {
    event: { id: string; type: EventType | string; created_at: string };
    account: { id: string };
    zone: { id: string };
  };
  data: {
    /** Custom hostname id. Can be absent on stale certificate events. */
    id?: string;
    hostname?: string;
    ssl: {
      id?: string;
      status: string;
      method?: string;
      validation_errors?: { message: string }[];
      expires_on?: string;
    };
    custom_metadata?: Record<string, string>;
    custom_origin_server?: string;
  };
}

export interface WebhookStore {
  /** Persist the latest known state. */
  recordState(cfId: string, state: {
    status: string;
    sslStatus: string;
    error?: string;
    expiresOn?: string;
  }): Promise<void>;
  /** Domain is serving production traffic. */
  markActive(cfId: string, hostname: string): Promise<void>;
  /** Something needs the customer's attention. */
  markNeedsAttention(cfId: string, hostname: string, reason: string): Promise<void>;
}

/** Constant-time string compare so the secret can't be timed out. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function handleWebhook(
  request: Request,
  env: { CLOUDFLARE_SAAS_TOKEN: string; CF_WEBHOOK_SECRET: string },
  store: WebhookStore
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const provided = request.headers.get("cf-webhook-auth");
  if (!provided || !safeEqual(provided, env.CF_WEBHOOK_SECRET)) {
    return new Response("Unauthorized", { status: 401 });
  }

  let payload: WebhookPayload;
  try {
    payload = (await request.json()) as WebhookPayload;
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  const type = payload.metadata?.event?.type ?? "";
  const cfId = payload.data?.id;
  const hostname = payload.data?.hostname;

  // Stale certificate events can arrive without an id. Nothing to reconcile.
  if (!cfId) return new Response("Ignored: no custom hostname id", { status: 200 });

  // Re-fetch: the webhook payload can be a step behind the live state.
  let live: CustomHostname | null = null;
  try {
    live = await getCustomHostname(env.CLOUDFLARE_SAAS_TOKEN, cfId);
  } catch {
    live = null;
  }

  const status = live?.status ?? "pending";
  const sslStatus = live?.ssl?.status ?? payload.data.ssl?.status ?? "pending";

  switch (type) {
    case "ssl.custom_hostname_certificate.deployment.succeeded":
    case "ssl.custom_hostname_certificate.renewal.succeeded": {
      await store.recordState(cfId, { status, sslStatus });
      if (live && isLive(live)) {
        await store.markActive(cfId, live.hostname);
      }
      break;
    }

    case "ssl.custom_hostname_certificate.validation.succeeded":
    case "ssl.custom_hostname_certificate.issuance.succeeded": {
      // Progress, not completion. Don't tell the user it's live yet.
      await store.recordState(cfId, { status, sslStatus });
      break;
    }

    case "ssl.custom_hostname_certificate.validation.failed":
    case "ssl.custom_hostname_certificate.issuance.failed":
    case "ssl.custom_hostname_certificate.deployment.failed":
    case "ssl.custom_hostname_certificate.renewal.failed": {
      const reason =
        live?.ssl?.validation_errors?.map((e) => e.message).join("; ") ||
        payload.data.ssl?.validation_errors?.map((e) => e.message).join("; ") ||
        "Certificate validation failed";
      await store.recordState(cfId, { status, sslStatus, error: reason });
      if (hostname) await store.markNeedsAttention(cfId, hostname, reason);
      break;
    }

    case "ssl.custom_hostname_certificate.renewal.upcoming_certificate_expiration_notification": {
      await store.recordState(cfId, {
        status,
        sslStatus,
        expiresOn: payload.data.ssl?.expires_on,
      });
      break;
    }

    case "ssl.custom_hostname_certificate.deletion.succeeded":
    case "ssl.custom_hostname_certificate.deletion.failed": {
      await store.recordState(cfId, { status, sslStatus });
      break;
    }

    default:
      // Unknown event type: record state and move on. Never 4xx an unknown
      // type or Cloudflare will retry it forever.
      await store.recordState(cfId, { status, sslStatus });
  }

  return new Response("ok", { status: 200 });
}

/**
 * What to show the customer when a cert fails. Most failures are DNS, not
 * Cloudflare — surface the actual reason instead of "try again".
 */
export function explainFailure(reason: string): string {
  const r = reason.toLowerCase();
  if (r.includes("caa_error")) {
    return "The domain has CAA records that don't allow Cloudflare's certificate authority. Remove or update them.";
  }
  if (r.includes("nxdomain") || r.includes("no cname")) {
    return "The CNAME record isn't visible yet. DNS changes can take a few minutes to propagate.";
  }
  if (r.includes("http") && r.includes("404")) {
    return "The validation file couldn't be reached. Check that /.well-known/ isn't blocked.";
  }
  return reason;
}
