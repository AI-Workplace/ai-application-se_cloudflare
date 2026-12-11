import { createModels } from "@earendil-works/pi-ai/models";
import { googleProvider } from "@earendil-works/pi-ai/providers/google";
import { openaiProvider } from "@earendil-works/pi-ai/providers/openai";
import { createAI } from "agents/models/pi-ai";

export type ProviderName = "workers-ai" | "openai" | "google";

const WORKERS_AI_DEFAULT = "@cf/deepseek-ai/deepseek-v4.1-flash-1017";
const DEFAULT_MODEL: Record<ProviderName, string> = {
	"workers-ai": WORKERS_AI_DEFAULT,
	openai: "gpt-4.1-mini",
	google: "gemini-2.5-flash",
};

/** Read a string setting or secret from the Worker env (empty counts as unset). */
export function setting(env: Env, name: string): string | undefined {
	const value = (env as unknown as Record<string, unknown>)[name];
	return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

const openaiKey = (env: Env) => setting(env, "OPENAI_API_KEY");
const geminiKey = (env: Env) =>
	setting(env, "GEMINI_API_KEY") ?? setting(env, "GOOGLE_API_KEY");

/** Pick the provider: MODEL_PROVIDER if set, otherwise whichever key is present. */
export function pickProvider(env: Env): ProviderName {
	const wanted = (setting(env, "MODEL_PROVIDER") ?? "auto").toLowerCase();
	if (wanted === "openai") {
		if (!openaiKey(env)) throw new Error("MODEL_PROVIDER=openai but OPENAI_API_KEY is not set.");
		return "openai";
	}
	if (wanted === "google" || wanted === "gemini") {
		if (!geminiKey(env)) throw new Error("MODEL_PROVIDER=google but GEMINI_API_KEY is not set.");
		return "google";
	}
	if (wanted === "workers-ai") return "workers-ai";
	if (wanted !== "auto") {
		throw new Error(`Unknown MODEL_PROVIDER "${wanted}". Use auto, openai, google or workers-ai.`);
	}
	if (openaiKey(env)) return "openai";
	if (geminiKey(env)) return "google";
	return "workers-ai";
}

/**
 * Build a model registry with Workers AI plus OpenAI and Gemini. The keys are
 * read from the Worker env, so they work as `wrangler secret`s or `.dev.vars`.
 */
export function buildModels(env: Env) {
	const ai = createAI({ binding: env.AI });
	const models = createModels({
		authContext: {
			async env(name) {
				if (name === "OPENAI_API_KEY") return openaiKey(env);
				if (name === "GEMINI_API_KEY") return geminiKey(env);
				return setting(env, name);
			},
			async fileExists() {
				return false;
			},
		},
	});
	models.setProvider(ai.provider);
	models.setProvider(openaiProvider());
	models.setProvider(googleProvider());
	return { ai, models };
}

/** The model a new session starts with, and a description of it for /info. */
export function pickModel(env: Env) {
	const provider = pickProvider(env);
	const modelId = setting(env, "MODEL_ID") ?? DEFAULT_MODEL[provider];
	const { ai, models } = buildModels(env);
	if (provider === "workers-ai") {
		return { provider, modelId, model: ai(modelId as Parameters<typeof ai>[0]) };
	}
	const model = models.getModel(provider, modelId);
	if (!model) {
		const known = models.getModels(provider).map((m) => m.id).join(", ");
		throw new Error(`Model "${modelId}" is not available for ${provider}. Try one of: ${known}`);
	}
	return { provider, modelId, model };
}
