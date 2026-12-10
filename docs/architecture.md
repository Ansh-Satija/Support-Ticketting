# Architecture

Answer each of these, in your own words, once the system has taken real shape.

## What are the moving pieces, and how do they talk to each other?
 
There are three pieces: a Next.js frontend, an Express API, and a MongoDB database on Atlas.
 
```
Browser (Next.js, React Query)
      |  HTTPS, JSON, Authorization: Bearer <JWT>
      v
Express API
  routes -> authenticate -> controllers -> services -> models
                                              |
                                              +-> domain/ (pure functions, no DB)
      |  Mongoose
      v
MongoDB Atlas (users, tickets, replies, timelineevents)
```

The browser only ever talks to the API, and only the API talks to the database. I did this on purpose. If the Next.js side held any rules, a second client (a script, Postman, a future mobile app) would skip them. The brief says the role difference has to be enforced on the server, so every permission check and every lifecycle rule lives in the API, and the UI only decides what to show.
 
Inside the API I kept the layers separate. Routes map URLs to controllers. Controllers read the request and call one service function. Services hold the logic and talk to Mongoose. The rules that are easy to get wrong (which status moves are allowed, how the SLA clock pauses and resumes, who may act on a ticket) are pure functions in `domain/` with no database in them, so I could unit test them with Jest without any setup. Bulk actions loop over the same service functions that single actions use, so there is only one copy of each rule and bulk cannot bypass a check.
 
The frontend uses the App Router with TanStack Query for server data. Almost everything on screen is data that belongs to the server (tickets, replies, alerts, dashboard numbers), so I did not add Redux. Queue filters, sorting and the page number live in the URL, which means every filter change is a new server query and a view can be bookmarked. The login token and user are kept in a small React context and `localStorage`.
 
Login is `POST /auth/login`: bcrypt compares the password, and the API returns a signed JWT. On every later request the `authenticate` middleware verifies the token and then loads the user from the database. I did that so a role change or a removed user takes effect immediately instead of waiting for the token to expire.

 
## Where does each piece run?
 
Locally, the frontend runs on port 3000 and the API on 4000, both pointing at an Atlas cluster. For the live version:
 
- Frontend on Vercel, with `NEXT_PUBLIC_API_URL` set to the API's address.
- API on Render's free tier, configured with environment variables (`ATLAS_DB_*`, `JWT_SECRET`, `CLIENT_ORIGIN`, and so on). `CLIENT_ORIGIN` is the exact Vercel URL, because CORS only allows that origin.
- Database on MongoDB Atlas, free tier.

 
## What is the request path for one representative user action?
 
I will use "an agent moves a ticket from Open to Pending", because it touches most of the system.
 
1. On the ticket page the agent picks Pending in the status dropdown. The page calls `POST /tickets/:id/status/preview`, and shows the server's answer (allowed, or the reason it is not) before the agent confirms.
2. The agent clicks update. The browser sends `PATCH /tickets/:id/status` with `{ status: "pending" }` and the JWT in the header.
3. The CORS check passes, then `authenticate` verifies the token and loads the user from the database.
4. The controller calls `changeStatus(user, id, "pending")` in the ticket service.
5. The service starts a Mongo transaction and loads the ticket.
6. It calls the shared decision function `evaluateStatusChange`. That checks that the agent is the assignee or a collaborator, that the ticket is not archived, that closing is supervisor only, that Open to Pending is in the allowed-moves map, and then works out the new SLA clock. For Pending, the running time so far is added to `slaConsumedMs` and `slaRunningSince` is cleared, so the clock stops.
7. If any check fails, the service throws an error with a status code (403 or 409) and a readable reason, the transaction rolls back, and the error handler returns `{ message }`. The page shows that message.
8. If everything passes, the service updates the ticket and inserts a `status_changed` event (old status, new status, who) into the timeline collection. Both writes are in the same transaction, so the history can never say something the ticket does not.
9. The API returns the updated ticket. The page refetches the ticket, its timeline and the alert count, and the SLA bar shows the clock as paused.

## What did I decide not to build, and why?
 
- **A customer portal or email intake.** The brief says agents and supervisors create tickets, and it asks for the internal queue that replaces the shared inbox. The customer is only a requester field. A customer reply is recorded by an agent with a flag, which is what moves a Pending ticket back to Open.
- **Real-time updates (websockets).** Refetching when the page loads or after an action is enough here. Websockets would add connection handling and hosting problems on free tiers for little gain, and conflicts are covered by the transaction plus the server's error messages.
- **A message queue or background jobs.** Everything the brief asks for is a quick database operation that must answer straight away, such as the per-ticket results of a bulk action or the reason for a refused move. Alerts are worked out when they are read, so no scheduled job has to flag tickets as they approach their target. I would add a queue for email notifications or very large exports.
- **User management screens.** Accounts are created by the seed script. The brief does not ask for sign up or an admin screen for users.

 
