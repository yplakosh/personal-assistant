import { createTool } from "@mastra/core/tools";
import { z } from "zod";

const API_URL = process.env.STILLDAY_API_URL ?? "http://localhost:3000";

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { "content-type": "application/json" },
    ...init,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `Stillday API error ${res.status}`);
  return body;
}

export const getGoals = createTool({
  id: "get_goals",
  description:
    "List all goals, each with its tasks (id, title, notes, dueDate, completed). Call this first whenever you need the user's current state — there is no separate task-list endpoint.",
  inputSchema: z.object({}),
  execute: async () => api("/api/goals"),
});

export const createGoal = createTool({
  id: "create_goal",
  description: "Create a new goal.",
  inputSchema: z.object({
    title: z.string().max(120),
    description: z.string().max(500).optional(),
  }),
  execute: async ({ title, description }) =>
    api("/api/goals", { method: "POST", body: JSON.stringify({ title, description: description ?? "" }) }),
});

export const updateGoal = createTool({
  id: "update_goal",
  description: "Rename a goal or change its description. Title is required (it replaces the old one).",
  inputSchema: z.object({
    id: z.string(),
    title: z.string().max(120),
    description: z.string().max(500).optional(),
  }),
  execute: async ({ id, title, description }) =>
    api("/api/goals", { method: "PATCH", body: JSON.stringify({ id, title, description: description ?? "" }) }),
});

export const deleteGoal = createTool({
  id: "delete_goal",
  description: "Delete a goal and all of its tasks. Confirm with the user before calling this.",
  inputSchema: z.object({ id: z.string() }),
  execute: async ({ id }) => api("/api/goals", { method: "DELETE", body: JSON.stringify({ id }) }),
});

export const createTask = createTool({
  id: "create_task",
  description: "Add a task to a goal. Get the goalId from get_goals first. dueDate is YYYY-MM-DD.",
  inputSchema: z.object({
    goalId: z.string(),
    title: z.string().max(160),
    notes: z.string().max(1000).optional(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
  execute: async ({ goalId, title, notes, dueDate }) =>
    api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({ goalId, title, notes: notes ?? "", dueDate: dueDate ?? null }),
    }),
});

export const completeTask = createTool({
  id: "complete_task",
  description: "Mark a task complete (or un-complete). Only toggles completion — use update_task to edit fields.",
  inputSchema: z.object({
    id: z.string(),
    completed: z.boolean().default(true),
  }),
  execute: async ({ id, completed }) =>
    api("/api/tasks", { method: "PATCH", body: JSON.stringify({ id, completed }) }),
});

export const updateTask = createTool({
  id: "update_task",
  description:
    "Edit a task's title, notes, or due date. Title is required and replaces the old one, so pass the existing title if only changing notes/dueDate.",
  inputSchema: z.object({
    id: z.string(),
    title: z.string().max(160),
    notes: z.string().max(1000).optional(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  }),
  execute: async ({ id, title, notes, dueDate }) =>
    api("/api/tasks", {
      method: "PATCH",
      body: JSON.stringify({ id, title, notes: notes ?? "", dueDate: dueDate ?? null }),
    }),
});

export const deleteTask = createTool({
  id: "delete_task",
  description: "Delete a task. Confirm with the user before calling this.",
  inputSchema: z.object({ id: z.string() }),
  execute: async ({ id }) => api("/api/tasks", { method: "DELETE", body: JSON.stringify({ id }) }),
});

export const requestCall = createTool({
  id: "request_call",
  description:
    "Place a phone call to the user via VAPI so the voice coach can talk to them. Use when the user asks to be called (e.g. 'call me to check in').",
  inputSchema: z.object({
    reason: z.string().describe("Short context for why the call is happening, e.g. 'evening check-in'").optional(),
  }),
  execute: async ({ reason }) => {
    const apiKey = process.env.VAPI_API_KEY;
    const assistantId = process.env.VAPI_ASSISTANT_ID;
    const phoneNumberId = process.env.VAPI_PHONE_NUMBER_ID;
    if (!apiKey || !assistantId || !phoneNumberId) {
      return { ok: false, error: "VAPI is not configured yet (need VAPI_API_KEY, VAPI_ASSISTANT_ID, VAPI_PHONE_NUMBER_ID in mastra/.env)." };
    }
    // the user's number is a per-machine app setting (chat panel → phone field), env is the fallback
    const settings = await api("/api/settings").catch(() => ({})) as { phoneNumber?: string };
    const userNumber = settings.phoneNumber || process.env.USER_PHONE_NUMBER;
    if (!userNumber) {
      return { ok: false, error: "No phone number set. Ask the user to add their number in the chat panel's phone field first." };
    }
    const res = await fetch("https://api.vapi.ai/call", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        assistantId,
        phoneNumberId,
        customer: { number: userNumber },
        assistantOverrides: reason ? { variableValues: { reason } } : undefined,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: `VAPI error ${res.status}: ${JSON.stringify(body)}` };
    return { ok: true, callId: (body as { id?: string }).id };
  },
});

export const stilldayTools = {
  getGoals,
  createGoal,
  updateGoal,
  deleteGoal,
  createTask,
  completeTask,
  updateTask,
  deleteTask,
  requestCall,
};
