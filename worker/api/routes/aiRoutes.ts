import { Hono } from 'hono';
import { AppEnv } from '../../types/appenv';
import { AuthConfig, setAuthLevel } from '../../middleware/auth/routeAuth';

export function setupAiRoutes(app: Hono<AppEnv>): void {
	app.post('/api/ai/transcribe', setAuthLevel(AuthConfig.authenticated), async (c) => {
		try {
			const formData = await c.req.formData();
			const file = formData.get('audio');
			if (!file || typeof file === 'string' || typeof (file as { arrayBuffer?: unknown }).arrayBuffer !== 'function') {
				return c.json({ success: false, error: 'Missing audio file' }, 400);
			}
			const buffer = await (file as Blob).arrayBuffer();
			if (buffer.byteLength === 0) {
				return c.json({ success: false, error: 'Empty audio file' }, 400);
			}
			const ai = c.env.AI as unknown as {
				run: (model: string, input: { audio: number[] }) => Promise<{ text?: string }>;
			};
			const result = await ai.run('@cf/openai/whisper-large-v3-turbo', {
				audio: Array.from(new Uint8Array(buffer)),
			});
			return c.json({
				success: true,
				data: { text: (result?.text ?? '').trim() },
			});
		} catch (error) {
			return c.json(
				{
					success: false,
					error: error instanceof Error ? error.message : 'Transcription failed',
				},
				500,
			);
		}
	});
}
