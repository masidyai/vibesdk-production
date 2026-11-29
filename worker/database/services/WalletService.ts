import { generateId } from '../../utils/idGenerator';
import {
	calculateAiCostMicroUsd,
	estimateRetailChargeMicroUsd,
	isSupportedBillingModel,
	type TokenUsage,
} from '../../services/billing/ai-pricing';
import { RateLimitType } from '../../services/rate-limit/config';
import { RateLimitExceededError } from 'shared/types/errors';
import {
	STARTER_WELCOME_CREDIT_CENTS,
	WALLET_TOP_UP_AMOUNTS_CENTS,
} from 'shared/constants/billing';

const MICRO_USD_PER_CENT = 10_000;

export interface WalletSummary {
	balanceMicroUsd: number;
	spentThisMonthMicroUsd: number;
	projectSpentMicroUsd?: number;
	projectBuildTurns?: Array<{
		turnId: string;
		spentMicroUsd: number;
		createdAt: string;
	}>;
}

export class InsufficientWalletBalanceError extends RateLimitExceededError {
	readonly code = 'INSUFFICIENT_WALLET_BALANCE';

	constructor(
		readonly balanceMicroUsd: number,
		readonly requiredMicroUsd: number,
	) {
		super(
			'Your Masidy wallet balance is too low for this AI request. Add funds to continue.',
			RateLimitType.LLM_CALLS,
			undefined,
			undefined,
			['Add funds to your Masidy wallet and retry.'],
		);
		this.name = 'InsufficientWalletBalanceError';
	}
}

export class WalletService {
	constructor(private readonly env: Env) {}

	async getSummary(userId: string, appId?: string | null): Promise<WalletSummary> {
		await this.env.DB.prepare(
			'INSERT OR IGNORE INTO wallets (user_id, balance_micro_usd) VALUES (?, 0)',
		).bind(userId).run();

		const wallet = await this.env.DB.prepare(
			'SELECT balance_micro_usd FROM wallets WHERE user_id = ?',
		).bind(userId).first<{ balance_micro_usd: number }>();
		if (!wallet) {
			throw new Error(`Wallet row missing for user ${userId}`);
		}

		const monthStart = new Date();
		monthStart.setUTCDate(1);
		monthStart.setUTCHours(0, 0, 0, 0);
		const spent = await this.env.DB.prepare(`
			SELECT COALESCE(SUM(-r.amount_micro_usd - COALESCE(f.amount_micro_usd, 0)), 0) AS spent_micro_usd
			FROM wallet_transactions r
			LEFT JOIN wallet_transactions f
				ON f.source_key = 'usage-finalized:' || substr(r.source_key, length('usage-reservation:') + 1)
			WHERE r.user_id = ?
				AND r.type = 'usage_reservation'
				AND CASE
					WHEN typeof(r.created_at) = 'integer' THEN r.created_at
					ELSE CAST(strftime('%s', r.created_at) AS INTEGER)
				END >= ?
		`).bind(userId, Math.floor(monthStart.getTime() / 1000))
			.first<{ spent_micro_usd: number }>();
		const projectSpent = appId
			? await this.env.DB.prepare(`
				SELECT COALESCE(SUM(-r.amount_micro_usd - COALESCE(f.amount_micro_usd, 0)), 0) AS spent_micro_usd
				FROM wallet_transactions r
				LEFT JOIN wallet_transactions f
					ON f.source_key = 'usage-finalized:' || substr(r.source_key, length('usage-reservation:') + 1)
				WHERE r.user_id = ?
					AND r.app_id = ?
					AND r.type = 'usage_reservation'
			`).bind(userId, appId).first<{ spent_micro_usd: number }>()
			: null;
		const projectBuildTurns = appId
			? await this.env.DB.prepare(`
				SELECT
					substr(r.reservation_key, 1, instr(r.reservation_key, ':') - 1) AS turn_id,
					SUM(-r.amount_micro_usd - COALESCE(f.amount_micro_usd, 0)) AS spent_micro_usd,
					MIN(CASE
						WHEN typeof(r.created_at) = 'integer'
							THEN strftime('%Y-%m-%dT%H:%M:%fZ', r.created_at, 'unixepoch')
						ELSE strftime('%Y-%m-%dT%H:%M:%fZ', r.created_at)
					END) AS created_at
				FROM (
					SELECT *,
						substr(source_key, length('usage-reservation:') + 1) AS reservation_key
					FROM wallet_transactions
					WHERE user_id = ? AND app_id = ? AND type = 'usage_reservation'
				) r
				LEFT JOIN wallet_transactions f
					ON f.source_key = 'usage-finalized:' || r.reservation_key
				WHERE instr(r.reservation_key, ':') > 0
					AND f.source_key IS NOT NULL
				GROUP BY substr(r.reservation_key, 1, instr(r.reservation_key, ':') - 1)
				HAVING SUM(-r.amount_micro_usd - COALESCE(f.amount_micro_usd, 0)) > 0
				ORDER BY MIN(r.created_at) DESC
				LIMIT 20
			`).bind(userId, appId).all<{
				turn_id: string;
				spent_micro_usd: number;
				created_at: string;
			}>()
			: null;

		return {
			balanceMicroUsd: wallet.balance_micro_usd,
			spentThisMonthMicroUsd: Math.max(0, spent?.spent_micro_usd ?? 0),
			...(appId ? { projectSpentMicroUsd: Math.max(0, projectSpent?.spent_micro_usd ?? 0) } : {}),
			...(appId ? {
				projectBuildTurns: (projectBuildTurns?.results ?? []).map((turn) => ({
					turnId: turn.turn_id,
					spentMicroUsd: Math.max(0, turn.spent_micro_usd),
					createdAt: turn.created_at,
				})),
			} : {}),
		};
	}

	async grantStarterCredit(
		userId: string,
		email: string,
		ipAddress?: string | null,
	): Promise<boolean> {
		const normalizedEmail = email.trim().toLowerCase();
		if (!normalizedEmail) return false;

		if (ipAddress && ipAddress !== 'unknown') {
			const recentSignups = await this.env.DB.prepare(`
				SELECT COUNT(*) AS cnt
				FROM auth_attempts
				WHERE attempt_type IN ('register', 'oauth_google', 'oauth_github', 'oauth_cloudflare')
					AND success = 1
					AND ip_address = ?
					AND attempted_at >= datetime('now', '-1 day')
			`).bind(ipAddress).first<{ cnt: number }>();

			if ((recentSignups?.cnt ?? 0) > 2) {
				return false;
			}
		}

		return this.applyDelta({
			userId,
			amountMicroUsd: STARTER_WELCOME_CREDIT_CENTS * MICRO_USD_PER_CENT,
			type: 'welcome_credit',
			sourceKey: `welcome-credit:email:${normalizedEmail}`,
			aiCostMicroUsd: 0,
		});
	}

	async creditTopUp(userId: string, amountCents: number, checkoutSessionId: string): Promise<boolean> {
		if (!WALLET_TOP_UP_AMOUNTS_CENTS.some((amount) => amount === amountCents)) {
			throw new Error('Unsupported wallet top-up amount');
		}

		return this.applyDelta({
			userId,
			amountMicroUsd: amountCents * MICRO_USD_PER_CENT,
			type: 'top_up',
			sourceKey: `stripe-checkout:${checkoutSessionId}`,
			aiCostMicroUsd: 0,
		});
	}

	async reserveUsage(params: {
		userId: string;
		appId: string;
		turnId?: string;
		modelId: string;
		inputTokens: number;
		maxOutputTokens: number;
	}): Promise<{ reservationId: string; reservedMicroUsd: number }> {
		if (!isSupportedBillingModel(params.modelId)) {
			throw new RateLimitExceededError(
				`PAYG billing is not configured for model "${params.modelId}". Choose a supported model to continue.`,
				RateLimitType.LLM_CALLS,
			);
		}
		const reservedMicroUsd = estimateRetailChargeMicroUsd(
			params.modelId,
			params.inputTokens,
			params.maxOutputTokens,
		);
		const reservationId = `${params.turnId ?? generateId()}:${generateId()}`;
		const applied = await this.applyDelta({
			userId: params.userId,
			amountMicroUsd: -reservedMicroUsd,
			type: 'usage_reservation',
			sourceKey: `usage-reservation:${reservationId}`,
			aiCostMicroUsd: Math.ceil(reservedMicroUsd / 2),
			modelId: params.modelId,
			appId: params.appId,
			requireSufficientBalance: true,
		});

		if (!applied) {
			const { balanceMicroUsd } = await this.getSummary(params.userId);
			throw new InsufficientWalletBalanceError(balanceMicroUsd, reservedMicroUsd);
		}

		return { reservationId, reservedMicroUsd };
	}

	async settleUsage(reservationId: string, modelId: string, usage: TokenUsage | null): Promise<void> {
		if (!usage) return;

		const reservation = await this.env.DB.prepare(`
			SELECT user_id, amount_micro_usd, app_id
			FROM wallet_transactions
			WHERE source_key = ?
		`).bind(`usage-reservation:${reservationId}`)
			.first<{ user_id: string; amount_micro_usd: number; app_id: string | null }>();
		if (!reservation) {
			throw new Error(`Wallet reservation not found: ${reservationId}`);
		}

		const aiCostMicroUsd = calculateAiCostMicroUsd(modelId, usage);
		const actualChargeMicroUsd = aiCostMicroUsd * 2;
		const reservedMicroUsd = -reservation.amount_micro_usd;
		await this.applyDelta({
			userId: reservation.user_id,
			amountMicroUsd: reservedMicroUsd - actualChargeMicroUsd,
			type: 'usage_adjustment',
			sourceKey: `usage-finalized:${reservationId}`,
			aiCostMicroUsd,
			modelId,
			appId: reservation.app_id ?? undefined,
		});
	}

	async releaseUsage(reservationId: string): Promise<void> {
		const reservation = await this.env.DB.prepare(`
			SELECT user_id, amount_micro_usd, app_id
			FROM wallet_transactions
			WHERE source_key = ?
		`).bind(`usage-reservation:${reservationId}`)
			.first<{ user_id: string; amount_micro_usd: number; app_id: string | null }>();
		if (!reservation) {
			throw new Error(`Wallet reservation not found: ${reservationId}`);
		}

		await this.applyDelta({
			userId: reservation.user_id,
			amountMicroUsd: -reservation.amount_micro_usd,
			type: 'usage_adjustment',
			sourceKey: `usage-finalized:${reservationId}`,
			aiCostMicroUsd: 0,
			modelId: undefined,
			appId: reservation.app_id ?? undefined,
		});
	}

	private async applyDelta(params: {
		userId: string;
		amountMicroUsd: number;
		type: 'top_up' | 'welcome_credit' | 'usage_reservation' | 'usage_adjustment';
		sourceKey: string;
		aiCostMicroUsd: number;
		modelId?: string;
		appId?: string;
		requireSufficientBalance?: boolean;
	}): Promise<boolean> {
		const update = this.env.DB.prepare(`
			UPDATE wallets
			SET balance_micro_usd = balance_micro_usd + ?, updated_at = CURRENT_TIMESTAMP
			WHERE user_id = ?
				AND NOT EXISTS (
					SELECT 1 FROM wallet_transactions WHERE source_key = ?
				)
				AND (? = 0 OR balance_micro_usd >= ?)
		`).bind(
			params.amountMicroUsd,
			params.userId,
			params.sourceKey,
			params.requireSufficientBalance ? 1 : 0,
			Math.abs(params.amountMicroUsd),
		);
		const record = this.env.DB.prepare(`
			INSERT INTO wallet_transactions (
				id, user_id, type, amount_micro_usd, ai_cost_micro_usd,
				model_id, app_id, source_key
			)
			SELECT ?, ?, ?, ?, ?, ?, ?, ?
			WHERE changes() = 1
		`).bind(
			generateId(),
			params.userId,
			params.type,
			params.amountMicroUsd,
			params.aiCostMicroUsd,
			params.modelId ?? null,
			params.appId ?? null,
			params.sourceKey,
		);
		const results = await this.env.DB.batch([
			this.env.DB.prepare(
				'INSERT OR IGNORE INTO wallets (user_id, balance_micro_usd) VALUES (?, 0)',
			).bind(params.userId),
			update,
			record,
		]);

		return (results[1]?.meta.changes ?? 0) === 1;
	}
}
