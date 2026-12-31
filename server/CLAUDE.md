# Server rules (Express 5, TypeScript, Drizzle, Neon)

## Layout

src/
app.ts, server.ts app wiring; startup, DB check, process error handlers
config/ env.ts (Zod-validated, exit on failure), clients, monitoring, rate limiters
routes/ path + middleware chain only
controllers/ read validated input, call a service, send the response
services/ business rules, transactions, database access
middlewares/ api key, session, role, validate, rate limit, error
db/ schema.ts, index.ts, seed.ts, migration-check.ts
utils/ validators.ts, logger.ts, errors/

## Rules

- Flow is route -> controller -> service -> db. Controllers never query; services never touch req/res.
- Every input passes `validate(zodSchema)` with `.strict()`. Read it from `res.locals.validated`.
- Export request types with `z.infer`.
- Throw `AppError` subclasses. Express 5 forwards async errors, so no try/catch in controllers.
- One error middleware maps AppError, ZodError and Postgres codes to `{ error, referenceId }`.
- Read env only through `config/env.ts`.
- ESM with NodeNext: relative imports end in `.js`.
- Multi-step writes go in a transaction. Lock the row for status changes.
- Sending email is idempotent (`Idempotency-Key`, stored with a request hash). Approval emails are the
  exception: one action sends several, so the server makes a key for each, and the locked status change
  stops repeats.
- Never hold a transaction open across a Claude or email call.
- Schema changes go through `db:generate` and `db:migrate`; never edit applied migrations.
- Report unexpected failures with `reportError`, which logs and sends to Sentry. Only the fields it names leave the server.
- Migrations run by hand before a deploy, so each one must also work with the version already running.
- Log with pino (pino-pretty in development only). Never log tokens, passwords or proposal text.
- Helmet for security

## Tests

Vitest and Supertest; browser flows are in `../e2e` (Playwright). Cover status transitions, permissions, token checks and duplicate sends.
