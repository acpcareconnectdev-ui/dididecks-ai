// Calls Claude through the official Anthropic SDK.
// Credentials: ANTHROPIC_API_KEY, or a profile from `ant auth login` (the SDK finds it).
const DEFAULT_MODEL = 'claude-opus-5-5';

export function createClaude({
  model = process.env.DECK_PIPELINE_CLAUDE_MODEL || DEFAULT_MODEL,
  effort = process.env.DECK_PIPELINE_CLAUDE_EFFORT || 'high',
} = {}) {
  let client;
  async function getClient() {
    if (!client) {
      let Anthropic;
      try {
        ({ default: Anthropic } = await import('@anthropic-ai/sdk'));
      } catch {
        throw new Error('The Anthropic SDK is not installed. From the repo root run: pnpm install --no-lockfile');
      }
      client = new Anthropic();
    }
    return client;
  }

  return {
    name: 'claude',
    model,
    /**
     * @param {{system: string, content: Array<object>}} request
     * `content` is the user message's content blocks (text and documents).
     */
    async complete({ system, content }) {
      const anthropic = await getClient();
      // Streaming keeps long outputs (a whole deck's copy) clear of HTTP timeouts.
      // Server-side fallbacks re-run a policy-declined request on a fallback model
      // inside the same call, so a false-positive refusal doesn't stop the run.
      const stream = anthropic.beta.messages.stream({
        model,
        max_tokens: 64000,
        thinking: { type: 'adaptive' },
        output_config: { effort },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system,
        messages: [{ role: 'user', content }],
      });
      const message = await stream.finalMessage();
      if (message.stop_reason === 'refusal') {
        const why = message.stop_details?.explanation || message.stop_details?.category || 'no reason given';
        throw new Error(`Claude declined this step (${why}).`);
      }
      if (message.stop_reason === 'max_tokens') {
        throw new Error('Claude ran out of output room for this step.');
      }
      const text = message.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('')
        .trim();
      return { text, model: message.model, usage: message.usage };
    },
  };
}
