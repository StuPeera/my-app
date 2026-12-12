# Pit.Stop

Pit.Stop is a Thai-language car repair shop workspace built with React, Vite,
Express, and PostgreSQL.

## Features

- Modern dashboard with repair workload metrics
- Case browser with search and status filters
- Repair case records for owner, vehicle, diagnosis, cost, employee, and notes
- View/edit workflow for each repair case
- Thai-language interface and Thai baht formatting
- Light and dark themes
- Shop name, currency, and compact-list settings
- Sign-in and customer sign-up
- Admin, employee, and customer roles
- Admin account management
- Customer-only order/status access
- Reusable PostgreSQL schema in `server/schema.sql`

## Run locally

1. Create `server/.env` with `DATABASE_URL=<postgres connection string>`.
   To bootstrap the first admin, also set `ADMIN_EMAIL` and `ADMIN_PASSWORD`
   (password must be at least 8 characters).
2. Start the server:
   `cd server && node --env-file=.env index.js`
3. Start the client:
   `cd client && npm run dev`

The Vite client proxies `/api` requests to `http://localhost:3000`.
"# my-app" 
