# Roam car rentals

A responsive rental landing page with a MongoDB and Express REST API. The first `GET /api/cars` seeds a starter fleet when the database has no cars.

## Run locally

1. Install Node.js 18 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set `MONGODB_URI` to a MongoDB Atlas connection string.
4. In Atlas, allow your development IP in Network Access and create a database user with read/write access to the `roam` database.
5. Set `AUTH_SECRET` to a random value of at least 32 characters, and set `ADMIN_EMAIL` and `ADMIN_PASSWORD` for the admin login. The first database connection creates that admin account; changing the environment password resets it on the next connection.
6. Run `npm run dev`, then open `http://localhost:3000`.

## HTTP API

All responses are JSON. Health check: `GET /api/health`.
`POST /api/auth/register` creates a customer account, `POST /api/auth/login` signs in, `POST /api/auth/logout` signs out, and `GET /api/auth/me` returns the signed-in account. Sessions use an HTTP-only cookie. Customers must sign in to create a booking. Inventory writes and booking management routes require an admin session; customer registration cannot create admin accounts.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/cars` | List cars; optional `?category=Sports&maxPrice=200` |
| GET | `/api/cars/:id` | Get one car |
| POST | `/api/cars` | Add a car |
| PATCH | `/api/cars/:id` | Update car fields |
| DELETE | `/api/cars/:id` | Delete a car |
| POST | `/api/auth/register` | Create a customer account with `name`, `email`, and `password` |
| POST | `/api/auth/login` | Sign in with `email` and `password` |
| POST | `/api/auth/logout` | Clear the session |
| GET | `/api/auth/me` | Get the current account |
| GET | `/api/bookings` | List bookings |
| GET | `/api/bookings/:id` | Get one booking |
| POST | `/api/bookings` | Signed-in customer books dates: `{ "carId": "…", "pickupDate": "2030-06-10", "returnDate": "2030-06-13" }` |
| PATCH | `/api/bookings/:id` | Set booking status, for example `{ "status": "cancelled" }` |
| DELETE | `/api/bookings/:id` | Delete a booking |

Booking creation checks dates, validates email, computes the price, and prevents overlapping confirmed bookings for a car. `POST`, `PATCH`, and `DELETE` write to the database, so use them against your own database.

## Deploy to Vercel

Set `MONGODB_URI`, `AUTH_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` as Vercel production secrets, then deploy. In MongoDB Atlas, allow network access from Vercel using a restricted egress IP where available. Redeploy after changing environment variables.
