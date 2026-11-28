/**
 * Billing Routes
 */
import { Hono } from 'hono';
import { AppEnv } from '../../types/appenv';
import { adaptController } from '../honoAdapter';
import { AuthConfig, setAuthLevel } from '../../middleware/auth/routeAuth';
import { BillingController } from '../controllers/billing/controller';

export function setupBillingRoutes(app: Hono<AppEnv>): void {
    app.post(
        '/api/billing/checkout',
        setAuthLevel(AuthConfig.authenticated),
        adaptController(BillingController, BillingController.createCheckout),
    );

    app.post(
        '/api/billing/confirm',
        setAuthLevel(AuthConfig.authenticated),
        adaptController(BillingController, BillingController.confirmCheckout),
    );

    app.post(
        '/api/webhooks/stripe',
        setAuthLevel(AuthConfig.public),
        adaptController(BillingController, BillingController.handleWebhook),
    );
}
