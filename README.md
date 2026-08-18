# Stillday

Stillday is a calm, single-user personal assistant that turns goals into manageable tasks. A web interface, AI coach, and voice assistant all work against the same durable data, so a change in one surface shows up in the others.

[@yplakosh](https://github.com/yplakosh) and [@antoine4j](https://github.com/antoine4j) built it in a ~2-hour hackathon to see how far a complete product loop could go in one sitting.

![Stillday — Make room for what matters](public/og.png)

## What it includes

- A focused goals-and-tasks experience with a deliberately calm visual language
- Durable goal and task CRUD backed by Cloudflare D1
- An AI accountability coach built with Mastra and Claude
- Shared tools so the coach reads and updates the same data as the web UI
- VAPI-powered voice calls through the same application API
- A Cloudflare-compatible deployment path through OpenAI Sites

## Architecture

```mermaid
flowchart LR
  UI["Web UI"] --> API["Next.js API"]
  Chat["Mastra coach"] --> API
  Voice["VAPI voice assistant"] --> API
  API --> DB["Cloudflare D1"]
```

The application API is the single source of truth. The web UI uses it directly; chat and voice go through purpose-built tools. See [README-AGENT.md](README-AGENT.md) for agent setup and the demo flow.

## Scope

Timeboxed prototype: single-user, meant to be run locally or shown as a technical demo. Not hardened for production traffic.

## Local development

Requires Node.js 22.13 or later.

```bash
npm install
npm run dev
```

The local app uses a project-local D1 database. Tables are initialized safely at runtime, while versioned Drizzle migrations live in `drizzle/` for deployment.

The AI coach is a separate project:

```bash
npm --prefix mastra install
npm --prefix mastra run dev
```

Copy `mastra/.env.example` to `mastra/.env` and provide the required service credentials before starting it.

## Validation

Validate the web application:

```bash
npm run check
```

Validate the agent project after installing its dependencies:

```bash
npm --prefix mastra run typecheck
```

## Data model

- A single user can create multiple goals.
- Each goal can contain multiple tasks.
- Deleting a goal deletes its associated tasks.
- Tasks may include notes, a due date, and completion status.
