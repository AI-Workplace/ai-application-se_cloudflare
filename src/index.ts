import { DurableObject } from "cloudflare:workers";
import { Workspace } from "@cloudflare/computer";
import { createPiTools } from "@cloudflare/computer/tools/pi-ai";
import { createRegistry, Harness } from "@earendil-works/pi-durable";
import { PiHarness } from "agents/harness/pi";
import { Lifecycle } from "agents/lifecycle";
import { routeAgentRequest } from "agents/routing";
import { WebSockets } from "agents/websockets";
import { buildModels, pickModel, setting } from "./models";
import { CHAT_PAGE } from "./ui";

export class Assistant extends DurableObject<Env> {
	readonly registry = createRegistry();

	// Tools: a durable filesystem in the object's SQLite database
	readonly workspace = new Workspace({ storage: this.ctx.storage });

	// Which provider and model a new session starts with (OpenAI, Gemini or Workers AI)
	readonly choice = pickModel(this.env);

	// Harness: the Pi agent loop, with the workspace as its tools
	readonly harness = new PiHarness({
		harness: ({ storage, context, onWake }) => {
			const { tools, execute } = createPiTools({ workspace: this.workspace });
			this.registry.install({
				name: "workspace",
				tools: tools.map((tool) => ({
					...tool,
					async execute(args, api, ctx) {
						const { content, isError } = await execute(
							{ id: api.callId, name: tool.name, arguments: args },
							{ abortSignal: ctx.abortSignal },
						);
						return { output: content, isError };
					},
				})),
			});
			const { models } = buildModels(this.env);
			return Harness.open(
				storage,
				{ models, registry: this.registry, onWake },
				context,
			);
		},
		defaults: { model: this.choice.model },
	});

	// Capability: clients send prompts and get replies over WebSockets
	readonly webSockets = new WebSockets({
		handlers: {
			onMessage: async (connection, message) => {
				try {
					const { status, text } = await this.harness.prompt(String(message));
					connection.send(
						text ?? `The model did not answer (${status}). Check your API key and model name.`,
					);
				} catch (error) {
					connection.send(`Error: ${error instanceof Error ? error.message : String(error)}`);
				}
			},
		},
	});

	// Runtime: the Lifecycle starts the harness and capabilities and handles
	// fetch/alarm/WebSocket events. Don't define fetch() or alarm() yourself.
	readonly lifecycle = Lifecycle.install(this)
		.use(this.harness)
		.use(this.webSockets);

	// POST = send a prompt, GET = read the transcript, GET ?info = active model
	async onRequest(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (request.method === "GET" && url.searchParams.has("info")) {
			return Response.json({ provider: this.choice.provider, model: this.choice.modelId });
		}
		if (request.method !== "POST") {
			return Response.json(await this.harness.messages());
		}
		try {
			const { status, text } = await this.harness.prompt(await request.text());
			return Response.json(
				status === "done"
					? { status, text }
					: {
							status,
							text,
							hint: `The ${this.choice.provider} model (${this.choice.modelId}) did not answer. Check the API key, the model name and your quota.`,
						},
			);
		} catch (error) {
			return Response.json(
				{ status: "error", error: error instanceof Error ? error.message : String(error) },
				{ status: 502 },
			);
		}
	}
}

/** If AUTH_TOKEN is set, require it as a Bearer header or ?token= on agent requests. */
function authorized(request: Request, env: Env): boolean {
	const expected = setting(env, "AUTH_TOKEN");
	if (!expected) return true;
	const header = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
	const query = new URL(request.url).searchParams.get("token");
	return header === expected || query === expected;
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname === "/") {
			return new Response(CHAT_PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
		}
		if (url.pathname === "/health") {
			try {
				const { provider, modelId } = pickModel(env);
				return Response.json({ ok: true, provider, model: modelId });
			} catch (error) {
				return Response.json(
					{ ok: false, error: error instanceof Error ? error.message : String(error) },
					{ status: 500 },
				);
			}
		}
		if (url.pathname.startsWith("/agents/") && !authorized(request, env)) {
			return new Response("Unauthorized", { status: 401 });
		}
		return (
			(await routeAgentRequest(request, env)) ??
			new Response("Not found", { status: 404 })
		);
	},
} satisfies ExportedHandler<Env>;
