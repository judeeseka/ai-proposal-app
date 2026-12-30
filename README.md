# AI Proposal App

Turns sales call notes into client proposals: Claude drafts, a salesperson edits, an approver signs off and the client responds. See [docs/PRD.md](docs/PRD.md) for the full brief.

**Status:** milestone 1 of 6 (accounts, roles and data model).

## Set up

You need Node.js 22 or later, a Neon database and an Ensend project.

1. Install packages: `npm install`
2. Copy `server/.env.example` to `server/.env` and fill it in. An Ensend sandbox secret captures emails without delivering them.
3. Copy `client/.env.example` to `client/.env.local`.
4. Create the tables: `npm run db:migrate`
5. Create the first approver: `npm run db:seed`. It prints a one-time link for setting the password.
6. Start both apps: `npm run dev`
7. Open the link from step 5, set a password and sign in at http://localhost:3000.

If the only approver is locked out, run `npm run db:seed -w server -- --reset` for a new link.

## Commands

| Command | Does |
| --- | --- |
| `npm run dev` | Runs the client on port 3000 and the server on port 4000 |
| `npm test` | Runs the server tests on an in-process PostgreSQL; no setup needed |
| `npm run typecheck` | Checks types in both packages |
| `npm run lint` | Runs ESLint |
| `npm run build` | Builds both packages |
| `npm run db:generate -w server` | Creates a migration after a change to `server/src/db/schema.ts` |

## Layout

- `client/`: Next.js pages. Requests to `/api` are passed to Express.
- `server/`: Express API, database schema and migrations. All permission checks live here.
- `docs/`: the brief and the intake, proposal and email templates.
