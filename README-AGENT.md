# Stillday — Agent chat & voice (parts 2 + 3)

Part 1 (goals/tasks CRUD + UI) is the Next.js app in the repo root — see `README.md`.
This doc covers the Mastra coach agent (`mastra/`) and the VAPI voice wiring.

## Architecture in one paragraph

The Next.js app owns the data: SQLite (local D1) behind `/api/goals` and `/api/tasks`.
The Mastra agent (`mastra/`) never touches the DB — its tools call those REST routes over HTTP.
VAPI runs the voice conversation in the cloud and calls back into `/api/vapi/tools`
(through an ngrok tunnel) to read/write the same data. So chat, voice, and the UI
always agree, because there is exactly one source of truth.

## Run it

```bash
# terminal 1 — the app + API (port 3000)
npm install && npm run dev

# terminal 2 — the agent (port 4111)
cd mastra
npm install
# put your real key in mastra/.env: ANTHROPIC_API_KEY=sk-ant-...
npm run dev
```

Open http://localhost:4111 — Mastra Studio has a built-in chat with the `coach`
agent. **That's the chat UI for the demo.** Talk to it: "add 'buy running shoes'
to my fitness goal", "what should I focus on today?", etc. Changes appear live
in the app at http://localhost:3000.

## Agent tools (all wrap the Next.js REST API)

| Tool | Endpoint |
|---|---|
| `get_goals` | GET `/api/goals` (goals with nested tasks) |
| `create_goal` / `update_goal` / `delete_goal` | POST / PATCH / DELETE `/api/goals` |
| `create_task` / `update_task` / `complete_task` / `delete_task` | POST / PATCH / PATCH / DELETE `/api/tasks` |
| `request_call` | POST `https://api.vapi.ai/call` (outbound coaching call) |

## Voice (VAPI) setup — ~10 min once you have an account

1. Sign up at https://dashboard.vapi.ai (free tier is fine). Grab your **private API key**
   and put it in `mastra/.env` as `VAPI_API_KEY=...`.
2. Start a tunnel: `ngrok http 3000` → note the `https://xxxx.ngrok-free.app` URL.
3. Create the assistant with one command (no dashboard clicking):

   ```bash
   node scripts/setup-vapi.mjs https://xxxx.ngrok-free.app
   ```

   It creates the "Stillday Coach" assistant with the coach prompt and the four
   voice tools (`get_goals`, `create_task`, `complete_task`, `create_goal`)
   pointed at `<tunnel>/api/vapi/tools`, then prints the assistant id — copy it
   into `mastra/.env` as `VAPI_ASSISTANT_ID`. The webhook at
   `app/api/vapi/tools/route.ts` handles all of these plus `delete_task`.
4. **Inbound**: buy/attach a free VAPI number → call it. **No number?** Use the
   dashboard's "Talk to assistant" web call button — works for the demo.
5. **Outbound** ("app calls you"): set `VAPI_PHONE_NUMBER_ID` in `mastra/.env`,
   and enter **your own phone number in the chat panel's phone field** (top of
   the coach chat — stored per-machine in the local DB, so each of us can use
   our own). Then tell the chat agent "call me" — it uses the `request_call`
   tool. `USER_PHONE_NUMBER` in `mastra/.env` still works as a fallback.

⚠️ ngrok URLs change on every restart — just re-run `scripts/setup-vapi.mjs`
with the new URL (with `VAPI_ASSISTANT_ID` set it updates in place).

## Demo script (2 min)

1. Show the app UI: one goal, a few tasks.
2. Chat (Mastra Studio): "I finished the landing page, and remind me to email the judges tomorrow."
   → agent completes one task, creates another → refresh the UI, both changed.
3. Voice: call the assistant, say "add buy coffee to my errands" → task appears in the UI.
4. Finale: in chat, "call me to check in tonight" → your phone rings.
