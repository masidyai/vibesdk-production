/**
 * CustomDomainController — add/verify/list/remove custom domains for apps.
 */
import { BaseController } from '../baseController';
import type { RouteContext } from '../../types/route-context';
import { CustomDomainService } from '../../../database/services/CustomDomainService';
import { AppService } from '../../../database';
import { handleWebhook } from '../../../services/custom-domains/webhook';
import { FALLBACK_ORIGIN } from '../../../services/custom-domains/custom-domains';

export class CustomDomainController extends BaseController {

    /** GET /api/apps/:appId/domains */
    static async listDomains(
        _req: Request, env: Env, _ctx: ExecutionContext, routeContext: RouteContext,
    ): Promise<Response> {
        const user = routeContext.user;
        if (!user) return CustomDomainController.createErrorResponse('Unauthorized', 401);

        const appId = routeContext.pathParams.appId || routeContext.pathParams.id;
        const svc = new CustomDomainService(env);
        const domains = await svc.getDomainsForApp(appId);
        return CustomDomainController.createSuccessResponse({ domains });
    }

    /** POST /api/apps/:appId/domains */
    static async addDomain(
        request: Request, env: Env, _ctx: ExecutionContext, routeContext: RouteContext,
    ): Promise<Response> {
        const user = routeContext.user;
        if (!user) return CustomDomainController.createErrorResponse('Unauthorized', 401);

        const appId = routeContext.pathParams.appId || routeContext.pathParams.id;

        // Verify ownership
        const appService = new AppService(env);
        const app = await appService.getAppDetails(appId, user.id);
        if (!app) return CustomDomainController.createErrorResponse('App not found', 404);
        if (app.userId !== user.id) return CustomDomainController.createErrorResponse('Unauthorized', 403);

        const body = await CustomDomainController.parseJsonBody<{ domain?: string }>(request);
        if (!body.success) return body.response!;
        const domain = body.data?.domain?.trim();
        if (!domain) return CustomDomainController.createErrorResponse('domain is required', 400);

        try {
            const svc = new CustomDomainService(env);
            const { domain: record, instructions: cfInstructions } = await svc.addDomain(appId, user.id, domain);

            return CustomDomainController.createSuccessResponse({
                domain: record,
                instructions: {
                    cname: {
                        type: 'CNAME',
                        host: record.domain,
                        value: FALLBACK_ORIGIN,
                        description: `Add a CNAME record pointing ${record.domain} → ${FALLBACK_ORIGIN}`,
                    },
                    txt: {
                        type: 'TXT',
                        host: `_masidy-verify.${record.domain}`,
                        value: record.verificationToken,
                        description: 'Or add this TXT record to verify ownership',
                    },
                    details: cfInstructions,
                },
            });
        } catch (error) {
            return CustomDomainController.createErrorResponse(
                error instanceof Error ? error.message : 'Failed to add domain',
                400,
            );
        }
    }

    /** POST /api/apps/:appId/domains/:domainId/verify */
    static async verifyDomain(
        _req: Request, env: Env, _ctx: ExecutionContext, routeContext: RouteContext,
    ): Promise<Response> {
        const user = routeContext.user;
        if (!user) return CustomDomainController.createErrorResponse('Unauthorized', 401);

        const { domainId } = routeContext.pathParams as { appId: string; domainId: string };
        const customDomain = (env as { CUSTOM_DOMAIN?: string }).CUSTOM_DOMAIN ?? 'masidy.dev';
        const svc = new CustomDomainService(env);
        const result = await svc.verifyDomain(domainId, user.id, customDomain);
        return CustomDomainController.createSuccessResponse(result);
    }

    /** DELETE /api/apps/:appId/domains/:domainId */
    static async removeDomain(
        _req: Request, env: Env, _ctx: ExecutionContext, routeContext: RouteContext,
    ): Promise<Response> {
        const user = routeContext.user;
        if (!user) return CustomDomainController.createErrorResponse('Unauthorized', 401);

        const { domainId } = routeContext.pathParams as { domainId: string };
        const svc = new CustomDomainService(env);
        const ok = await svc.removeDomain(domainId, user.id);
        if (!ok) return CustomDomainController.createErrorResponse('Domain not found', 404);
        return CustomDomainController.createSuccessResponse({ message: 'Domain removed' });
    }

    /** POST /api/webhooks/cloudflare-custom-hostname */
    static async handleWebhook(
        request: Request, env: Env, _ctx: ExecutionContext, _routeContext: RouteContext,
    ): Promise<Response> {
        const token = env.CLOUDFLARE_SAAS_TOKEN || env.CLOUDFLARE_API_TOKEN;
        const secret = env.CF_WEBHOOK_SECRET;

        if (!token || !secret) {
            return new Response('Webhook receiver not configured (missing token or secret)', { status: 500 });
        }

        const svc = new CustomDomainService(env);
        return handleWebhook(request, { CLOUDFLARE_SAAS_TOKEN: token, CF_WEBHOOK_SECRET: secret }, svc);
    }
}
