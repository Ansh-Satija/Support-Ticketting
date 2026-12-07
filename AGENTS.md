# Support Ticketing: take-home project
Full requirements: ASSIGNMENT.md (the 10 goals are the cutoff; their exact rules are the real spec).
Deadline: 10 Dec 2026. Time is short, so build one task at a time and stay in scope.

## Stack
- client/: Next.js (App Router), TanStack Query for server data, filters in URL search params, auth in React context. No Redux.
- server/: Node + Express + Mongoose. MongoDB Atlas (replica set, so transactions work).
- Deploy: Vercel (client), Render (server), Atlas (db). Secrets only in .env; keep .env.example current.

## Architecture rules
- Server layering: routes -> middleware -> controllers -> services -> models. Controllers hold no business logic.
- All permissions and rules are enforced on the server. Hiding UI is cosmetic.
- canActOnTicket(user, ticket): supervisor always true; agent only if assignee or in collaborators.
- List and "my tickets" queries must also filter by assignee/collaborators for agents, not only single-ticket checks.
- Pure domain functions with unit tests: server/src/domain/transitions.js and sla.js.
- Bulk actions loop over tickets calling the same service functions as single actions, and return [{ticketId, ok, reason}]. No all-or-nothing batch.
- Timeline: separate append-only collection. No update/delete routes or model helpers, for anyone.
- Status change + timeline event are written in one Mongo transaction.
- Alerts are computed at query time. Only the acknowledgement is stored, and it is cleared when the ticket is reopened.
- Collaborators: array of user ids on the ticket, indexed.
- Archive = a flag. Default queries exclude archived tickets.
- Search, filter, sort and pagination (with total count) run in the database query.

## Domain rules
- Statuses: new, open, pending, resolved, closed.
- Allowed moves (proposed): new->open; open->pending|resolved; pending->open|resolved; resolved->closed|open; closed->open only within REOPEN_WINDOW_DAYS (proposed: 7) of closedAt.
- Pending = waiting on the customer. A customer reply on a pending ticket sets it back to open.
- Illegal move: HTTP 409 with a human-readable reason.
- SLA clock: runs in new/open, paused in pending, stopped in resolved/closed. Store slaConsumedMs and slaRunningSince. Elapsed = consumed + (now - runningSince) if running. On leaving a running state, fold the running time into consumed. On resuming, set runningSince = now.
- Target response time (proposed): urgent 1h, high 4h, medium 8h, low 24h. At-risk window (proposed): last 20% of target.

## Working style
- Do only the task I give. No extra features.
- Keep changes small and reviewable. Add unit tests for domain logic.
- After the change, explain non-obvious choices in 2-3 lines.
- Do not commit. I review and commit.