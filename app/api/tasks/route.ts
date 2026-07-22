import { cleanText, database, ensureSchema, jsonError } from "../../../db/runtime";

export async function POST(request: Request) {
  await ensureSchema();
  const body = await request.json() as Record<string, unknown>;
  const goalId = cleanText(body.goalId, 80);
  const title = cleanText(body.title, 160);
  const notes = cleanText(body.notes, 1000);
  const dueDate = cleanText(body.dueDate, 10) || null;
  if (!goalId || !title) return jsonError("Task name is required");
  const goal = await database().prepare("SELECT id FROM goals WHERE id = ?").bind(goalId).first();
  if (!goal) return jsonError("Goal not found", 404);
  const id = crypto.randomUUID();
  await database().prepare("INSERT INTO tasks (id, goal_id, title, notes, due_date) VALUES (?, ?, ?, ?, ?)").bind(id, goalId, title, notes, dueDate).run();
  return Response.json({ task: { id, goalId, title, notes, dueDate, completed: false } }, { status: 201 });
}

export async function PATCH(request: Request) {
  await ensureSchema();
  const body = await request.json() as Record<string, unknown>;
  const id = cleanText(body.id, 80);
  if (!id) return jsonError("Task id is required");
  const db = database();
  if (typeof body.completed === "boolean") {
    const result = await db.prepare("UPDATE tasks SET completed = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(body.completed ? 1 : 0, id).run();
    if (!result.meta.changes) return jsonError("Task not found", 404);
    return Response.json({ ok: true });
  }
  const title = cleanText(body.title, 160);
  const notes = cleanText(body.notes, 1000);
  const dueDate = cleanText(body.dueDate, 10) || null;
  if (!title) return jsonError("Task name is required");
  const result = await db.prepare("UPDATE tasks SET title = ?, notes = ?, due_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(title, notes, dueDate, id).run();
  if (!result.meta.changes) return jsonError("Task not found", 404);
  return Response.json({ task: { id, title, notes, dueDate } });
}

export async function DELETE(request: Request) {
  await ensureSchema();
  const body = await request.json() as Record<string, unknown>;
  const id = cleanText(body.id, 80);
  if (!id) return jsonError("Task id is required");
  const result = await database().prepare("DELETE FROM tasks WHERE id = ?").bind(id).run();
  if (!result.meta.changes) return jsonError("Task not found", 404);
  return Response.json({ ok: true });
}
