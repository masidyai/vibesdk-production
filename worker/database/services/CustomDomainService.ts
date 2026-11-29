/**
 * CustomDomainService — manages custom domain → app mappings.
 *
 * Integrates Cloudflare for SaaS custom hostnames:
 * 1. User adds domain -> automated Cloudflare custom hostname created with SSL
 * 2. User points CNAME to service.masidy.dev (FALLBACK_ORIGIN)
 * 3. Domain validation automated via webhooks + background cron poller
 * 4. User can also manually verify anytime via /verify
 */
import { BaseService } from './BaseService';
import * as schema from '../schema';
import { eq, and, or, isNotNull } from 'drizzle-orm';
import { generateId } from '../../utils/idGenerator';
import {
    createCustomHostname,
    getCustomHostname,
    findCustomHostname,
    refreshValidation,
    deleteCustomHostname,
    isLive,
    dnsInstructions,
    validateHostname,
    type DnsInstructions,
    FALLBACK_ORIGIN,
} from '../../services/custom-domains/custom-domains';
import { explainFailure, type WebhookStore } from '../../services/custom-domains/webhook';
import { type PollStore, type PendingDomain } from '../../services/custom-domains/poll';

function generateVerificationToken(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

// In-memory counter for cron polling attempts per custom hostname
const pollAttempts = new Map<string, number>();

export class CustomDomainService extends BaseService implements WebhookStore, PollStore {

    private getCfToken(): string | null {
        const env = this.env as { CLOUDFLARE_SAAS_TOKEN?: string; CLOUDFLARE_API_TOKEN?: string };
        return env.CLOUDFLARE_SAAS_TOKEN || env.CLOUDFLARE_API_TOKEN || null;
    }

    async getDomainsForApp(appId: string): Promise<schema.CustomDomain[]> {
        return this.database
            .select()
            .from(schema.customDomains)
            .where(eq(schema.customDomains.appId, appId));
    }

    async getDomainByName(domain: string): Promise<schema.CustomDomain | null> {
        const normalized = domain.toLowerCase().trim();
        const rows = await this.database
            .select()
            .from(schema.customDomains)
            .where(eq(schema.customDomains.domain, normalized))
            .limit(1);
        return rows[0] ?? null;
    }

    async addDomain(
        appId: string,
        userId: string,
        domainInput: string,
    ): Promise<{ domain: schema.CustomDomain; instructions: DnsInstructions | null }> {
        const validation = validateHostname(domainInput);
        if (!validation.ok) {
            throw new Error(validation.reason);
        }
        const normalized = validation.hostname;

        // Check not already taken by another app
        const existing = await this.getDomainByName(normalized);
        if (existing && existing.appId !== appId) {
            throw new Error('Domain is already in use by another app');
        }

        const token = this.getCfToken();

        if (existing) {
            let instructions: DnsInstructions | null = null;
            if (token && existing.cloudflareHostnameId) {
                try {
                    const ch = await getCustomHostname(token, existing.cloudflareHostnameId);
                    instructions = dnsInstructions(ch);
                } catch {
                    // Ignore transient CF errors on re-fetch
                }
            }
            return { domain: existing, instructions };
        }

        const verificationToken = generateVerificationToken();
        let cfHostnameId: string | null = null;
        let instructions: DnsInstructions | null = null;
        let isImmediatelyLive = false;

        if (token) {
            try {
                const ch = await createCustomHostname(token, normalized, {
                    method: 'http',
                    metadata: { appId, userId },
                });
                cfHostnameId = ch.id;
                instructions = dnsInstructions(ch);
                isImmediatelyLive = isLive(ch);
            } catch (err: unknown) {
                const errorMessage = err instanceof Error ? err.message : String(err);
                if (errorMessage.includes('already exists')) {
                    try {
                        const existingCh = await findCustomHostname(token, normalized);
                        if (existingCh) {
                            cfHostnameId = existingCh.id;
                            instructions = dnsInstructions(existingCh);
                            isImmediatelyLive = isLive(existingCh);
                        }
                    } catch {
                        // ignore error
                    }
                } else {
                    this.logger.warn(`Cloudflare custom hostname creation warning: ${errorMessage}`);
                }
            }
        }

        const [created] = await this.database
            .insert(schema.customDomains)
            .values({
                id: generateId(),
                appId,
                userId,
                domain: normalized,
                verificationToken,
                cloudflareHostnameId: cfHostnameId,
                verified: isImmediatelyLive,
            })
            .returning();

        return { domain: created, instructions };
    }

    async removeDomain(domainId: string, userId: string): Promise<boolean> {
        const rows = await this.database
            .select()
            .from(schema.customDomains)
            .where(and(
                eq(schema.customDomains.id, domainId),
                eq(schema.customDomains.userId, userId),
            ))
            .limit(1);
        const record = rows[0];
        if (!record) return false;

        const token = this.getCfToken();
        if (token && record.cloudflareHostnameId) {
            try {
                await deleteCustomHostname(token, record.cloudflareHostnameId);
            } catch (err: unknown) {
                const errorMessage = err instanceof Error ? err.message : String(err);
                this.logger.warn(`Failed to delete Cloudflare custom hostname ${record.cloudflareHostnameId}: ${errorMessage}`);
            }
        }

        await this.database
            .delete(schema.customDomains)
            .where(eq(schema.customDomains.id, domainId));

        if (record.cloudflareHostnameId) {
            pollAttempts.delete(record.cloudflareHostnameId);
        }
        return true;
    }

    /**
     * Verify a domain by querying Cloudflare custom hostname details or DoH.
     */
    async verifyDomain(
        domainId: string,
        userId: string,
        customDomain: string,
    ): Promise<{
        verified: boolean;
        reason?: string;
        status?: string;
        sslStatus?: string;
        instructions?: DnsInstructions;
    }> {
        const rows = await this.database
            .select()
            .from(schema.customDomains)
            .where(and(
                eq(schema.customDomains.id, domainId),
                eq(schema.customDomains.userId, userId),
            ))
            .limit(1);
        const record = rows[0];
        if (!record) return { verified: false, reason: 'Domain record not found' };
        if (record.verified) return { verified: true };

        const token = this.getCfToken();

        if (token && record.cloudflareHostnameId) {
            try {
                const ch = await getCustomHostname(token, record.cloudflareHostnameId);
                if (isLive(ch)) {
                    await this.database
                        .update(schema.customDomains)
                        .set({ verified: true, updatedAt: new Date() })
                        .where(eq(schema.customDomains.id, domainId));
                    pollAttempts.delete(record.cloudflareHostnameId);
                    return { verified: true, status: ch.status, sslStatus: ch.ssl.status };
                }

                // Nudge Cloudflare validation
                await refreshValidation(token, record.cloudflareHostnameId, 'http').catch(() => {});

                const rawError = ch.ssl.validation_errors?.[0]?.message || '';
                const reason = rawError
                    ? explainFailure(rawError)
                    : `Domain status is '${ch.status}' and SSL status is '${ch.ssl.status}'. Please ensure your CNAME points to ${FALLBACK_ORIGIN}.`;

                return {
                    verified: false,
                    reason,
                    status: ch.status,
                    sslStatus: ch.ssl.status,
                    instructions: dnsInstructions(ch),
                };
            } catch (err: unknown) {
                const errorMessage = err instanceof Error ? err.message : String(err);
                this.logger.warn(`Failed to check Cloudflare custom hostname: ${errorMessage}`);
            }
        }

        // Fallback: Check DNS via Cloudflare DoH
        try {
            const cnameRes = await fetch(
                `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(record.domain)}&type=CNAME`,
                { headers: { Accept: 'application/dns-json' } },
            );
            const cnameData = await cnameRes.json() as { Answer?: { data: string }[] };
            const cnameTarget = cnameData.Answer?.[0]?.data?.replace(/\.$/, '');
            const cnameOk =
                cnameTarget === customDomain ||
                cnameTarget === FALLBACK_ORIGIN ||
                cnameTarget?.endsWith(`.${customDomain}`) ||
                cnameTarget?.endsWith(`.${FALLBACK_ORIGIN}`);

            const txtRes = await fetch(
                `https://cloudflare-dns.com/dns-query?name=_masidy-verify.${encodeURIComponent(record.domain)}&type=TXT`,
                { headers: { Accept: 'application/dns-json' } },
            );
            const txtData = await txtRes.json() as { Answer?: { data: string }[] };
            const txtOk = txtData.Answer?.some(a => a.data.includes(record.verificationToken));

            if (!cnameOk && !txtOk) {
                return {
                    verified: false,
                    reason: `No matching CNAME (pointing to ${FALLBACK_ORIGIN} or ${customDomain}) found.`,
                };
            }

            await this.database
                .update(schema.customDomains)
                .set({ verified: true, updatedAt: new Date() })
                .where(eq(schema.customDomains.id, domainId));

            return { verified: true };
        } catch {
            return { verified: false, reason: 'DNS lookup failed — please try again shortly' };
        }
    }

    // =========================================================================
    // WebhookStore & PollStore implementation
    // =========================================================================

    async recordState(
        cfId: string,
        state: {
            status: string;
            sslStatus: string;
            attempts?: number;
            error?: string;
            expiresOn?: string;
        },
    ): Promise<void> {
        if (state.attempts !== undefined) {
            pollAttempts.set(cfId, state.attempts);
        }
        if (state.error) {
            this.logger.warn(`Custom domain state [${cfId}]: status=${state.status}, ssl=${state.sslStatus}, error=${state.error}`);
        } else {
            this.logger.info(`Custom domain state [${cfId}]: status=${state.status}, ssl=${state.sslStatus}`);
        }
    }

    async markActive(cfId: string, hostname: string): Promise<void> {
        this.logger.info(`Marking custom domain active: ${hostname} (${cfId})`);
        pollAttempts.delete(cfId);
        await this.database
            .update(schema.customDomains)
            .set({ verified: true, updatedAt: new Date() })
            .where(
                or(
                    eq(schema.customDomains.cloudflareHostnameId, cfId),
                    eq(schema.customDomains.domain, hostname.toLowerCase().trim()),
                ),
            );
    }

    async markNeedsAttention(cfId: string, hostname: string, reason: string): Promise<void> {
        this.logger.warn(`Custom domain needs attention: ${hostname} (${cfId}): ${reason}`);
    }

    async listPending(limit: number = 50): Promise<PendingDomain[]> {
        const rows = await this.database
            .select()
            .from(schema.customDomains)
            .where(and(
                eq(schema.customDomains.verified, false),
                isNotNull(schema.customDomains.cloudflareHostnameId),
            ))
            .limit(limit);

        return rows.map((r) => ({
            cfId: r.cloudflareHostnameId!,
            hostname: r.domain,
            method: 'http' as const,
            attempts: pollAttempts.get(r.cloudflareHostnameId!) ?? 0,
        }));
    }
}
