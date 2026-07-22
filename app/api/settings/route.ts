import { cleanText, database, ensureSchema, jsonError } from "../../../db/runtime";

// Per-machine settings (e.g. the phone number the voice coach should call).
// Self-contained: creates its own table so db/runtime stays untouched.

let settingsReady: Promise<unknown> | null = null;

async function ensureSettings() {
  await ensureSchema();
  if (!settingsReady) {
    settingsReady = database()
      .prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)")
      .run()
      .catch((error: unknown) => {
        settingsReady = null;
        throw error;
      });
  }
  return settingsReady;
}

export async function GET() {
  await ensureSettings();
  const row = await database()
    .prepare("SELECT value FROM settings WHERE key = 'phone_number'")
    .first<{ value: string }>();
  return Response.json({ phoneNumber: row?.value ?? "" });
}

export async function PUT(request: Request) {
  await ensureSettings();
  const body = await request.json() as Record<string, unknown>;
  const phoneNumber = cleanText(body.phoneNumber, 20);
  if (phoneNumber && !/^\+[1-9]\d{6,14}$/.test(phoneNumber)) {
    return jsonError("Use international format, e.g. +15551234567");
  }
  await database()
    .prepare("INSERT INTO settings (key, value) VALUES ('phone_number', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(phoneNumber)
    .run();
  return Response.json({ phoneNumber });
}
