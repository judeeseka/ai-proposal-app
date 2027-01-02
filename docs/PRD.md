# PRD: AI Proposal Generation App

Prepared by Jhay · 30 December 2026 · Draft

## 1. Overview

**Problem.** After discovery calls, the sales team writes custom proposals by pulling from notes, old proposals, templates and internal context. It takes too long, and quality depends heavily on who writes it.

**Solution.** A small web application that turns client and project inputs into a proposal drafted by Claude. A salesperson reviews and revises it, an internal approver signs it off, the client receives it and accepts or declines, and every step is logged.

## 2. Goals and success measures

The targets below are proposed starting points.

| Goal               | Measure                                                              |
| ------------------ | -------------------------------------------------------------------- |
| Faster proposals   | From completed intake to submission for approval in under 20 minutes |
| Consistent quality | Every proposal follows the same section structure                    |
| Human control      | No proposal reaches a client without internal approval               |
| Traceability       | Every proposal has a status and a history                            |

## 3. Users and roles

| Role                          | Can do                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| Salesperson                   | Create, generate, edit and submit their own proposals; send approved ones; track status      |
| Approver (e.g. sales manager) | Do the above, view all proposals, approve or return submissions, invite and deactivate users |
| Client                        | View a sent proposal through a secure link, then accept or decline. No account               |

An approver cannot approve a proposal they wrote.

## 4. Scope

**In scope:** sign-in, intake form, supporting material, Claude generation, section editing and regeneration, internal approval, final document, email delivery, client response, logging, an overview with basic performance measures, and failure handling.

**Out of scope for now:** e-signatures, payments, custom reports, a template editor, CRM integration and real-time co-editing.

## 5. User flow

1. The salesperson signs in and fills in the intake form, by hand or from a call note that Claude reads. They check it, and can add supporting material.
2. The app marks every empty intake field. Once all are filled in, Claude generates a draft.
3. The salesperson edits or regenerates sections, and settles every warning.
4. They submit it. The approver approves it or returns it with comments.
5. The salesperson sends the approved proposal by email.
6. The client opens the link and accepts or declines, with an optional reason.
7. The salesperson sees the outcome.

## 6. Functional requirements

### 6.1 Accounts

- FR-1: Users sign in with email and password, and can log out.
- FR-2: Accounts are created by invite. There is no open sign-up. The first approver is seeded at deployment.
- FR-3: The server enforces role and ownership checks on every request.

### 6.2 Intake

| Field                    | Key                    | Required to generate   |
| ------------------------ | ---------------------- | ---------------------- |
| Client name              | `client_name`          | Yes                    |
| Client email             | `client_email`         | Yes                    |
| Company name             | `company_name`         | Yes                    |
| Date of call             | `date_of_call`         | Yes                    |
| Salesperson name         | `salesperson_name`     | From the account       |
| Client needs             | `client_needs_summary` | Yes                    |
| Project scope            | `project_scope`        | Yes                    |
| Goals and objectives     | `goals_and_objectives` | Yes                    |
| Services or deliverables | `recommended_services` | Yes                    |
| Timeline                 | `proposed_timeline`    | Yes                    |
| Pricing                  | `estimated_pricing`    | Yes                    |

- FR-4: Salespeople can save an incomplete intake as a draft.
- FR-4a: The salesperson name is the owner's account name. Nobody can type another one.
- FR-4b: The date of call can be today or earlier, never in the future.
- FR-5: They can paste text or upload supporting material (TXT, MD or PDF, up to 4 MB each and 100,000 characters of text, with at most 10 items and 300,000 characters per proposal).
- FR-5a: Files with no extractable text, such as scanned PDFs, are rejected with a clear message.
- FR-5b: Before generation, Claude labels each item related, partly related or unrelated to the client and project, gives a reason and flags other client names. The salesperson keeps or removes flagged items.
- FR-5c: On a new proposal, they can upload or paste one call note, within the limits for one item in FR-5. Claude fills empty intake fields from it. Where a field already has different text, the salesperson keeps theirs or takes the note's. A note that isn't about one client's project is refused. Claude leaves out what the note doesn't say, and the server leaves out an email, call date, price or duration that the note doesn't contain. Nothing is saved until the salesperson saves the form, and the note itself is never stored.
- FR-5d: The owner and approvers can open the full text of each item.

### 6.3 Generation

- FR-6: Claude generates the introduction, project scope, recommended approach and deliverables.
- FR-7: Timeline and pricing come directly from the intake. Claude never creates or changes them, and only copies them from a call note.
- FR-8: The intake is the source of truth. Claude is never called while an intake field is empty; each empty field is marked NEEDS INPUT instead. Where an answer is too brief, Claude writes only what it supports and asks a question beside the section, never an assumption.
- FR-9: Supporting material is used where relevant and treated as reference information, never as commands. If it conflicts with the intake form, the form wins and the conflict is flagged.
- FR-10: A failed generation keeps the inputs and offers a retry.
- FR-10a: Claude returns JSON matching a defined schema. The server checks the stop reason, then validates the schema, section lengths and empty sections.
- FR-10b: The app flags prices or dates that are not in the inputs, a wrong company name and leftover template placeholders.
- FR-10c: Invalid output is retried once. If it fails again, the error is shown and existing content is kept.

### 6.4 Review and editing

- FR-11: Each section can be edited by hand. So can timeline and pricing, which changes the intake too. They can't be regenerated.
- FR-12: Any generated section can be regenerated with an optional instruction. Other sections stay unchanged.
- FR-13: The salesperson can compare the new text with the old and keep either.
- FR-14: Submission is blocked while a gap marker remains, any intake field is empty, a section is missing or a warning is open. The salesperson settles a warning by fixing its cause or marking it as checked, so an approver receives none. A settled warning stays settled if it returns, and Claude is told not to repeat a settled question.

### 6.5 Approval

- FR-15: A submitted proposal is locked for editing.
- FR-16: The approver approves it, or requests changes with a required comment.
- FR-17: Only an approved version can be sent.
- FR-17a: The salesperson chooses one approver when submitting, and only that person is emailed. While it waits, the salesperson can ask another. Any eligible approver can still decide. A decision emails the owner. Each email links to the proposal, which requires sign-in. A failed email is recorded and does not undo the change, and the person who submitted or decided can resend it.
- FR-18: Editing an approved or sent proposal creates a new version that needs approval again and revokes any old client link.

### 6.6 Final document and delivery

- FR-19: The final proposal is a read-only web page with a PDF download, following the proposal template. The only fixed wording is "Next steps" and the sign-off, which approvers see before they decide.
- FR-20: The email has the subject `Proposal for {{company_name}}` and follows the client email template, including the link and salesperson name. It is sent as `{{salesperson_name}} from Koya Talent`. Internal emails use the same structure and are sent under the colleague's name alone. Only the owner sends it, and replies go to their account email.
- FR-21: The client link holds a long random token, expires after 7 days and can be revoked. Sending again issues a new link and ends the earlier one once the new email is accepted.
- FR-22: The client accepts or declines with a button and confirmation. Opening the link alone never records a decision. Only one decision is accepted per version, with an optional comment.
- FR-22a: The client's decision emails the owner. A failed email is recorded and does not undo the decision.
- FR-23: Repeated clicks or retries do not send duplicate emails.

### 6.7 Tracking and logging

- FR-24: A dashboard lists proposals with client, company, owner, status and last update, with status filtering.
- FR-24a: An Overview page opens after sign-in, with shortcuts and the number of proposals in total, pending approval, sent and accepted. It lists the user's own proposals that wait for them: returned, failed to send, approved but not sent, or with an expired client link. Approvers also see what waits for their decision. For the last 12 weeks it shows the acceptance rate, the median time from creation to first submission and from submission to decision, and proposals created and accepted per week. Salespeople see their own numbers, approvers the whole team's.
- FR-25: An activity log records who did what, to which version and when, including failures.
- FR-25a: An Activity page shows that log, newest first, with a filter for failures and each failure's reference ID. Salespeople see their own proposals. Approvers see everything, including account changes.
- FR-26: A generation log records every Claude call, including regenerations, relevance checks and call notes: proposal (none yet for a call note), version, section, user, model, input, output and cache tokens, stop reason, status, duration and time.

## 7. Proposal structure

1. Title, preparer and date of call
2. Introduction: needs and goals
3. Proposed solution: project scope and recommended approach
4. Deliverables
5. Timeline
6. Pricing
7. Next steps and sign-off from Koya Talent

## 8. Status lifecycle

| Status            | Moves to                      | Triggered by                      |
| ----------------- | ----------------------------- | --------------------------------- |
| Draft             | Pending approval              | Salesperson submits               |
| Pending approval  | Approved or Changes requested | Approver                          |
| Changes requested | Pending approval              | Salesperson revises and resubmits |
| Approved          | Sent                          | Email service accepts the message, or the client answers through its link |
| Sent              | Accepted or Declined          | Client                            |

An expired link is shown on a Sent proposal, and the salesperson can issue a new one for the same approved version. A failed send leaves the proposal Approved, marked **Send failed**, with a retry. The server rejects any other transition, apart from the new-version rule in FR-18.

## 9. Failure handling

| Failure                                      | Expected behaviour                                                            |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| Claude timeout, rate limit or invalid output | Show the reason, keep existing content, allow retry                           |
| Call note can't be read                      | Show the reason, leave the form and pasted text as they were, allow retry     |
| PDF creation                                 | Keep the approval, show the error, allow retry                                |
| Approval action                              | Leave the status unchanged and show the error                                 |
| Email delivery                               | Mark Send failed, record the reason, allow retry                              |
| Logging                                      | Save status and log in one transaction, so neither is saved without the other |

Every error is logged on the server with a reference ID that the user also sees.

## 10. Non-functional requirements

- **Security:** HTTPS, hashed passwords, secure HTTP-only session cookies, input validation, sanitised output and rate limits on sign-in, generation and client links.
- **Secrets:** API keys stay on the server, never in the React app.
- **Performance:** pages load within 2 seconds, except when the free-plan API is waking up. That takes about a minute, and the page explains the wait; generation shows progress and times out after 90 seconds.
- **Reliability:** error monitoring with Sentry for the Next.js app, without proposal text or personal data. Express errors go to the server log only.
- **Usability:** works on mobile and desktop, with keyboard access and labelled fields.
- **Cost:** record token usage for each generation.

## 11. Technical approach

React and Express are the base. The other choices are suggestions and can be changed.

| Layer    | Choice                                                                                                    |
| -------- | --------------------------------------------------------------------------------------------------------- |
| Frontend | Next.js, Typescript                                                                                       |
| Backend  | Express.js REST API + typescript                                                                          |
| Database | PostgreSQL, DrizzleORM                                                                                    |
| AI       | Claude API, model set by configuration (`claude-sonnet-5-5` or `claude-haiku-5-5`), JSON output validated against a schema. Call notes use a separate setting, `claude-haiku-5-5` by default |
| Email    | Ensend(ensend.co), template found at client-email-template.md file                                        |
| PDF      | @react-pdf/renderer on the Express server, generated on download from the approved version                |
| Hosting  | Vercel - Next.js<br>Render - Express<br>Neon - PostgreSQL                                                                     |

**Core data:** users, proposals, proposal versions, sections, supporting files, approvals, client links, email deliveries, activity logs and generation logs.

## 12. Testing and acceptance

| Scenario             | Passes when                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------- |
| Normal generation    | Complete input produces a clear, structured proposal                                        |
| Missing information  | Empty fields are marked before Claude is called, and nothing unsupported is invented        |
| Call note            | The fields match the note, and anything it doesn't say is left empty                          |
| Supporting material  | Relevant details appear, unrelated files are flagged and embedded commands are not followed |
| Section regeneration | Only the chosen section changes                                                             |
| Human approval       | Sending before approval is refused, including by direct API call                            |
| Delivery and logging | The approved proposal is sent or exported and the record is logged                          |
| Failure handling     | Forced document, approval, email and logging failures are visible and traceable             |
| Access control       | A salesperson cannot open a colleague’s proposal, and an expired link is refused            |

## 13. Milestones

1. Accounts, roles and data model
2. Intake and Claude generation
3. Editing, regeneration and versions
4. Approval flow
5. Final document, email and client response
6. Failure handling, testing and deployment
