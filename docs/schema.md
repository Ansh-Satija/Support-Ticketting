# Schema
 
MongoDB with Mongoose, so these are collections, not tables. There are four of them.
 
## Table by table: what columns and types does each one have?
 
**users**: `email` (String, unique, lowercased), `passwordHash` (String, hidden from queries by default), `role` (`supervisor` or `agent`), plus `createdAt` and `updatedAt`.
 
**tickets**: `subject`, `description`, `requester` (String), `category` (String), `priority` (`urgent`, `high`, `medium`, `low`), `status` (`new`, `open`, `pending`, `resolved`, `closed`), `assignee` (ObjectId to a user, or null), `collaborators` (array of user ObjectIds), `archived` (Boolean), `closedAt` (Date or null), the SLA fields `slaConsumedMs` (Number), `slaRunningSince` (Date or null) and `slaAlertAcknowledgedAt` (Date or null), plus timestamps.
 
**replies**: `ticketId`, `author` (user), `body`, `isInternal` (Boolean), `fromCustomer` (Boolean), `createdAt`.
 
**timelineevents**: `ticketId`, `type` (String), `actor` (user), `from` and `to` (any value, used for old and new status or assignee), `meta` (any object), `createdAt`.
 
## Which relationships are one-to-many, and which are many-to-many?
 
One-to-many: a user has many tickets as assignee, a ticket has many replies, and a ticket has many timeline events. Users also have many replies and many events as author or actor.
 
The one many-to-many is agents and tickets through collaborators. I stored it as an array of user ids on the ticket instead of a join collection. Collaborators per ticket stay small, and "my tickets" is one indexed query on `assignee` or `collaborators`.
 
## Which constraints are enforced by the database, and which by application code, and why?
 
MongoDB itself enforces very little: the unique index on email and the other indexes. Required fields, the enums, `min: 0` and the `immutable` flags on replies and timeline events are Mongoose rules, so they hold for anything that goes through my models. There are no foreign keys, so a ticket pointing at a missing user would not be caught by the database.
 
The rules that depend on other data live in application code: the allowed status moves and the 7 day reopen window (`transitions.js`), who may act on a ticket, that an assignee must be an agent, and that an assignee cannot also be a collaborator. I put them there because they need several fields at once, and as pure functions I could unit test them. Timeline immutability is mainly that no update or delete code exists for it.
 
## What did you deliberately denormalise?
 
- The clock state (`slaConsumedMs`, `slaRunningSince`) sits on the ticket. I could rebuild it from the timeline, but then every alert and dashboard read would replay history. The `/sla` endpoint does rebuild it, which I use as a check.
- `closedAt` is stored even though the timeline also knows it, so the reopen window is one comparison.
- `requester` is a plain string on the ticket. There is no customers collection because customers do not log in.
- Collaborators are embedded in the ticket, as described above.
 
I did not store a priority rank or a breach flag. Both are computed in the queries.
 
## What would break first at 100x the data?
 
Alerts and the dashboard. Breach is computed from the clock fields for every active ticket on each call, so those reads grow with the number of open tickets. I would store an indexed breach time and update it whenever the clock changes.
 
The weekly "resolved" chart is next. It reads `status_changed` events, but the only timeline index is on `ticketId` and `createdAt`, so it scans a lot of events. A `resolvedAt` field on the ticket or an index on type and date would fix it.
 
After that: the CSV export builds the whole file in memory and should stream, the list's total count recounts every match on each request, and the basic text index should move to Atlas Search.
 