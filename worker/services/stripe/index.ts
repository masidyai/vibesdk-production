/**
 * StripeService — Stripe integration for prepaid wallet top-ups.
 */

export interface StripeCheckoutParams {
    userId: string;
    email: string;
    amountCents: number;
    successUrl: string;
    cancelUrl: string;
}

export interface StripeWebhookEvent {
    type: string;
    data: { object: Record<string, unknown> };
}

export class StripeService {
    private readonly secretKey: string;
    private readonly webhookSecret: string;
    private readonly baseUrl = 'https://api.stripe.com/v1';

    constructor(env: { STRIPE_SECRET_KEY?: string; STRIPE_WEBHOOK_SECRET?: string }) {
        this.secretKey = env.STRIPE_SECRET_KEY ?? '';
        this.webhookSecret = env.STRIPE_WEBHOOK_SECRET ?? '';
    }

    private async stripeRequest(path: string, method: string, body?: Record<string, string>): Promise<Record<string, unknown>> {
        const headers: Record<string, string> = {
            Authorization: `Bearer ${this.secretKey}`,
        };
        if (body) {
            headers['Content-Type'] = 'application/x-www-form-urlencoded';
        }
        const res = await fetch(`${this.baseUrl}${path}`, {
            method,
            headers,
            body: body ? new URLSearchParams(body).toString() : undefined,
        });
        if (!res.ok) {
            const err = await res.json() as { error?: { message?: string } };
            throw new Error(err?.error?.message ?? `Stripe error: ${res.status}`);
        }
        return res.json() as Promise<Record<string, unknown>>;
    }

    async createCheckoutSession(params: StripeCheckoutParams): Promise<{ url: string; sessionId: string }> {
        const amount = (params.amountCents / 100).toFixed(2);
        const body: Record<string, string> = {
            mode: 'payment',
            'line_items[0][price_data][currency]': 'usd',
            'line_items[0][price_data][unit_amount]': String(params.amountCents),
            'line_items[0][price_data][product_data][name]': `Masidy wallet top-up ($${amount})`,
            'line_items[0][quantity]': '1',
            success_url: params.successUrl,
            cancel_url: params.cancelUrl,
            client_reference_id: params.userId,
            'metadata[userId]': params.userId,
            'metadata[walletAmountCents]': String(params.amountCents),
        };
        if (params.email) {
            body.customer_email = params.email;
        }

        const session = await this.stripeRequest('/checkout/sessions', 'POST', body);
        return { url: session.url as string, sessionId: session.id as string };
    }

    async getCheckoutSession(sessionId: string): Promise<Record<string, unknown>> {
        return this.stripeRequest(`/checkout/sessions/${encodeURIComponent(sessionId)}`, 'GET');
    }

    async constructWebhookEvent(body: string, signature: string): Promise<StripeWebhookEvent> {
        if (!this.webhookSecret) {
            throw new Error('Stripe webhook secret is not configured');
        }

        const parts = signature.split(',');
        const timestamp = parts.find((part) => part.startsWith('t='))?.slice(2);
        const signatures = parts
            .filter((part) => part.startsWith('v1='))
            .map((part) => part.slice(3))
            .filter((part) => /^[\da-f]{64}$/i.test(part));
        const timestampSeconds = Number(timestamp);
        if (
            !Number.isSafeInteger(timestampSeconds)
            || Math.abs(Date.now() / 1000 - timestampSeconds) > 300
            || signatures.length === 0
        ) {
            throw new Error('Invalid or expired Stripe webhook signature');
        }

        const encoder = new TextEncoder();
        const key = await crypto.subtle.importKey(
            'raw', encoder.encode(this.webhookSecret),
            { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'],
        );
        const payload = encoder.encode(`${timestamp}.${body}`);
        const isValid = await Promise.all(signatures.map((value) => {
            const signatureBytes = new Uint8Array(
                value.match(/.{2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [],
            );
            return crypto.subtle.verify('HMAC', key, signatureBytes, payload);
        }));

        if (!isValid.some(Boolean)) {
            throw new Error('Invalid Stripe webhook signature');
        }

        return JSON.parse(body) as StripeWebhookEvent;
    }
}