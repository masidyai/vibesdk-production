/**
 * Worker guard for the `* /*` route on masidy.dev.
 *
 * Because the route is `* /*`, vibesdk-production now receives EVERY request in
 * the zone — including certificate validation traffic for custom hostnames.
 * If your app router answers those paths, certificates hang in
 * pending_validation forever.
 *
 * Put this at the very top of your fetch handler, before any routing.
 */

const DCV_PREFIXES = [
  "/.well-known/acme-challenge/", // ACME HTTP-01 validation
  "/.well-known/pki-validation/", // legacy CA validation
  "/.well-known/cf-custom-hostname-challenge/", // Cloudflare ownership verification
];

export function isDcvRequest(pathname: string): boolean {
  return DCV_PREFIXES.some((p) => pathname.startsWith(p));
}

/**
 * Usage:
 *
 *   export default {
 *     async fetch(request, env, ctx) {
 *       const { pathname } = new URL(request.url);
 *       if (isDcvRequest(pathname)) return fetch(request); // never let the app see it
 *       return handleApp(request, env, ctx);
 *     }
 *   }
 */

/**
 * Dispatch helper: with `* /*` the Worker serves masidy.dev, every subdomain,
 * and every customer domain. Decide what to serve from the Host header.
 */
export function resolveTenant(hostname: string): {
  kind: "platform" | "subdomain" | "custom";
  tenant: string | null;
} {
  const host = hostname.toLowerCase().split(":")[0];

  if (host === "masidy.dev" || host === "www.masidy.dev") {
    return { kind: "platform", tenant: null };
  }

  if (host.endsWith(".masidy.dev")) {
    return { kind: "subdomain", tenant: host.slice(0, -".masidy.dev".length) };
  }

  // Anything else arriving on this zone is a customer's custom hostname.
  // Look the hostname up in your DB (or in custom_metadata) to find the tenant.
  return { kind: "custom", tenant: null };
}
