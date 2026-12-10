# Decisions
 
Log the decisions that actually shaped this codebase — the ones where a real alternative existed and
you picked one. At least five entries. For each: what you chose, what you rejected, and why. At least
one entry must be a decision you later reversed — say what changed your mind. It can be any entry
below, not necessarily the last one; add a **Later reversed:** line to whichever one it is.
 
## Decision 1: Where the rules live
 
- **Chose:** A separate Express API that owns every rule (permissions, status moves, the SLA clock). The Next.js app only displays what the API says. Inside the API the layers are routes, middleware, controllers, services, and a `domain/` folder of pure functions.
- **Rejected:** Putting the logic in Next.js route handlers or server actions, which would have meant one project and one deploy.
- **Why:** Goal 1 says the role difference must hold on the server, and I wanted exactly one copy of each rule. With a plain API, a script or Postman hits the same checks as the browser. Keeping the lifecycle and SLA rules as pure functions also meant I could test them with Jest without a database. The cost is two deployments and CORS to configure.
 
## Decision 2: How the SLA clock is stored
 
- **Chose:** Two fields on the ticket, `slaConsumedMs` and `slaRunningSince`. Leaving a running state (New or Open) adds the time since `slaRunningSince` to the consumed total and clears it. Entering a running state sets it to now. Elapsed time is consumed plus, if the clock is running, now minus `slaRunningSince`. Breached is elapsed at or over the target for the priority, and at risk starts at 80% of it.
- **Rejected:** Computing `now - createdAt` (it cannot skip Pending time), and storing a deadline that gets pushed back on every resume (it hides how much time was actually used and is easy to get wrong by one step).
- **Why:** Pending has to pause the clock, and this representation does that with two numbers and no history lookup. I checked it with a worked example: Open 1h, Pending 3h, Open 2h gives 3h consumed. The cost is that "breached" is not a stored field, so it cannot be indexed directly. A reopened ticket also keeps its consumed time, so one that had already breached breaches again straight away.
 
## Decision 3: Alerts are computed when read
 
- **Chose:** No alert records. An alert is any active ticket (New, Open or Pending) whose elapsed time is at 80% of its target or more and whose acknowledgement is empty. The only stored thing is `slaAlertAcknowledgedAt`, which is cleared whenever the ticket goes back to Open.
- **Rejected:** A collection of alert documents kept up to date by a scheduled job, which means a cron process and a way for stored alerts to go stale.
- **Why:** The brief wants a reopened ticket's alert to come back, and with a stored flag that is just one field to reset in one place. The dashboard's "breaching" number uses the same definition, so the two screens cannot disagree. The cost is that every alerts or dashboard call looks at all active tickets. At 100x the data I would store an indexed breach time and update it whenever the clock changes.
 
## Decision 4: History in its own append-only collection
 
- **Chose:** A `timelineevents` collection with one document per status change, reassignment and reply. Its schema fields are immutable, and I wrote no update or delete code or routes for it, so there is nothing for a supervisor to call. A status change and its event are saved in one Mongo transaction.
- **Rejected:** An array of events inside the ticket document, and enforcing "nobody can edit it" by role checks.
- **Why:** The brief says not even supervisors can rewrite history. A role check can be wrong or bypassed, while a path that does not exist cannot. A separate collection also keeps the ticket document small. The transaction is why I used Atlas: transactions need a replica set. The cost is an extra query to show a ticket's history.
 
## Decision 5: One decision function for previews and for real actions
 
- **Chose:** A pure function `evaluateStatusChange` that checks access, archived state, who may close, the transition map and the new clock values. `changeStatus` calls it, and so do the preview endpoints, which write nothing.
- **Rejected:** A `dryRun` flag passed through the real service code, or separate preview logic written next to it.
- **Why:** Two copies of a rule drift apart, and a preview that says "allowed" for something the real action refuses is worse than no preview. The real endpoint still re-checks everything, since the ticket can change between the preview and the click. The cost is a refactor of core code late in the project, which I covered with unit tests first.
 
## Decision 6: Bulk actions reuse the single-ticket services
 
- **Chose:** Bulk reassign and bulk close loop over the ids, call the same service function a single action uses, catch each failure, and return `[{ ticketId, ok, reason }]`.
- **Rejected:** One transaction around the whole batch, and a separate bulk code path with its own checks.
- **Why:** The brief asks for a per-ticket report of what succeeded and what was refused. One transaction would roll everything back because of one ineligible ticket. A separate path is where permission bugs hide, because an agent could do in bulk what they cannot do singly. The cost is that a batch is not atomic, and a very large one would be slow.
 
## Decision 7: When a Pending ticket goes back to Open
 
- **Chose:** Replies carry an immutable `fromCustomer` flag. Only a customer-visible reply marked as coming from the customer moves a Pending ticket back to Open and restarts the clock.
- **Rejected:** My first version, where any customer-visible reply on a Pending ticket did that.
- **Why:** The customer has no login, so an agent records what the customer said. In the first version I treated "visible to the customer" as "written by the customer", but an agent's own reply is also customer-visible, and it restarted the clock on a ticket that was supposed to be waiting on the customer. The brief defines Pending as waiting for the customer, so who wrote the reply has to be explicit.
- **Later reversed:** I only noticed it when I read through the finished reply service against goal 4. I added the `fromCustomer` field to the Reply model, changed the check, and added a "Customer replied" option in the reply box. The cost is that an agent has to pick the right option, and the wrong choice changes the clock.
 
## Decision 8: Frontend state and the login token
 
- **Chose:** TanStack Query for server data, queue filters and paging in the URL, and a small React context for the session. The token is kept in `localStorage` and sent as a Bearer header. The API loads the user from the database on every request instead of trusting the role in the token.
- **Rejected:** Redux, and an httpOnly cookie for the token.
- **Why:** Nearly all state here belongs to the server, so Redux would have been boilerplate around fetching. URL filters also give shareable views for free. 
 