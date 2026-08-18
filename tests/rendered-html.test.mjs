import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function readDirectoryIfPresent(url) {
  try {
    return await readdir(url);
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
}

test("defines the Stillday application shell", async () => {
  const [page, layout, styles] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  assert.match(layout, /Stillday — Goals & Tasks/);
  assert.match(layout, /og\.png/);
  assert.match(page, /stillday/i);
  assert.match(page, /Create a goal/);
  assert.match(page, /Add task/);
  assert.match(styles, /--sage: #547363/);
  assert.match(styles, /@media \(max-width: 800px\)/);
  assert.doesNotMatch(`${page}\n${layout}`, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("defers local date formatting until after hydration", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /useSyncExternalStore/);
  assert.match(page, /isHydrated\s*\?\s*dateFormatter\.format\(new Date\(\)\)\s*:\s*""/);
});

test("includes durable goal and task CRUD", async () => {
  const [goalsRoute, tasksRoute, schema, hosting, packageJson] = await Promise.all([
    readFile(new URL("../app/api/goals/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/tasks/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  for (const route of [goalsRoute, tasksRoute]) {
    assert.match(route, /export async function POST/);
    assert.match(route, /export async function PATCH/);
    assert.match(route, /export async function DELETE/);
  }
  assert.match(goalsRoute, /export async function GET/);
  assert.match(schema, /sqliteTable\("goals"/);
  assert.match(schema, /sqliteTable\(\s*"tasks"/);
  assert.match(hosting, /"d1": "DB"/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  await access(new URL("../public/og.png", import.meta.url));
  assert.deepEqual(
    await readDirectoryIfPresent(new URL("../app/_sites-preview", import.meta.url)),
    [],
  );
  await access(root);
});
