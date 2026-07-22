// Webhook for VAPI voice-assistant tool calls (part 3: agent voice).
// Point the VAPI assistant's tool server URL at <ngrok-url>/api/vapi/tools.
// Dispatches each tool call to the same /api/goals and /api/tasks routes the UI and chat agent use.

type VapiToolCall = {
  id: string;
  name?: string;
  arguments?: unknown;
  function?: { name?: string; arguments?: unknown };
};

function parseArgs(raw: unknown): Record<string, unknown> {
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return (raw as Record<string, unknown>) ?? {};
}

export async function POST(request: Request) {
  const payload = await request.json() as { message?: { type?: string; toolCallList?: VapiToolCall[]; toolCalls?: VapiToolCall[] } };
  const calls = payload.message?.toolCallList ?? payload.message?.toolCalls ?? [];
  const origin = new URL(request.url).origin;

  const call = async (path: string, method: string, body?: unknown) => {
    const res = await fetch(`${origin}${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return res.json();
  };

  const results = [];
  for (const toolCall of calls) {
    const name = toolCall.function?.name ?? toolCall.name ?? "";
    const args = parseArgs(toolCall.function?.arguments ?? toolCall.arguments);
    let result: unknown;
    try {
      switch (name) {
        case "get_goals":
          result = await call("/api/goals", "GET");
          break;
        case "create_goal":
          result = await call("/api/goals", "POST", { title: args.title, description: args.description ?? "" });
          break;
        case "create_task":
          result = await call("/api/tasks", "POST", {
            goalId: args.goalId,
            title: args.title,
            notes: args.notes ?? "",
            dueDate: args.dueDate ?? null,
          });
          break;
        case "complete_task":
          result = await call("/api/tasks", "PATCH", { id: args.id, completed: args.completed ?? true });
          break;
        case "delete_task":
          result = await call("/api/tasks", "DELETE", { id: args.id });
          break;
        default:
          result = { error: `Unknown tool: ${name}` };
      }
    } catch (error) {
      result = { error: error instanceof Error ? error.message : "Tool execution failed" };
    }
    results.push({ toolCallId: toolCall.id, result: JSON.stringify(result) });
  }

  return Response.json({ results });
}
