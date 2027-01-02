# Client rules (Next.js App Router, TypeScript, Tailwind v4, ShadCN)

Read `../docs/design-system.md` before creating or changing UI.

## Stack

shadcn/ui (new-york, lucide), TanStack Query, axios, react-hook-form + Zod,
sonner, date-fns, clsx + tailwind-merge via `cn()`.

## Layout

app/
api/[...path]/route.ts proxy to Express
(auth)/ login, accept-invite
(client)/p/ public proposal page, no sidebar. The link is `/p#token`, so the token stays out of server logs
dashboard/ layout.tsx (guards + shell), page.tsx (overview), proposals/, approvals/, activity/, users/
layout.tsx providers, fonts, Toaster
features/<name>/ auth, overview, proposals, approvals, activity, users, client-review
components/
api/client.ts request functions only
api/queries/\*.ts queryOptions factories
hooks/ mutations and feature logic
types.ts
utils.ts Zod form schemas, helpers
index.ts public exports
components/
ui/ shadcn primitives
common/ layout/ rbac/ wrappers/
instrumentation.ts, instrumentation-client.ts Sentry; options and scrubbing in lib/monitoring.ts
providers/ stores/ hooks/ lib/ types/ shared across features

## Pages and features

- `page.tsx` is thin: heading, actions and feature components. Keep it a server component.
- Import a feature through its `index.ts`; features do not reach into each other's files.
- Code used by two features moves to the shared folders.

## State

- Server data: TanStack Query, with keys defined in `queryOptions` factories.
- Mutations: `useMutation`, then invalidate affected keys. Use `isPending` for busy state.
- Zustand: only global client state (current user). Never copy query data into it.
- Filters and page cursor live in the URL.

## Forms

react-hook-form + `zodResolver` + shadcn `Form`. Schemas live in the feature's `utils.ts`.

## Quality

- kebab-case files, PascalCase components, `useX` hooks.
- Every data view has loading (Skeleton), error with retry, empty and success states.
- Pages that wait on the API before anyone has signed in show `WakingNotice`.
- Errors go through `handleApiError`, which reads `{ error, referenceId }`.
- Colours come from design tokens; no hex values in components.
- No commented-out code. Split components over about 150 lines.
- Toasts with sonner, icons with lucide-react.
- Labelled inputs, visible focus, keyboard support, usable at 360px wide.
