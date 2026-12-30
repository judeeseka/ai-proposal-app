# AI Proposal App

`client/` is Next.js, `server/` is Express. Each has its own CLAUDE.md with rules.

- Product requirements: `docs/PRD.md`. Read only the sections your task needs.
- Before any UI work: `docs/design-system.md`.
- Architecture reference: https://github.com/judeeseka/koya-clinic-app (copy its layering, not its clinic domain or colours).

## How to work

- Plan first and wait for approval before large changes.
- One milestone at a time. Do not build ahead.
- In each milestone, for any key feature, commit changes then continue
- Ask when a requirement is unclear; do not guess.
- Finish only when typecheck, tests and build pass. Say what you did not verify.
- No new dependency without saying why.
- TypeScript strict. No `any`. Never commit secrets; keep `.env.example` current.
