/**
 * File-based system prompts (`worker/agents/think/prompts/*.txt`). Each provider
 * family gets a tuned base prompt; `selectSystemPrompt()` chooses the right one
 * by model family so the Think agent uses the prompt tuned for that model.
 *
 * The `?raw` import suffix inlines each file as a string at build time (typed
 * via `vite/client`).
 */
import PROMPT_ANTHROPIC from './prompts/anthropic.txt?raw';
import PROMPT_DEFAULT from './prompts/default.txt?raw';
import PROMPT_BEAST from './prompts/beast.txt?raw';
import PROMPT_GEMINI from './prompts/gemini.txt?raw';
import PROMPT_GPT from './prompts/gpt.txt?raw';
import PROMPT_KIMI from './prompts/kimi.txt?raw';
import PROMPT_CODEX from './prompts/codex.txt?raw';
import PROMPT_TRINITY from './prompts/trinity.txt?raw';
import { selectThinkPromptFamily } from './prompt-family';
// Injected as a final user message when the step budget is exhausted, to
// force a tool-free wrap-up (see max-steps.txt).
import PROMPT_MAX_STEPS from './prompts/max-steps.txt?raw';

export {
	PROMPT_ANTHROPIC,
	PROMPT_DEFAULT,
	PROMPT_BEAST,
	PROMPT_GEMINI,
	PROMPT_GPT,
	PROMPT_KIMI,
	PROMPT_CODEX,
	PROMPT_TRINITY,
	PROMPT_MAX_STEPS,
};

/**
 * Pick the base system prompt for a model id, by model family.
 * `modelId` may be a plain model name or a `provider/model` slug
 * (e.g. `google-ai-studio/gemini-3-flash-preview`).
 */
export function selectSystemPrompt(modelId: string): string {
	switch (selectThinkPromptFamily(modelId)) {
		case 'beast': return PROMPT_BEAST;
		case 'codex': return PROMPT_CODEX;
		case 'gpt': return PROMPT_GPT;
		case 'gemini': return PROMPT_GEMINI;
		case 'anthropic': return PROMPT_ANTHROPIC;
		case 'trinity': return PROMPT_TRINITY;
		case 'code-generation': return PROMPT_KIMI;
		case 'default': return PROMPT_DEFAULT;
	}
}
