# Submission

Fill this in and commit it. This is the first file we open.

## Links

- **GitHub repository:** https://github.com/Ansh-Satija/Support-Ticketting
- **Live application:** https://support-ticketting.vercel.app

## Notes for the reviewer

 
- **Slow first load.** The API runs on Render's free tier, which sleeps when idle. The first request after a quiet period can take about a minute. If the login or the first page seems stuck, wait and retry before assuming the deployment is broken.
- **Demo data is relative to when it was seeded.** The 25 tickets named `[DEMO-01]` to `[DEMO-25]` were created with SLA clocks set relative to the seed time, so alert states move as time passes: a ticket that was "5 minutes from breach" will already be breached by the time you open it, and open tickets drift toward breach. Re-running `npm run seed` resets the `[DEMO-xx]` tickets and leaves any tickets created by hand untouched.
- **Useful demo tickets** (log in as `supervisor@example.com` to see all of them):
  - `[DEMO-02]` already breached, and `[DEMO-07]` has an acknowledged alert.
  - `[DEMO-03]` is paused in Pending, so its clock is not running.
  - `[DEMO-04]` was closed 2 days ago, so it can be reopened. `[DEMO-05]` was closed 10 days ago, so a reopen is refused (the window is 7 days).
  - `[DEMO-08]` is archived: use the "Archived" filter in the queue to find and restore it.
- **Extra beyond the ten goals:** A preview-before-acting feature. The ticket page has an SLA clock bar (running and paused segments, rebuilt from the timeline) and shows the server's verdict for a status change before it is applied. The queue shows a per-ticket "will succeed / will be refused" table before a bulk action runs. The preview endpoints use the same decision function as the real actions and write nothing.
- **Unit tests:** the lifecycle and SLA rules are covered by Jest tests in `backend/src/domain/__tests__` (run `npm test` in `backend/`). There are no integration tests for the HTTP layer.

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| Supervisor | supervisor@example.com | test#password |
| Agent | agent1@example.com | <<YOUR SEED_PASSWORD>> |
 
`agent2@example.com` and `agent3@example.com` also exist with the same password.

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | Next.js (App Router), React, TanStack Query | It is the stack I am most comfortable with, so I could spend the time on the ten goals. Almost all state is server data (tickets, replies, alerts, dashboard), so I used TanStack Query and kept the queue filters in the URL instead of adding Redux. |
| Backend | Node.js, Express, Mongoose, JWT auth | All rules live in one API layer (routes, middleware, controllers, services and pure domain functions), so single and bulk actions share the same checks and the UI cannot bypass them. The lifecycle and SLA rules are pure functions with unit tests. |
| Database | MongoDB Atlas | Tickets, replies and timeline events fit documents well, and aggregations cover the dashboard, alerts and search. Atlas runs a replica set, which the transactions need so a status change and its history entry are saved together. |
| Hosting | Vercel (frontend), Render (API), MongoDB Atlas (database) | All three have free tiers, and this is the setup the brief suggested. Render's free tier sleeps when idle, so the first request can be slow. |

## Goal checklist

Mark each honestly. Partial is fine — say what is partial.


| # | Goal | Status | Notes |
|---|------|--------|-------|
| 1 | Accounts and roles | Done | Email/password login with JWT. The user and role are loaded from the database on every request. Agents only see tickets where they are assignee or collaborator, and that filter is applied in the list, export, dashboard and alerts queries too. Agents get a 403 when trying to reassign. |
| 2 | Tickets | Done | Create, edit, archive and restore. Archived tickets disappear from default views, can be found with the Archived filter, and are read-only (changes are refused with a reason) until restored. |
| 3 | Replies | Done | Each reply belongs to one ticket and has body, author, timestamp and an internal-note flag. A separate `fromCustomer` flag records a customer's reply, so an agent's own customer-visible reply does not reopen a Pending ticket. |
| 4 | Ticket lifecycle | Done | An allowed-moves map; anything else is a 409 with a reason. The clock is stored as consumed time plus a running-since timestamp, so Pending pauses it and a customer reply resumes it. Closed tickets can be reopened for 7 days. Covered by unit tests. |
| 5 | Collaborators | Done | An array of agent ids on the ticket, any number per ticket and per agent. Agents have one "my tickets" list. Only supervisors add or remove collaborators (my reading of the brief). |
| 6 | Finding tickets | Done | Text search, status/priority/category/assignee filters, sorting and pagination with total are all done in the database query. Search matches whole words, not substrings. |
| 7 | Bulk actions and CSV | Done | Bulk reassign and bulk close call the same service functions as single actions and return a per-ticket result with a reason. CSV export uses the same filters as the list. |
| 8 | Dashboard | Done | Headline numbers, counts by status and by agent, and resolved per week for 8 weeks (empty weeks shown as 0), all from aggregations. "Open tickets" counts status Open only, not New. |
| 9 | History you cannot rewrite | Done | Status changes (old, new, actor), reassignments and replies are written to an append-only timeline. There are no update or delete routes or code paths for it, and its fields are immutable in the schema. Status changes and reassignments write the ticket and its event in one transaction. Ticket creation, edits and collaborator changes are not logged. |
| 10 | SLA alerts | Done | Computed at query time: a ticket is an alert from 80% of its target. Only the assigned agent can acknowledge, and reopening clears the acknowledgement so a new breach returns. The nav badge shows the count. A Pending ticket that was already over target still alerts. |

## How much time did you actually spend?

- About 12 hours over 4 days.
- I used Codex and Claude to generate most of the code, so my time went into directing and checking it rather than typing it, designing the architecture and data model, deciding the rules (the status transition map, how the SLA clock pauses and resumes, who can do what), writing the prompts, reviewing each change, debugging problems and testing the result. 
- Where Codex got something wrong, I reviewed and corrected it.

## What would you do next, with another 12 hours?

- Add optimistic locking (a version check on ticket updates) so two people changing the same ticket at once get a clear conflict message instead of the last write winning. Today the transaction keeps each change consistent, but there is no check for stale reads.
- Store an indexed breach time on each ticket instead of computing breach for every open ticket on each request. This is what would break first at 100x the data, because alerts and the dashboard scan all active tickets.
- Add integration tests for the HTTP layer, especially the permission rules, the bulk results and the preview endpoints. Only the domain rules (lifecycle, SLA clock, status-change decision, timeline rebuild) have unit tests today.
- Harden the API: login rate limiting, security headers, and schema validation on every request body and query.
- Keep the login token in an httpOnly cookie instead of localStorage, which needs a same-site setup between the Vercel and Render domains.

## What are you least happy with in this codebase, and why?

1. **Breach is computed on every request.** Alerts and the dashboard recalculate elapsed time for every active ticket each time. It is correct and both share one definition, but it is what would break first at 100x the data. I would store an indexed breach time and update it whenever the clock changes.
2. **The frontend page files are too long.** The queue and ticket pages should be split into smaller components. I put getting every goal working ahead of that.
