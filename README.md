# Twiggy Genie
Food ordering for AI assistants over MCP. Live: https://twiggy-genie-lake-mu.vercel.app

## Setup
`npm install`, copy `.env.example` to `.env.local`, `npx drizzle-kit push`, `npx tsx --env-file=.env.local scripts/seed.ts`, `npm run dev`. Tests: `npx vitest run`.

## Test login and MCP
    curl -X POST https://twiggy-genie-lake-mu.vercel.app/api/eval/token -H "Content-Type: application/json" -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

MCP endpoint: `/mcp` (Streamable HTTP), header `Authorization: Bearer <token>`.

## Feature status
- Deployed: M1 auth and profile, M2 commerce API, M3 MCP server (8 tools listed in MCP Inspector), M5 guardrails in code
- After the deadline: changed Gemini model, added a timeout, tightened the yes check; tested one full order locally
- Partial: M4 Genie (fixed after the deadline, lightly tested), M6 evals (script only, no results)
- Not done: G1 streaming, G2 preference memory, G3 live tracking, bonus

## AI usage log
Claude (AI assistant) planned the design and wrote most of the code and docs. I set up the services, ran and deployed the project.
