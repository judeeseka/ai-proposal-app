# AI Proposal App

Turns sales call notes into client proposals: Claude drafts, a salesperson edits, an approver signs off and the client responds. See [docs/PRD.md](docs/PRD.md) for the full brief.

**Status:** milestone 5 of 6 (final document, email and client response).

## Set up

You need Node.js 22 or later, a Neon database, an Ensend project and a Claude API key.

1. Install packages: `npm install`
2. Copy `server/.env.example` to `server/.env` and fill it in. An Ensend sandbox secret captures emails without delivering them.
3. Copy `client/.env.example` to `client/.env.local`. Use the same `API_KEY` in both files.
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
| `npm run compare:models -w server` | Runs sample cases through both Claude models and prints quality checks, time and cost. Uses your API key |
| `npm run build` | Builds both packages |
| `npm run db:generate -w server` | Creates a migration after a change to `server/src/db/schema.ts` |

## Layout

- `client/`: Next.js app. Pages are thin, and each feature lives in `src/features/`. The browser calls `/api` on this app, and a proxy route passes the request to Express with the API key.
- `server/`: Express API. Requests go route, controller, service, database. All permission checks live here.
- `docs/`: the brief, the design system and the intake, proposal and email templates.

Coding rules are in `.claude/CLAUDE.md`, `client/CLAUDE.md` and `server/CLAUDE.md`.

## Generating a draft

Generation runs in the background on Express, and the page checks for progress. New supporting material is checked for relevance first, and anything doubtful waits for the salesperson's decision. A run stops after 90 seconds, and each person can start 10 every 15 minutes. Every Claude call is recorded in `generation_logs`.

`CLAUDE_MODEL` in `server/.env` chooses `claude-sonnet-5-5` or `claude-haiku-5-5`.

## Editing and versions

- Each section can be edited by hand or regenerated with an optional instruction. Regenerated text waits beside the current text until the salesperson picks one. Each person can regenerate 30 sections every 15 minutes.
- Price, date and company checks run again whenever a section is saved. A section is marked when the intake or material behind it changes.
- Saving from a page that is out of date is refused, so it can't overwrite newer text.
- An approved, sent or declined proposal is changed by creating a new version. This copies it into a new draft and ends any client link. Older versions stay readable.

## Approval

- The owner submits a draft once nothing is missing, including the client email. Warnings are listed but don't stop it. The proposal is then locked until someone decides.
- An approver who isn't the owner or an author approves it, or returns it with a comment. A returned proposal is edited in place and submitted again. A decision counts only for the submission the approver was reading.
- Submitting emails every approver who can decide, and a decision emails the owner. A failed email never undoes the change: it is recorded, and the person who acted is told. There is no resend, so check the Approvals page or tell them yourself.
- At least two people are needed, because nobody approves their own work.
- Emailed links open the proposal after sign-in.

## Sending and the client's answer

- The owner emails an approved proposal from its page. It becomes Sent only when Ensend accepts the message. A failure leaves it Approved, marked **Send failed**, with the reason and a retry.
- The email links to `/p#token`, which works for 7 days without an account. The part after `#` never reaches a server log, and only its hash is stored.
- **Send again** emails a new link, and the earlier one stops once that email is accepted. **End link** stops it straight away. A wrong client email needs a new version.
- Replies go to the owner's account email.
- The client can download a PDF, then accept or decline once, with an optional comment. The owner is emailed the outcome.
- PDFs are created on request and never stored. They use the Inter fonts in `server/assets/fonts`, which must be deployed with the server. Characters that Inter lacks, such as emoji, don't show.
- The wording of "Next steps" is in `server/src/services/proposal-document.ts`.

## Deploying

- The client runs on Vercel and Express on Render. Keep Express to one instance: rate limits and active runs live in its memory.
- Vercel refuses request bodies over about 4.5 MB, which is why uploads stop at 4 MB.
- `APP_URL` must be the client's production address. Vercel preview deployments use other addresses, so Express refuses changes made from them.
- Set the same `API_KEY` for both apps, and give Express's address to the client as `API_URL`.
- Sign-in limits count failures per visitor address, which the client reads from `x-forwarded-for`. Check that the host sets that header itself. If it uses another one, name it in `CLIENT_IP_HEADER`.
- `/api/health` needs no API key, so the host can use it for health checks.

## Adding client packages

`npm install <package> -w client` fails with "Cannot read properties of null" on npm 11.21. Add the package to `client/package.json`, then run `npm install` from the root.
