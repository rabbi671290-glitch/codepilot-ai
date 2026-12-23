# CodePilot AI
Browser-based coding workspace: AI chat through an OpenAI-compatible API, isolated workspace file explorer/editor, and restricted terminal endpoint.

## Run
Requires Node.js 20+.
```bash
npm install
cp .env.example .env
# Edit .env with your provider endpoint, API key and model
npm start
```
Visit http://localhost:3000.

## Deployment
Deploy as a Node.js web service. Configure `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, and optionally `ENABLE_TERMINAL` in the host's environment settings. Use persistent disk storage if the host's filesystem is ephemeral. Free tiers may sleep or have resource limits.

## Important limitations and safety
This is a functional starter platform, not yet a fully autonomous production agent. AI chat does not automatically execute model-suggested file edits; review and apply code in the editor. GitHub OAuth, multi-user accounts, model discovery, live preview, and automatic agent tool-calling are not included in this release.
Keep the API key server-side. Do not expose this service publicly without authentication and per-user isolation. Terminal is disabled by default; if enabled, it has a small command allowlist but is not a hardened sandbox. Do not run it on a public multi-user deployment.
