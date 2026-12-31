# Deployment

The client runs on Vercel, Express on Render's free plan, and the database on Neon. Emails go through Ensend. Errors in the client app go to Sentry, and Express errors stay in Render's logs.

## Before you start

- Accounts on Render, Vercel, Neon, Ensend and Sentry, and access to the DNS of the domain that emails come from.
- A paid Vercel plan if this is for business. Section 4 of [Vercel's terms](https://vercel.com/legal/terms) allows the free Hobby plan for "personal or non-commercial use" only.
- Everything runs in Ohio, because the database does: Neon in AWS US East 2 (Ohio), Render in `ohio` (set in `render.yaml`) and Vercel functions in Cleveland (`cle1`). Render's region can't be changed later.

Keep these values in a password manager as you create them. Never commit them.

## First deployment

### 1. Neon

Create a project for production in AWS US East 2 (Ohio), separate from the one used in development. Copy two connection strings: the pooled one (its host contains `-pooler`) and the direct one.

### 2. Sentry

Create a Next.js project, copy its DSN and add an email alert for new issues.

### 3. Ensend

Verify the sender domain by adding the DNS records Ensend shows. Copy the live secret. The sandbox secret used in development doesn't deliver anything.

### 4. API key

Create the secret that the two apps share:

```
node -e "console.log(crypto.randomBytes(32).toString('base64url'))"
```

### 5. Vercel

1. Import the repository and set **Root Directory** to `client`. Leave access to files outside it on, because the lock file is at the top.
2. Under **Settings, Functions**, set the region to Cleveland (`cle1`). The default is Washington, D.C.
3. Add these for Production:

| Name | Value |
| --- | --- |
| `API_URL` | `https://ai-proposal-api.onrender.com`, or the address Render gives you in step 7 |
| `API_KEY` | From step 4 |
| `NEXT_PUBLIC_SENTRY_DSN` | The Sentry project's DSN |

4. Deploy, and note the production address. Pages that need the API won't work yet.

`NEXT_PUBLIC_SENTRY_DSN` is built into the pages, so deploy again after changing it.

### 6. Database

Run these from the top of the repository, in PowerShell. The values last until you close the window, and they take priority over `server/.env`.

```powershell
$env:DATABASE_URL = "<pooled connection string>"
$env:DATABASE_URL_DIRECT = "<direct connection string>"
$env:APP_URL = "https://<your Vercel address>"
$env:SEED_APPROVER_NAME = "<name>"
$env:SEED_APPROVER_EMAIL = "<email>"
npm run db:migrate
npm run db:seed
```

Seeding prints a one-time link for the first approver. Keep it for step 8, then **close the window**, so that later commands don't reach production by mistake.

### 7. Render

Create a **Blueprint** from the repository. It reads `render.yaml` and asks for:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Neon's pooled connection string |
| `APP_URL` | The production address on Vercel, starting with `https://` |
| `API_KEY` | The same value as on Vercel |
| `ANTHROPIC_API_KEY` | From the Claude Console |
| `ENSEND_SECRET` | The live secret |
| `ENSEND_SENDER_ADDRESS` | An address on the verified domain |

If Render's address differs from the one in step 5, correct `API_URL` on Vercel and deploy again.

### 8. Check it

1. `https://<Render address>/api/health` shows `{"status":"ok"}`.
2. Open the link from step 6, set a password and sign in.
3. Invite a second person. Nobody can approve their own work, so you need two.
4. Take a test proposal, addressed to an email account you control, all the way to an accepted answer. Check the emails and the PDF.
5. `https://<Render address>/api/proposals` is refused with status 403, because only the client app has the key.
6. Check that visitors can't choose their own address, which sign-in limits rely on. Vercel sets `x-forwarded-for` itself. If something else sits in front of Vercel, set `CLIENT_IP_HEADER`.
7. Leave the app alone for 15 minutes, then open the client's link. It should say it is starting up, then load.
8. Check that Sentry receives errors. Suspend the Render service, open the app, then resume it. Sentry should show an issue.

## Later releases

1. If `server/drizzle` changed, migrate production first, as in step 6 but without the seed.
2. Merge to `main`. Vercel deploys straight away, and Render once CI passes.

Because the old version keeps running for a few minutes after a migration, **a migration must work with both versions**. Add columns and tables first, and remove old ones in a later release.

If a migration was forgotten, the new server says which one is missing and stops. Render then keeps the old version running. Migrate, then choose **Manual Deploy** on Render.

The client and server deploy separately, so for a few minutes one may be newer than the other.

## Undoing a release

- **Vercel:** Deployments, choose the earlier one, then **Instant Rollback**.
- **Render:** Events, choose the earlier deploy, then **Rollback**. This also turns off automatic deploys, so turn them on again afterwards. Free services keep a build for 7 days; to go back further, revert the commit instead.
- **Database:** migrations aren't undone. Older code keeps working because of the rule above. For lost data, use Neon's point-in-time restore.

## Changing the API key

Both apps must match, so the app stops working for a few minutes. Pick a quiet time.

1. Create a new key and save it on Vercel, but don't deploy yet.
2. Save it on Render, which restarts the server.
3. Deploy on Vercel.

## Tracing an error

Every error shows a reference.

1. Search for it in Render's logs. Most errors come from Express, and these are the only record of their cause. Render keeps logs for a limited time, so look soon.
2. If it isn't there, search Sentry for `referenceId:<reference>`. It holds errors from the client app, such as Express being unreachable.
3. Failed emails, drafts and PDFs also show their reference on the **Activity** page, under **Failures**.

Sentry never receives proposal text, email addresses, request contents, cookies or link tokens. Browser errors arrive with shortened code, because source maps aren't uploaded.

## Limits of the free plan

- Render sleeps after 15 minutes without requests and takes about a minute to wake. The app explains the wait.
- Render may restart the server at any time. A generation cut off this way is shown as interrupted and can be tried again.
- Free services share 750 hours a month in each workspace, which is enough for one.
- To remove the wait, change `plan` in `render.yaml` to a paid one. Keep it to one instance.
