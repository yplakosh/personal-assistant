// Proxies the chat UI to the Mastra coach agent (mastra/ project, `npm run dev` on :4111).
// Keeps the browser same-origin and hides the agent server URL from the client.

const MASTRA_URL =
  (globalThis as { process?: { env?: Record<string, string> } }).process?.env?.MASTRA_URL ||
  "http://localhost:4111";

export async function POST(request: Request) {
  const { message } = await request.json() as { message?: string };
  if (!message || typeof message !== "string") {
    return Response.json({ error: "Say something first" }, { status: 400 });
  }

  try {
    const res = await fetch(`${MASTRA_URL}/api/agents/coach/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: message }],
        // server-side conversation memory — survives page reloads
        memory: { thread: "stillday-chat", resource: "user" },
      }),
    });
    const body = await res.json() as { text?: string; error?: string };
    if (!res.ok) {
      return Response.json(
        { error: body.error || `Coach agent error (${res.status})` },
        { status: 502 },
      );
    }
    return Response.json({ reply: body.text ?? "…" });
  } catch {
    return Response.json(
      { error: "Can't reach the coach — is the Mastra server running? (cd mastra && npm run dev)" },
      { status: 502 },
    );
  }
}
