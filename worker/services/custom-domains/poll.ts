/**
 * Scheduled poller — the safety net behind the webhook.
 *
 * Webhooks can be missed, delayed, or disabled. This runs on a Cron Trigger and
 * reconciles every domain your app still considers pending.
 *
 * Poll only what your database says is pending. Do NOT list every custom
 * hostname on the zone each run — that scales badly and burns your rate limit.
 */

import {
  getCustomHostname,
  refreshValidation,
  isLive,
  type CustomHostname,
} from "./custom-domains";

export interface PendingDomain {
  /** Cloudflare custom hostname id */
  cfId: string;
  hostname: string;
  /** Must match the method used at creation, or refresh fails. */
  method: "http" | "txt" | "email";
  /** How many poll cycles this domain has been pending. */
  attempts: number;
}

export interface PollStore {
  listPending(limit: number): Promise<PendingDomain[]>;
  recordState(
    cfId: string,
    state: {
      status: string;
      sslStatus: string;
      attempts: number;
      error?: string;
    }
  ): Promise<void>;
  markActive(cfId: string, hostname: string): Promise<void>;
  markNeedsAttention(cfId: string, hostname: string, reason: string): Promise<void>;
}

export interface PollResult {
  checked: number;
  activated: string[];
  stillPending: string[];
  failed: string[];
  refreshed: string[];
}

/** Re-trigger validation every N cycles, not every cycle. */
const REFRESH_EVERY = 3;
/** Give up nudging after this many cycles and ask the customer to check DNS. */
const GIVE_UP_AFTER = 30;
/** Keep concurrency low — Cloudflare rate limits per zone. */
const CONCURRENCY = 5;

export async function runPollCycle(
  token: string,
  store: PollStore,
  opts: { limit?: number } = {}
): Promise<PollResult> {
  const pending = await store.listPending(opts.limit ?? 50);
  const result: PollResult = {
    checked: 0,
    activated: [],
    stillPending: [],
    failed: [],
    refreshed: [],
  };

  for (let i = 0; i < pending.length; i += CONCURRENCY) {
    const batch = pending.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (domain) => {
        result.checked++;
        const attempts = domain.attempts + 1;

        let ch: CustomHostname | null = null;
        try {
          ch = await getCustomHostname(token, domain.cfId);
        } catch {
          // Transient API failure: leave the domain pending, try next cycle.
          await store.recordState(domain.cfId, {
            status: "pending",
            sslStatus: "unknown",
            attempts,
          });
          result.stillPending.push(domain.hostname);
          return;
        }

        if (isLive(ch)) {
          await store.recordState(domain.cfId, {
            status: ch.status,
            sslStatus: ch.ssl.status,
            attempts,
          });
          await store.markActive(domain.cfId, ch.hostname);
          result.activated.push(domain.hostname);
          return;
        }

        const error = ch.ssl.validation_errors?.map((e) => e.message).join("; ");

        // Nudge Cloudflare to re-check DNS, but not on every single run.
        if (ch.ssl.status === "pending_validation" && attempts % REFRESH_EVERY === 0) {
          try {
            await refreshValidation(token, domain.cfId, domain.method);
            result.refreshed.push(domain.hostname);
          } catch {
            /* non-fatal */
          }
        }

        await store.recordState(domain.cfId, {
          status: ch.status,
          sslStatus: ch.ssl.status,
          attempts,
          error,
        });

        if (attempts >= GIVE_UP_AFTER) {
          await store.markNeedsAttention(
            domain.cfId,
            domain.hostname,
            error ?? "Still pending after repeated checks — the CNAME may be missing or incorrect."
          );
          result.failed.push(domain.hostname);
        } else {
          result.stillPending.push(domain.hostname);
        }
      })
    );
  }

  return result;
}

/**
 * Worker wiring:
 *
 *   export default {
 *     async scheduled(controller, env, ctx) {
 *       ctx.waitUntil(runPollCycle(env.CLOUDFLARE_SAAS_TOKEN, store));
 *     },
 *     async fetch(request, env, ctx) { ... }
 *   };
 *
 * wrangler.jsonc:
 *
 *   "triggers": { "crons": ["every-5-minutes"] }
 *
 * Every 5 minutes is plenty. Certificate issuance usually completes in under
 * two minutes once DNS is correct.
 */
