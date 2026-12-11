// Secrets and settings that are not in wrangler.jsonc, so `wrangler types`
// does not know them. Set them with `wrangler secret put` or in .dev.vars.
declare namespace Cloudflare {
	interface Env {
		OPENAI_API_KEY?: string;
		GEMINI_API_KEY?: string;
		GOOGLE_API_KEY?: string;
		AUTH_TOKEN?: string;
		MODEL_PROVIDER?: string;
		MODEL_ID?: string;
	}
}
