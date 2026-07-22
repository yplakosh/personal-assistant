import { cleanText, database, ensureSchema, jsonError } from "../../../db/runtime";

type GoalRow = { id: string; title: string; description: string; created_at: string };
type TaskRow = { id: string; goal_id: string; title: string; notes: string; due_date: string | null; completed: number; created_at: string };

export async function GET() {
  await ensureSchema();
  const db = database();
  const [goalResult, taskResult] = await Promise.all([
    db.prepare("SELECT id, title, description, created_at FROM goals ORDER BY created_at DESC").all<GoalRow>(),
    db.prepare("SELECT id, goal_id, title, notes, due_date, completed, created_at FROM tasks ORDER BY completed ASC, due_date IS NULL, due_date ASC, created_at DESC").all<TaskRow>(),
  ]);
  const tasksByGoal = new Map<string, TaskRow[]>();
  for (const task of taskResult.results) {
    const list = tasksByGoal.get(task.goal_id) || [];
    list.push(task);
    tasksByGoal.set(task.goal_id, list);
  }
  return Response.json({
    goals: goalResult.results.map((goal: GoalRow) => ({
      id: goal.id,
      title: goal.title,
      description: goal.description,
      createdAt: goal.created_at,
      tasks: (tasksByGoal.get(goal.id) || []).map((task) => ({
        id: task.id,
        goalId: task.goal_id,
        title: task.title,
        notes: task.notes,
        dueDate: task.due_date,
        completed: Boolean(task.completed),
        createdAt: task.created_at,
      })),
    })),
  });
}

export async function POST(request: Request) {
  await ensureSchema();
  const body = await request.json() as Record<string, unknown>;
  const title = cleanText(body.title, 120);
  const description = cleanText(body.description, 500);
  if (!title) return jsonError("Give your goal a name");
  const id = crypto.randomUUID();
  await database().prepare("INSERT INTO goals (id, title, description) VALUES (?, ?, ?)").bind(id, title, description).run();
  return Response.json({ goal: { id, title, description } }, { status: 201 });
}

export async function PATCH(request: Request) {
  await ensureSchema();
  const body = await request.json() as Record<string, unknown>;
  const id = cleanText(body.id, 80);
  const title = cleanText(body.title, 120);
  const description = cleanText(body.description, 500);
  if (!id || !title) return jsonError("Goal name is required");
  const result = await database().prepare("UPDATE goals SET title = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(title, description, id).run();
  if (!result.meta.changes) return jsonError("Goal not found", 404);
  return Response.json({ goal: { id, title, description } });
}

export async function DELETE(request: Request) {
  await ensureSchema();
  const body = await request.json() as Record<string, unknown>;
  const id = cleanText(body.id, 80);
  if (!id) return jsonError("Goal id is required");
  const db = database();
  const results = await db.batch([
    db.prepare("DELETE FROM tasks WHERE goal_id = ?").bind(id),
    db.prepare("DELETE FROM goals WHERE id = ?").bind(id),
  ]);
  if (!results[1].meta.changes) return jsonError("Goal not found", 404);
  return Response.json({ ok: true });
}
