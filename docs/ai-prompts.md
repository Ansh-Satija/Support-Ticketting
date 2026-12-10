# AI prompts

The prompts you actually used, in the order you used them, grouped by what you were trying to achieve. For each significant one: what you asked, what you got back, and what you had to correct.

Include at least one prompt that produced something wrong, and what you did about it.

If you did not use AI at all, say so here, and describe your process instead.

## How I used AI
 
I used two tools. I used Claude in a chat to plan the architecture, decide the rules (the status transitions, how the SLA clock pauses, who may do what), review code and draft prompts. I used Codex to generate the code, one small task at a time. Every task prompt started with "Read ASSIGNMENT.md and AGENTS.md first", where `AGENTS.md` held the stack, the layering rules and the domain rules I had decided. After each prompt I read the diff, ran it, and committed it myself.

## 1. Foundation: auth, tickets, replies, timeline (goals 1, 2, 3, 9)
 
### Prompt
 
"Scaffold `backend/` (Express, Mongoose) and `frontend/` (Next.js). Add a User model, `POST /auth/login` with bcrypt and JWT, and `authenticate` and `requireRole` middleware, plus a seed script." Then: the Ticket model and `canActOnTicket` with create, read, update, archive and restore endpoints. Then: a Reply model with an internal-note flag, and an append-only TimelineEvent collection with no update or delete code.
 
### What you got
 
A working layered backend (routes, controllers, services, models), JWT login, a permission helper used by the ticket and reply services, and an immutable timeline collection.
 
### What you corrected
 
I checked that permissions are enforced in the services and not only in the UI, and that nothing in the code can update or delete a reply or timeline event.
 

## 2. Lifecycle and SLA clock (goal 4)
 
### Prompt
 
"Implement `domain/transitions.js` and `domain/sla.js` as pure functions, with Jest tests for illegal moves, the reopen-window boundary, pause on Pending, resume on Open and no double counting. Do not touch controllers yet." Then: "Add `PATCH /tickets/:id/status` using the domain functions, with the ticket update and timeline event in one Mongo transaction, and a 409 with the reason for illegal moves."
 
### What you got
 
A transition map, SLA clock functions that store consumed time plus a running-since timestamp, unit tests, and a transactional status endpoint.
 
### What you corrected
 
I checked the clock with a worked example before trusting it: Open for 1 hour, Pending for 3 hours, Open for 2 hours should give 3 hours consumed.
 

## 3. Collaborators, search, bulk actions, CSV (goals 5, 6, 7)
 
### Prompt
 
"Add collaborators and a 'my tickets' query. Add `GET /tickets` with text search, filters, sorting, pagination and a total count, all in the database query. Add bulk reassign and bulk close that process each ticket independently and return `[{ticketId, ok, reason}]`, reusing the existing services, and a CSV export that applies the same filters as the list."
 
### What you got
 
A single aggregation for the list, bulk functions that call the same single-ticket services, and a CSV export that reuses the list query.
 
### What you corrected
 
I checked that an agent's list, export and bulk actions are all limited to their own tickets, and that one refused ticket does not fail the whole batch.


 
## 4. Dashboard and alerts (goals 8, 10)
 
### Prompt
 
"Add dashboard aggregations (open, pending, resolved this week, breaching; counts by status and by agent; resolved per week for the last 8 weeks). Add alerts: tickets past target or within the at-risk window, computed at query time, plus acknowledge for the assigned agent. The acknowledgement must reset if the ticket is reopened and breaches again."
 
### What you got
 
Aggregation pipelines for the dashboard with empty weeks filled in as zero, an alerts query that shares the SLA definition of "breached", and an acknowledgement that is cleared on reopen.
 
### What you corrected
 
I checked that the dashboard "breaching" count matches the alerts list, and that only the assigned agent can acknowledge.
 

 
## 5. Frontend (all goals)
 
### Prompt
 
"Build login, the queue page (URL-driven filters, pagination, row selection, bulk actions with a per-ticket result display) and the ticket detail page (replies, timeline, status actions showing server error reasons)." Then the dashboard and alerts pages. Later: a New ticket page, edit and archive, reassign and collaborator controls for supervisors, agent emails instead of ids, an Export CSV button, and a three-way reply type.
 
### What you got
 
All the main pages working against the API, but the first version had gaps I found while checking it against the brief: no way to create or edit a ticket, no archive button, no CSV button, assignees shown as id fragments, and no collaborator controls.
 
### What you corrected
 
I wrote follow-up prompts for each missing piece and checked the build and the behaviour after each one.


## 6. A prompt that produced something wrong, and the bug fixes (goals 3, 4, 2, 9)
 
### Prompt
 
The original reply prompt (section 1) and the status prompt (section 2).
 
### What you got
 
Reply handling that moved a Pending ticket back to Open on **any** customer-visible reply, including an agent answering the customer. That is wrong, because Pending means waiting on the customer, and an agent's own reply restarted the SLA clock. When I reviewed the finished code I found three problems:
 
- Any customer-visible reply reopened a Pending ticket.
- Archived tickets could not be listed or opened, so restore only worked if you already knew the ticket id.
- A reassignment was saved and its timeline event was written afterwards, outside a transaction, so a failure could leave the history incomplete.
 
### What you corrected
 
I asked Codex for one commit per fix:
 
- Replies now carry an immutable `fromCustomer` flag, and only a customer-visible reply marked as coming from the customer moves a Pending ticket to Open.
- The list accepts `archived=true`, and archived tickets can be read and restored, while changes to them are refused with a reason.
- The ticket update and the reassignment event are now written in one transaction.
 
## 7. Seed data
 
### Prompt
 
"Extend the seed script so it is safe to re-run and creates about 25 tickets covering every case: one 5 minutes from breach, one already breached, one paused in Pending, closed tickets just inside and outside the reopen window, a resolved ticket, an archived ticket and an acknowledged alert."
 
### What you got
 
The first seed script created only users, so the app was empty. After this prompt it created users and demo tickets with matching timeline events.
 
### What you corrected
 
I read the script to see that its SLA states are set relative to the moment it runs, so they drift over time. I noted this for the reviewer in `SUBMISSION.md`.
 
## 8. Preview before acting and the SLA explainer (extra)
 
### Prompt
 
"Move the status-change rules into one pure function, `evaluateStatusChange`, that `changeStatus` also calls. Add `POST /tickets/:id/status/preview` and `POST /tickets/bulk/preview`, which write nothing." Then: "Add `GET /tickets/:id/sla` that rebuilds running and paused segments from the timeline and returns both the reconstructed and the stored consumed time, with tests." Then the frontend: a clock bar, a status preview and a bulk preview table.
 
### What you got
 
The shared decision function, the preview endpoints and the SLA endpoint with tests.
 
### What you corrected
 
The SLA endpoint at first did not return the segments the clock bar needs, so I asked for them to be added. I also confirmed with a simulated lifecycle that the rebuilt time and the stored time match.
 
## 9. Deploy preparation and review
 
### Prompt
 
"Prepare production config without committing secrets: start script, CORS from `CLIENT_ORIGIN`, `.env.example` files, a health endpoint and a root README." And a read-only audit: "Do not change any files. Audit the backend against goals 1, 4, 7, 9 and 10 and report only real problems with file and line references."
 
### What you got
 
Production configuration, a README and a health endpoint, and a list of audit findings.
 
### What you corrected
 
I checked each audit finding myself before acting on it, and kept real credentials out of the repository.
 
