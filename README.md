# Roam car rentals

A responsive rental landing page with a MongoDB and Express REST API. The first `GET /api/cars` seeds a starter fleet when the database has no cars.

## Run locally

1. Install Node.js 18 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set `MONGODB_URI` to a MongoDB Atlas connection string.
4. In Atlas, allow your development IP in Network Access and create a database user with read/write access to the `roam` database.
5. Set `ADMIN_API_KEY` to a long random secret for inventory write routes.
6. Run `npm run dev`, then open `http://localhost:3000`.

## HTTP API

All responses are JSON. Health check: `GET /api/health`.
Inventory writes and all booking reads, updates, and deletes require an `x-admin-key` header matching `ADMIN_API_KEY`. Public car reads and customer booking creation do not require this key.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/cars` | List cars; optional `?category=Sports&maxPrice=200` |
| GET | `/api/cars/:id` | Get one car |
| POST | `/api/cars` | Add a car |
| PATCH | `/api/cars/:id` | Update car fields |
| DELETE | `/api/cars/:id` | Delete a car |
| GET | `/api/bookings` | List bookings |
| GET | `/api/bookings/:id` | Get one booking |
| POST | `/api/bookings` | Book dates: `{ "carId": "…", "customerName": "Alex Morgan", "email": "alex@example.com", "pickupDate": "2030-06-10", "returnDate": "2030-06-13" }` |
| PATCH | `/api/bookings/:id` | Set booking status, for example `{ "status": "cancelled" }` |
| DELETE | `/api/bookings/:id` | Delete a booking |

Booking creation checks dates, validates email, computes the price, and prevents overlapping confirmed bookings for a car. `POST`, `PATCH`, and `DELETE` write to the database, so use them against your own database.

## Deploy to Vercel

Import the GitHub repository into Vercel, set `MONGODB_URI` in Project Settings → Environment Variables, then deploy. The included `vercel.json` routes `/api/*` to the serverless API. In MongoDB Atlas, allow network access from Vercel (for a simple setup, `0.0.0.0/0`; use strong database credentials). Redeploy after changing environment variables.
