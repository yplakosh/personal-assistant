import { env } from "cloudflare:workers";

let ready: Promise<void> | null = null;

export function database() {
  if (!env.DB) throw new Error("Database is unavailable");
  return env.DB;
}

export function ensureSchema() {
  if (!ready) {
    const db = database();
    ready = db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS goals (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY NOT NULL,
        goal_id TEXT NOT NULL,
        title TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        due_date TEXT,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE
      )`),
      db.prepare("CREATE INDEX IF NOT EXISTS tasks_goal_id_idx ON tasks (goal_id)"),
    ]).then(() => undefined).catch((error: unknown) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

export function cleanText(value: unknown, limit: number) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
