# Support Ticketing

A support ticketing app for supervisors and agents. It includes ticket queues, assignment and collaboration, replies, status history, SLA tracking, alerts, and dashboard reporting.

## Run locally

Requirements: Node.js, npm, and a MongoDB Atlas connection string.

1. Install dependencies:

   ```powershell
   cd backend
   npm install
   cd ..\frontend
   npm install
   cd ..
   ```

2. Create local environment files:

   Create `backend/.env` manually with these variable names and your local values:

   ```dotenv
   PORT=4000
   CLIENT_ORIGIN=http://localhost:3000
   JWT_SECRET=replace-with-a-long-random-secret
   JWT_EXPIRES_IN=1d
   ATLAS_DB_USERNAME=your-atlas-database-username
   ATLAS_DB_PASSWORD=your-atlas-database-password
   ATLAS_DB_URL=your-atlas-connection-string-with-<username>-and-<password>-placeholders
   SEED_PASSWORD=replace-with-a-strong-demo-password
   ```

   Use the Atlas driver URI for `ATLAS_DB_URL`, keeping `<username>` and `<password>` as placeholders; the backend fills them from the separate username and password values. Keep `.env` local and private.

   Copy the frontend example:

   ```powershell
   Copy-Item frontend\.env.example frontend\.env.local
   ```

   The frontend example points to `http://localhost:4000` by default.

3. Seed demo accounts and sample tickets:

   ```powershell
   cd backend
   npm run seed
   ```

4. Start the backend and frontend in separate terminals:

   ```powershell
   cd backend
   npm run dev
   ```

   ```powershell
   cd frontend
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000). The API health endpoint is [http://localhost:4000/health](http://localhost:4000/health).

### Seeded demo accounts

The seed script creates these accounts. Their shared password is the value of `SEED_PASSWORD` in `backend/.env`.

- supervisor@example.com
- agent1@example.com
- agent2@example.com
- agent3@example.com

## Deployment notes

- **MongoDB Atlas:** Use an Atlas replica set deployment. MongoDB transactions used by the API require replica set support. Configure the backend's `ATLAS_DB_URL`, `ATLAS_DB_USERNAME`, and `ATLAS_DB_PASSWORD` values in the hosting environment.
- **Render API:** Set the backend service root to `backend`, install with `npm install`, and start with `npm start`. Configure `PORT`, `CLIENT_ORIGIN`, `JWT_SECRET`, `JWT_EXPIRES_IN`, and the Atlas and seed variables from `backend/.env.example`. Render's free tier sleeps when idle, so the first request after inactivity can take about a minute. The health endpoint is `/health`.
- **Vercel frontend:** Set the project root to `frontend` and configure `NEXT_PUBLIC_API_URL` to the deployed Render API origin, without a trailing slash.

Environment example files contain placeholders only. Do not commit `.env` or `.env.local` files or production secrets.
