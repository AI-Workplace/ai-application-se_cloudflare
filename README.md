<p align="center">
  <b style="font-size:28px">my-agent ☁️🤖</b>
</p>
<p align="center">
 a durable AI agent on Cloudflare that remembers, keeps files, and runs on your OpenAI key, your Gemini key, or free Workers AI
</p>

<p align="center">
  <a href="#run-it"><img alt="Node" src="https://img.shields.io/badge/node-22.19%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" /></a>
  <a href="#architecture"><img alt="Cloudflare" src="https://img.shields.io/badge/cloudflare-durable%20objects-f6821f?style=flat-square&logo=cloudflare&logoColor=white" /></a>
  <a href="#models-and-api-keys"><img alt="Models" src="https://img.shields.io/badge/models-openai%20%C2%B7%20gemini%20%C2%B7%20workers%20ai-7c5cff?style=flat-square" /></a>
  <a href="#services"><img alt="Channels" src="https://img.shields.io/badge/channels-http%20%C2%B7%20websocket%20%C2%B7%20web%20chat-3FCF8E?style=flat-square" /></a>
  <a href="#put-it-online"><img alt="Server" src="https://img.shields.io/badge/server-none%20to%20run-646CFF?style=flat-square" /></a>
</p>


> **⚠️ Honest framing.** my-agent is a small starter project built from the Cloudflare Agents quick start (https://developers.cloudflare.com/agents/). It is one agent class, not a finished product. The code type-checks, bundles for Cloudflare Workers, and was run locally to confirm that the model choice, the `/health` and `?info` routes, the token check and the web chat page work. It has **not** been tested with a real OpenAI or Gemini key, so no live model answer was seen, and it has not been deployed. Pi Durable, the agent loop underneath, is marked experimental by Cloudflare and may change between releases.


## Table of contents

1. [Run it](#run-it)
2. [Put it online](#put-it-online)
3. [Using my-agent](#using-my-agent)
4. [Models and API keys](#models-and-api-keys)
5. [Configuration](#configuration)
6. [Services](#services)
7. [Limits and costs](#limits-and-costs)
8. [Architecture](#architecture)
9. [Design decisions](#design-decisions)
10. [Project layout](#project-layout)
11. [Testing](#testing)
12. [Local development](#local-development)
13. [Extending](#extending)
14. [Troubleshooting](#troubleshooting)
15. [Known limitations](#known-limitations)
16. [Credits](#credits)



## Run it

You need **Node.js 22.19 or newer** and a free [Cloudflare](https://dash.cloudflare.com/sign-up) account. There is no server of your own to run: Cloudflare hosts the agent.

**1. Install.**

```bash
npm install                    # also generates worker-configuration.d.ts
cp .dev.vars.example .dev.vars # put your OpenAI and/or Gemini key in it (optional)
npm run dev                    # http://localhost:8787
```

**2. Open the chat.** Go to **http://localhost:8787** and type a message. The first time, Wrangler asks you to log in to Cloudflare, because the Workers AI binding runs remotely.

| Setup | Result |
| --- | --- |
| Nothing else | Free Workers AI model answers, no key needed |
| `OPENAI_API_KEY` in `.dev.vars` | The agent answers with OpenAI |
| `GEMINI_API_KEY` in `.dev.vars` | The agent answers with Gemini |
| Both keys | OpenAI is used unless you set `MODEL_PROVIDER=google` |
| Plus `AUTH_TOKEN` | Only callers who send the token can reach the agent |

Check which model is active at any time:

```bash
curl http://localhost:8787/health
# {"ok":true,"provider":"openai","model":"gpt-4.1-mini"}
```



## Put it online

Two things go online: the secrets (your keys) and the Worker. **Secrets first**, so the first request already has a model.

```bash
npx wrangler login
npx wrangler secret put OPENAI_API_KEY     # skip what you do not use
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put AUTH_TOKEN         # strongly recommended, any long random string
npm run deploy
```

Your agent is then at `https://my-agent.<your-subdomain>.workers.dev`. Open that address for the chat page, and use `/agents/assistant/<name>` for the API.

### Good to know

- **Set `AUTH_TOKEN` before sharing the address.** Without it anyone who knows the URL can use your agent, and your OpenAI or Gemini key pays for it.
- **Keys are secrets, not variables.** Use `wrangler secret put` (or `.dev.vars` locally). Never put a key in `wrangler.jsonc`.
- **Changing a secret** needs no redeploy for new requests, but run `npm run deploy` after changing code or `wrangler.jsonc`.
- **Use `https://`** for the live address. Browsers only allow secure WebSockets there, and the chat page switches to `wss` by itself.



## Using my-agent

| Step | Who | What happens |
| --- | --- | --- |
| 1 | You | Open the site, or call the API with `curl` |
| 2 | You | Type a message. The agent named `demo` answers |
| 3 | my-agent | The model may call file tools to read, write and edit files in the agent's own workspace |
| 4 | You | Ask a follow-up. The agent remembers the conversation and its files |
| 5 | You | Change the agent name at the top of the page to talk to a different, empty agent |

**Things to try**

- `Write a haiku about Durable Objects to haiku.md, then list the files.`
- Then, in the same agent: `What is in haiku.md? Change it to be about the sea.`
- Switch the agent name to `other` and ask `list the files`. It is empty, because each name is a separate agent
- Close the tab, come back, and the transcript is still there

**API**

```bash
curl -X POST http://localhost:8787/agents/assistant/demo -d "What is 47 times 19?"
curl http://localhost:8787/agents/assistant/demo            # the transcript
curl "http://localhost:8787/agents/assistant/demo?info"     # provider and model in use
npx wscat -c ws://localhost:8787/agents/assistant/demo      # live WebSocket chat
```

With `AUTH_TOKEN` set, add `-H "Authorization: Bearer <token>"` to `curl`, or `?token=<token>` to a WebSocket address.



## Models and API keys

| Provider | Key variable | Default model | Notes |
| --- | --- | --- | --- |
| OpenAI | `OPENAI_API_KEY` | `gpt-4.1-mini` | Billed to your OpenAI account |
| Google Gemini | `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | `gemini-2.5-flash` | Key from Google AI Studio |
| Workers AI | none | `@cf/deepseek-ai/deepseek-v4.1-flash-1017` | Uses the `AI` binding, billed by Cloudflare |

**How the provider is chosen.** `MODEL_PROVIDER` can be `auto` (default), `openai`, `google` or `workers-ai`. In `auto`, OpenAI is used if its key is set, otherwise Gemini if its key is set, otherwise Workers AI. If you name a provider whose key is missing, the agent says so instead of silently using another one.

**Choosing a model.** Set `MODEL_ID`, for example `gpt-4.1`, `gpt-5-mini`, `gemini-2.5-pro`. A wrong name returns an error that lists the valid names for that provider.

**Which model is answering?** `GET /health` shows it, and so does `?info` on any agent.

**A model is picked when a new agent session starts.** To change the model for an agent that already has a conversation, use a new agent name.



## Configuration

Settings are environment variables. Locally they live in `.dev.vars` (copy `.dev.vars.example`). In production, secrets use `wrangler secret put` and plain settings go in `wrangler.jsonc` under `vars`.

| Variable | Default | Why |
| --- | --- | --- |
| `OPENAI_API_KEY` | empty | OpenAI key. Secret |
| `GEMINI_API_KEY` | empty | Gemini key. `GOOGLE_API_KEY` also works. Secret |
| `MODEL_PROVIDER` | `auto` | `auto`, `openai`, `google` or `workers-ai` |
| `MODEL_ID` | provider default | Overrides the model name |
| `AUTH_TOKEN` | empty | If set, every `/agents/...` request must send it. Secret |

`wrangler.jsonc` also holds the `AI` binding, the `Assistant` Durable Object and its SQLite storage. `compatibility_date` is `2026-12-11` and `nodejs_compat` must stay on.



## Services

| Path | Purpose |
| --- | --- |
| `/` | Web chat page that talks to the agent over a WebSocket |
| `/health` | Shows the active provider and model, or the configuration error |
| `/agents/assistant/<name>` | `POST` sends a prompt, `GET` returns the transcript, `GET ?info` shows the model, WebSocket upgrades open a live chat |

Commands you run yourself:

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the Worker locally on port 8787 |
| `npm run deploy` | Deploy to Cloudflare |
| `npm run types` | Regenerate `worker-configuration.d.ts` after changing `wrangler.jsonc` |
| `npm run typecheck` | Type-check everything |
| `npm run bundle-check` | Build the Worker bundle without deploying |



## Limits and costs

- **Model cost:** OpenAI and Gemini calls are billed by those companies to your key. Workers AI is billed by Cloudflare. Check current pricing before sharing the address.
- **Bundle size:** the Worker is about 5.9 MB (about 1 MB gzipped), which is under Cloudflare's published Workers limits at the time of writing. Check your plan if deploy complains about size.
- **Storage:** each agent keeps its transcript and files in its own SQLite database inside its Durable Object.
- **One prompt at a time per agent:** the page disables Send while waiting for an answer.
- **Experimental core:** the Pi harness API can change in minor releases, so keep the package versions in `package-lock.json`.



## Architecture

```mermaid
flowchart LR
    U[Browser chat page<br/>curl, wscat] -->|HTTP or WebSocket| W[Worker<br/>routing and token check]
    W -->|/agents/assistant/name| DO[Assistant<br/>Durable Object]
    DO --> H[Pi harness<br/>agent loop]
    H -->|tools| WS[(Workspace files<br/>SQLite)]
    H -->|model calls| M{Model provider}
    M --> OA[OpenAI]
    M --> GE[Gemini]
    M --> WA[Workers AI]
```

**What happens in one message**

1. The Worker checks the token (if `AUTH_TOKEN` is set) and routes the request to the agent with that name.
2. The agent's Lifecycle hands the prompt to the Pi harness.
3. The harness calls the chosen model. The model may call workspace tools to read or write files.
4. The transcript is saved in the agent's database, so a run survives the object being evicted from memory.
5. The answer goes back over HTTP or the WebSocket.



## Design decisions

- **No server of your own.** One Worker and one Durable Object class. Nothing runs on a machine you maintain.
- **One agent per name.** `/agents/assistant/<name>` gives each name its own memory and files.
- **Three providers, one switch.** Keys are read from the Worker environment and handed to the model layer, so the same code runs on OpenAI, Gemini or Workers AI.
- **Clear errors over silent fallbacks.** A wrong provider, a missing key or an unknown model name returns a message that says what to fix.
- **Optional token, off by default.** `AUTH_TOKEN` keeps the quick start easy but lets you lock the agent with one setting.
- **Keys never leave the Worker.** The chat page and the API never see them.
- **The Lifecycle owns `fetch` and `alarm`.** The agent class does not define them. Custom HTTP goes in `onRequest`.



## Project layout

```
my-agent/
├── src/
│   ├── index.ts               # Worker entry and the Assistant Durable Object
│   ├── models.ts              # OpenAI, Gemini and Workers AI selection
│   ├── ui.ts                  # the web chat page
│   └── env.d.ts               # types for secrets and settings
├── wrangler.jsonc             # AI binding, Durable Object, settings
├── .dev.vars.example          # local keys template
├── tsconfig.json
├── package.json, package-lock.json
└── README.md
```

| Path | Role |
| --- | --- |
| `src/index.ts` | Routes requests, checks the token, runs the harness, workspace and WebSockets |
| `src/models.ts` | Picks the provider and model and registers all three providers |
| `src/ui.ts` | The page served at `/` |



## Testing

`npm run typecheck` checks the types and `npm run bundle-check` builds the Worker bundle. Beyond that, the Worker was run locally with Wrangler.

| Check | Result |
| --- | --- |
| Type-check | Passes |
| Bundle for Workers with OpenAI and Gemini providers | Builds |
| `/health` with a fake OpenAI key | Reports provider `openai`, model `gpt-4.1-mini` |
| `/health` with only a Gemini key | Reports provider `google`, model `gemini-2.5-flash` |
| Unknown `MODEL_ID` | Returns an error listing valid model names |
| `AUTH_TOKEN` set, no token sent | `401`; with the token, the request goes through |
| `/` | Serves the chat page |
| Prompt with a fake key | Returns `status: unanswered` with a hint, no crash |

**Not tested:** a real answer from OpenAI, Gemini or Workers AI (needs a valid key or Cloudflare login and network access), the workspace file tools in a live conversation, the chat page in a browser, and deployment.

A quick manual check after any change:

1. Run `npm run dev` and open `/health`. It should show the provider you expect.
2. Send `What is 47 times 19? Reply with the number only.` and expect `893`.
3. Ask it to write a file, then list files, then restart `npm run dev` and ask again. The file should still be there.



## Local development

```bash
npm install
npm run dev          # hot reload on :8787
npm run typecheck
```

- Edit `src/` and Wrangler reloads on its own.
- Run `npm run types` after any change to `wrangler.jsonc`.
- `.dev.vars` is ignored by git. Never commit it.
- Local Durable Object data lives in `.wrangler/`. Delete that folder to start fresh.



## Extending

- **Add a tool** — see the Pi extensions page: https://developers.cloudflare.com/agents/harnesses/pi/extensions/
- **Change the system model list** — edit `DEFAULT_MODEL` in `src/models.ts`.
- **Add a provider** — import its provider from `@earendil-works/pi-ai/providers/<name>` and register it in `buildModels`.
- **Run on a schedule** — add the Scheduler capability: https://developers.cloudflare.com/agents/runtime/capabilities/scheduler/
- **Add Slack, email or voice** — the docs have one example agent for each: https://developers.cloudflare.com/agents/
- **Restyle the chat** — the CSS variables at the top of `src/ui.ts`.



## Troubleshooting

| Problem | Fix |
| --- | --- |
| `/health` says `MODEL_PROVIDER=openai but OPENAI_API_KEY is not set` | Add the key to `.dev.vars`, or run `wrangler secret put OPENAI_API_KEY` in production |
| `/health` says a model is not available | Use a model name from the list in the message, or remove `MODEL_ID` |
| Replies say `unanswered` | The model call failed. Check the key, the model name and your account quota |
| The agent uses Workers AI although I set a key | The key is empty or in the wrong place. Local keys go in `.dev.vars`, production keys in `wrangler secret put`. Restart `npm run dev` |
| `401 Unauthorized` | `AUTH_TOKEN` is set. Send `Authorization: Bearer <token>`, or `?token=` for WebSockets, or type it in the page's token box |
| The chat page says `disconnected` | Check the agent name and token, and that the Worker is running |
| Wrangler asks to log in | Workers AI runs remotely. Run `npx wrangler login` |
| Types are missing (`Env` not found) | Run `npm run types` |
| Changed the model but the agent still uses the old one | An existing session keeps its model. Use a new agent name |
| `Do not define fetch() or alarm()` style errors | The Lifecycle owns them. Put HTTP code in `onRequest` |



## Known limitations

- Not tested with a real OpenAI or Gemini key, and not deployed.
- The agent's model is fixed when its session starts. There is no per-message model switch.
- The chat page shows the final answer only, not streaming text or tool calls.
- One shared `AUTH_TOKEN` for everyone. There are no user accounts.
- Default model names (`gpt-4.1-mini`, `gemini-2.5-flash`) were chosen for cost and availability and may be retired by the providers. Set `MODEL_ID` if so.
- Pi Durable is experimental. The Pi packages resolved to 1.9.x, which is what the installed `agents` release expects, although the docs text still says 1.8.0.



## Credits

Built on the [Cloudflare Agents SDK](https://developers.cloudflare.com/agents/), [Cloudflare Workers](https://workers.cloudflare.com), [Durable Objects](https://developers.cloudflare.com/durable-objects/), [Workers AI](https://developers.cloudflare.com/workers-ai/), [Pi](https://pi.dev/), [OpenAI](https://platform.openai.com) and [Google Gemini](https://ai.google.dev).
