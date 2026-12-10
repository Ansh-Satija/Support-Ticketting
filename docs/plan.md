# Plan
 
## How did you break the work into sessions?
 
About 12 hours over 4 days, roughly one session a day.
 
1. Design and backend foundation: the data model, auth, tickets, replies and the timeline.
2. The rules and the queue: status moves, the SLA clock, collaborators, search, bulk actions, CSV, dashboard and alerts.
3. Frontend, then a review pass over everything against the ten goals, then fixes and seed data.
4. Preview and SLA explainer extra, deployment, and the docs.
 
## What order did you build in, and why that order?
 
Rules before screens. The lifecycle and SLA logic is the hardest part and everything else depends on it, so I wrote it first as pure functions with unit tests, before any endpoint used it. The API came before the UI because the API is the contract and the UI only displays what it returns. Within the backend I went from the thing others depend on to the things that depend on it: auth and permissions, tickets, then the lifecycle, then bulk and alerts, which reuse the same services.
 
I built in small slices (one task, then read the diff, run it, commit) so each commit could be explained later.
 
## What did you estimate versus what it actually took?
 
I estimated the 12 hours the brief suggests and used about that. The split was not what I expected. Codex made the CRUD, list and dashboard code quick, so the time went into the lifecycle and SLA rules, checking generated code, and the review pass. That pass found real bugs: a Pending ticket reopened by any visible reply, archived tickets that could not be opened to restore, and a reassignment event saved outside the transaction. Fixing them took longer than I planned, and I would budget more review time next time.
 
## What did you cut when you ran short?
 
- Optimistic locking, login rate limiting and request schema validation.
- Logging ticket creation, edits and collaborator changes in the timeline.
- Splitting the large frontend pages into components.
- All of the optional stretch ideas, and anything beyond the ten goals except the preview and SLA clock extra.
 
