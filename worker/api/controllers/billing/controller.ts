import { BaseController } from '../baseController';
import type { RouteContext } from '../../types/route-context';
import { StripeService } from '../../../services/stripe';
import { WalletService } from '../../../database/services/WalletService';
import { createLogger } from '../../../logger';
import { WALLET_TOP_UP_AMOUNTS_CENTS } from 'shared/constants/billing';

const logger = createLogger('BillingController');

export class BillingController extends BaseController {
	static async createCheckout(
		request: Request,
		env: Env,
		_ctx: ExecutionContext,
		routeContext: RouteContext,
	): Promise<Response> {
		const user = routeContext.user;
		if (!user) return BillingController.createErrorResponse('Unauthorized', 401);
		if (!env.STRIPE_SECRET_KEY) {
			return BillingController.createErrorResponse('Billing is not configured', 503);
		}

		const body = await BillingController.parseJsonBody<{ amountCents?: unknown }>(request);
		if (!body.success) return body.response!;
		const amountCents = body.data?.amountCents;
		if (
			typeof amountCents !== 'number'
			|| !Number.isInteger(amountCents)
			|| !WALLET_TOP_UP_AMOUNTS_CENTS.some((amount) => amount === amountCents)
		) {
			return BillingController.createErrorResponse('Choose a valid wallet top-up amount', 400);
		}

		try {
			const origin = new URL(request.url).origin;
			const stripe = new StripeService(env);
			const session = await stripe.createCheckoutSession({
				userId: user.id,
				email: user.email,
				amountCents,
				successUrl: `${origin}/settings?wallet=success&session_id={CHECKOUT_SESSION_ID}`,
				cancelUrl: `${origin}/pricing?wallet=cancelled`,
			});
			return BillingController.createSuccessResponse({ url: session.url });
		} catch (error) {
			logger.error('Stripe wallet checkout error', {
				userId: user.id,
				amountCents,
				error: error instanceof Error ? error.message : String(error),
			});
			return BillingController.createErrorResponse('Could not start wallet checkout', 502);
		}
	}

	static async confirmCheckout(
		request: Request,
		env: Env,
		_ctx: ExecutionContext,
		routeContext: RouteContext,
	): Promise<Response> {
		const user = routeContext.user;
		if (!user) return BillingController.createErrorResponse('Unauthorized', 401);
		if (!env.STRIPE_SECRET_KEY) {
			return BillingController.createErrorResponse('Billing is not configured', 503);
		}

		const body = await BillingController.parseJsonBody<{ sessionId?: unknown }>(request);
		if (!body.success) return body.response!;
		const sessionId = body.data?.sessionId;
		if (typeof sessionId !== 'string' || !sessionId.startsWith('cs_')) {
			return BillingController.createErrorResponse('Invalid checkout session id', 400);
		}

		try {
			const stripe = new StripeService(env);
			const session = await stripe.getCheckoutSession(sessionId);
			if (
				session.mode !== 'payment'
				|| session.payment_status !== 'paid'
				|| session.currency !== 'usd'
			) {
				return BillingController.createSuccessResponse({ credited: false });
			}

			const metadata = typeof session.metadata === 'object' && session.metadata !== null
				? session.metadata as Record<string, string>
				: {};
			const sessionUserId = metadata.userId ?? session.client_reference_id;
			const amountCents = Number(metadata.walletAmountCents);
			if (
				sessionUserId !== user.id
				|| !Number.isInteger(amountCents)
				|| session.amount_total !== amountCents
			) {
				return BillingController.createErrorResponse('Checkout session does not match user', 403);
			}

			const credited = await new WalletService(env).creditTopUp(user.id, amountCents, sessionId);
			return BillingController.createSuccessResponse({ credited, amountCents });
		} catch (error) {
			logger.error('Stripe checkout confirmation error', {
				userId: user.id,
				sessionId,
				error: error instanceof Error ? error.message : String(error),
			});
			return BillingController.createErrorResponse('Could not confirm checkout session', 502);
		}
	}

	static async handleWebhook(
		request: Request,
		env: Env,
		_ctx: ExecutionContext,
		_routeContext: RouteContext,
	): Promise<Response> {
		if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) {
			logger.error('Stripe webhook received while billing is not configured');
			return new Response('Billing is not configured', { status: 503 });
		}

		const signature = request.headers.get('stripe-signature') ?? '';
		const body = await request.text();

		try {
			const stripe = new StripeService(env);
			const event = await stripe.constructWebhookEvent(body, signature);
			if (
				event.type === 'checkout.session.completed'
				|| event.type === 'checkout.session.async_payment_succeeded'
			) {
				const session = event.data.object;
				if (
					session.mode === 'payment'
					&& session.payment_status === 'paid'
					&& typeof session.id === 'string'
					&& session.currency === 'usd'
				) {
					const metadata = typeof session.metadata === 'object' && session.metadata !== null
						? session.metadata as Record<string, string>
						: {};
					const userId = metadata.userId ?? session.client_reference_id;
					const amountCents = Number(metadata.walletAmountCents);
					if (
						typeof userId !== 'string'
						|| !Number.isInteger(amountCents)
						|| session.amount_total !== amountCents
					) {
						throw new Error('Stripe wallet checkout metadata is invalid');
					}

					await new WalletService(env).creditTopUp(userId, amountCents, session.id);
					logger.info('Wallet funded from Stripe checkout', {
						userId,
						amountCents,
						checkoutSessionId: session.id,
					});
				}
			}

			return Response.json({ received: true });
		} catch (error) {
			logger.error('Stripe webhook processing failed', {
				error: error instanceof Error ? error.message : String(error),
			});
			return new Response('Webhook error', { status: 400 });
		}
	}
}
