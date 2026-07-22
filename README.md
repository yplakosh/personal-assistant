# Stillday

Stillday is a calm, single-user personal assistant for turning goals into manageable tasks. It supports creating, editing, completing, filtering, and deleting goals and tasks, with durable data stored in Cloudflare D1.

## Development

Requires Node.js 22.13 or later.

```bash
npm install
npm run dev
```

The local app runs with a project-local D1 database. Tables are initialized safely at runtime, while versioned Drizzle migrations live in `drizzle/` for deployment.

## Validation

```bash
npx tsc --noEmit
npm run lint
npm test
```

## Data model

- A single user can create multiple goals.
- Each goal can contain multiple tasks.
- Deleting a goal deletes its associated tasks.
- Tasks may include notes, a due date, and completion status.
