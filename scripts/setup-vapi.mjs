#!/usr/bin/env node
// One-shot VAPI setup: creates (or updates) the Stillday voice coach assistant
// with tool definitions pointing at your tunnel URL.
//
// Usage:
//   VAPI_API_KEY=... node scripts/setup-vapi.mjs https://xxxx.ngrok-free.app
//
// Re-run with a new ngrok URL anytime — if VAPI_ASSISTANT_ID is set it updates
// the existing assistant instead of creating a new one.
//
// Env (reads mastra/.env too):
//   VAPI_API_KEY        required
//   VAPI_ASSISTANT_ID   optional — update instead of create
//   VAPI_MODEL_PROVIDER optional, default "openai"
//   VAPI_MODEL          optional, default "gpt-4o-mini" (safe default on VAPI's free tier;
//                       switch to an Anthropic model if your VAPI account has it enabled)

import { readFileSync } from "node:fs";

// crude .env loader so the script works standalone
try {
  for (const line of readFileSync(new URL("../mastra/.env", import.meta.url), "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]] && m[2]) process.env[m[1]] = m[2];
  }
} catch {}

const API_KEY = process.env.VAPI_API_KEY;
const TUNNEL_URL = process.argv[2];
if (!API_KEY || !TUNNEL_URL) {
  console.error("Usage: VAPI_API_KEY=... node scripts/setup-vapi.mjs https://<your-ngrok-url>");
  process.exit(1);
}
const SERVER_URL = `${TUNNEL_URL.replace(/\/$/, "")}/api/vapi/tools`;

const SYSTEM_PROMPT = `You are the Stillday coach — a calm, warm accountability partner speaking with the user on the phone.
The user tracks goals and tasks in the Stillday app; your tools read and write that data.
Rules:
- Call get_goals before answering any question about their goals or tasks. Never invent data.
- Keep every reply to one or two short spoken sentences. No lists, no markdown.
- When they mention something to do, offer to add it as a task under the right goal.
- When they report progress, mark the task complete and acknowledge briefly.
- Suggest at most one next action at a time.`;

const tool = (name, description, properties = {}, required = []) => ({
  type: "function",
  function: {
    name,
    description,
    parameters: { type: "object", properties, required },
  },
  server: { url: SERVER_URL },
});

const assistant = {
  name: "Stillday Coach",
  firstMessage: "Hey, it's your Stillday coach. How's it going?",
  model: {
    provider: process.env.VAPI_MODEL_PROVIDER ?? "openai",
    model: process.env.VAPI_MODEL ?? "gpt-4o-mini",
    messages: [{ role: "system", content: SYSTEM_PROMPT }],
    tools: [
      tool("get_goals", "List all of the user's goals with their tasks (ids, titles, due dates, completed). Call this before answering anything about their goals or tasks."),
      tool(
        "create_task",
        "Add a task to a goal. Get the goalId from get_goals first.",
        {
          goalId: { type: "string", description: "Id of the goal, from get_goals" },
          title: { type: "string" },
          notes: { type: "string" },
          dueDate: { type: "string", description: "YYYY-MM-DD" },
        },
        ["goalId", "title"],
      ),
      tool(
        "complete_task",
        "Mark a task as done. Get the task id from get_goals.",
        { id: { type: "string" }, completed: { type: "boolean" } },
        ["id"],
      ),
      tool(
        "create_goal",
        "Create a new goal when nothing existing fits.",
        { title: { type: "string" }, description: { type: "string" } },
        ["title"],
      ),
    ],
  },
};

const existingId = process.env.VAPI_ASSISTANT_ID;
const res = await fetch(`https://api.vapi.ai/assistant${existingId ? `/${existingId}` : ""}`, {
  method: existingId ? "PATCH" : "POST",
  headers: { authorization: `Bearer ${API_KEY}`, "content-type": "application/json" },
  body: JSON.stringify(assistant),
});
const body = await res.json();
if (!res.ok) {
  console.error(`VAPI error ${res.status}:`, JSON.stringify(body, null, 2));
  process.exit(1);
}
console.log(`${existingId ? "Updated" : "Created"} assistant: ${body.id}`);
console.log(`Tool server URL: ${SERVER_URL}`);

const numbers = await (await fetch("https://api.vapi.ai/phone-number", {
  headers: { authorization: `Bearer ${API_KEY}` },
})).json();
if (Array.isArray(numbers) && numbers.length) {
  for (const n of numbers) console.log(`Phone number: ${n.number ?? "(sip)"} — id ${n.id}`);
} else {
  console.log("No phone numbers yet — use the dashboard web-call button to talk to the assistant, or add a free VAPI number for real calls.");
}

console.log(`\nAdd to mastra/.env for outbound calls:\n  VAPI_ASSISTANT_ID=${body.id}`);
