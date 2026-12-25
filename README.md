# VitaKinetic Backend

REST and real-time API behind **[VitaKinetic](https://vitakinetic.com/)**, a platform where people find personal trainers, gyms and fitness programs, and where trainers run their business online.

**Live site:** https://vitakinetic.com/

## Table of contents

- [What it is](#what-it-is)
- [Why it exists](#why-it-exists)
- [Who uses it](#who-uses-it)
- [Features](#features)
- [Tech stack](#tech-stack)
- [How the main flows work](#how-the-main-flows-work)
- [Technical challenges and how they are handled](#technical-challenges-and-how-they-are-handled)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- [API overview](#api-overview)
- [Real-time chat events](#real-time-chat-events)
- [Known limitations](#known-limitations)
- [License](#license)

## What it is

VitaKinetic is a two-sided fitness marketplace with a social feed. Trainers publish profiles and sell training programs. Members search for trainers and gyms, buy programs, chat with trainers and leave reviews. Admins run the platform from a separate dashboard.

This repository contains the backend only. It serves the public website, the trainer interface and the admin dashboard.

## Why it exists

| Problem | What the platform provides |
| --- | --- |
| It is hard to find a suitable, credible trainer nearby | Search by location, specialty, service type and rating, with admin-reviewed certifications and a verified badge |
| Trainers piece together separate tools for selling, invoicing and messaging | Programs, recurring billing, payouts, chat, reviews and earnings reports in one account |
| Gym information is scattered | Nearby gym search, with trainers linked to the gyms they work at |
| Platform owners need control over pricing and safety | Subscription plans, discount rules, moderation tools and analytics |

## Who uses it

| Role | What they do |
| --- | --- |
| **Visitor** | Browses trainers, programs, public posts, nearby gyms and site content without an account |
| **Member** (`MEMBER`) | Buys programs, saves favorites, joins the feed, chats with trainers, writes reviews |
| **Trainer** (`TRAINER`) | Subscribes to a platform plan, publishes programs, receives payouts, tracks earnings, refers other trainers |
| **Admin** (`ADMIN`) | Reviews certifications, manages users, content, plans, support tickets and reports |
| **Super Admin** (`SUPER_ADMIN`) | Everything an admin does, plus managing admin accounts and database cleanup |

## Features

### Accounts and profiles
- Email registration with OTP verification, login, token refresh and logout
- Social sign-up, with Google, Facebook and Apple as platform types
- Password reset by OTP, password change and account deletion
- Trainer profiles with certifications, specialties, service types, portfolio, experience, booking link and social links

### Discovery
- Trainer search by name, specialty, service type and rating, sorted by distance when a location is given
- Nearby gym search, gym affiliation for trainers and manual gym entry
- Favorite trainers, programs and gyms
- Search trend tracking for admins

### Programs and orders
- Training programs with images, video, agreement PDF, duration, price and service types
- One-time, weekly, monthly or annual billing
- Time-limited promotional pricing with a cap on the number of buyers
- Order history, invoices, and trainer dashboards for earnings and recent transactions

### Payments and subscriptions
- Stripe Checkout for programs and trainer plans
- Stripe Connect Express onboarding and transfers to trainers
- Trainer plans with renewal, cancellation and access to the Stripe customer portal
- Discount rules: first-come, specific trainer, time-based and referral
- Admin plan changes and price overrides, with history
- Trainer referral codes and configurable referral rewards

### Community
- Posts with media, plus likes, comments, shares and impressions
- Feed filters for all trainers or favorite trainers
- Program and platform reviews, with trainer replies

### Chat, notifications and moderation
- One-to-one chat with image messages, unread counts and online status
- In-app notifications, and email through Gmail SMTP
- Forbidden-word filter on chat messages
- Message reports with admin-managed reasons, message removal and user blocking

### Administration
- Dashboard statistics and visitor tracking
- Management of users, trainers, programs, posts, orders and certifications
- Support tickets and newsletter subscribers
- Site content: FAQ, about, terms, privacy policy, disclaimer, contact information and founding team

## Tech stack

| Area | Technology |
| --- | --- |
| Runtime and language | Node.js, TypeScript |
| Web framework | Express 4 |
| Database | MongoDB with Prisma 6 |
| Real time | Socket.IO 4 |
| Payments | Stripe Checkout, Billing, Connect and webhooks |
| Authentication | JSON Web Tokens, bcrypt |
| Validation | Zod |
| File storage | AWS S3, with Multer for uploads |
| Email | Nodemailer (Gmail SMTP) |
| Gym data | Apify |
| Security and logging | Helmet, CORS allow-list, express-rate-limit, Morgan |
| Tooling | ESLint, Prettier, ts-node-dev |

## How the main flows work

### Buying a program

```mermaid
sequenceDiagram
    participant M as Member
    participant A as API
    participant S as Stripe
    participant T as Trainer account
    M->>A: POST /orders
    A->>A: Work out price and create pending order
    A->>S: Create Checkout session
    A-->>M: Checkout URL
    M->>S: Pay
    S->>A: checkout.session.completed
    A->>A: Record payment and update order
    A->>S: Request transfer
    S->>T: Funds transferred
```

### Becoming a selling trainer

1. Register, verify the email by OTP and submit the trainer profile.
2. Subscribe to a platform plan.
3. Complete Stripe Connect onboarding.
4. Publish programs. The API rejects new programs until steps 2 and 3 are done.

An admin reviews certifications separately. Accepting one gives the trainer the verified badge.

## Technical challenges and how they are handled

**1. One webhook, two kinds of billing.** Stripe sends similar events for trainer plans and for member program purchases. The handler verifies the signature, then uses metadata and stored subscription IDs to decide which records to update.

**2. Recurring billing for fixed-length programs.** A 12-week program can be billed monthly, but Stripe subscriptions continue until cancelled. The API sets a cancellation date on the subscription based on the program's duration.

**3. Paying trainers.** Money can only be transferred to a trainer with a completed Stripe account. New programs are blocked until onboarding is done, and the account is checked again before each transfer.

**4. Slow external gym data.** An Apify run can take up to a minute. Results are stored in MongoDB and reused while data for the area is under 30 days old. Coordinates are rounded so nearby searches share the same data. If Apify fails, the API returns the gyms it already has.

**5. Overlapping discounts.** Several pricing rules can match one trainer. The API removes expired, full, already used and ineligible rules, then sorts the rest by savings. A unique record per trainer and rule prevents reuse.

**6. Chat access and safety.** A trainer needs an active subscription to send or receive messages. Forbidden words are kept in memory, so checking a message does not need a database query.

**7. Distance search.** Trainer distance is calculated in the application with the Haversine formula, then results are filtered by radius (50 km by default) and sorted nearest first.

## Getting started

### Requirements

- Node.js 20 or later and npm
- MongoDB running as a **replica set** (MongoDB Atlas works), which Prisma needs for transactions
- Stripe, AWS S3, Gmail app password and Apify credentials for the features that use them

### Setup

```bash
git clone https://github.com/dev-rayhan-bd/vita-kinetic.git
cd vita-kinetic
npm install
```

Create a `.env` file using the [variables below](#environment-variables), then:

```bash
npx prisma db push
npm run dev
```

The API runs at `http://localhost:5000/api/v1` when `PORT` is 5000. On first start it creates a Super Admin with `SUPER_ADMIN_PASSWORD`. Set the account's email in `src/app/DB/index.ts` beforehand.

To receive Stripe webhooks locally:

```bash
stripe listen --forward-to localhost:5000/api/v1/stripe/payment-webhook
```

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start with automatic reload |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled server |
| `npm run generate-module <name>` | Create the files for a new module |

## Environment variables

Never commit `.env`. Use long, random values for every secret.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV`, `PORT` | Environment and port |
| `DATABASE_URL` | MongoDB connection string |
| `BACKEND_BASE_URL`, `FRONTEND_BASE_URL` | Public URLs. The frontend URL is used for Stripe redirects |
| `SUPER_ADMIN_PASSWORD` | Password for the first Super Admin |
| `BCRYPT_SALT_ROUNDS` | Password hashing cost, for example `12` |
| `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN` | Access token |
| `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES_IN` | Refresh token |
| `JWT_OTP_SECRET`, `JWT_OTP_EXPIRES_IN` | OTP token |
| `EMAIL`, `APP_PASS` | Gmail address and app password |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET` | File storage |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | Payments |
| `APIFY_TOKEN`, `APIFY_ACTOR_ID`, `APIFY_MAX_RESULTS` | Gym data |

## Project structure

```text
prisma/schema.prisma     Database models and enums
src/
  server.ts              Starts HTTP and Socket.IO
  app.ts                 Middleware, webhook and routes
  config/                Environment and Helmet settings
  app/
    DB/                  Super Admin seed
    errors/              Error classes and formatters
    middlewares/         Auth, validation, subscription and payment checks
    modules/             One folder per feature
    routes/              Registers every module
    scripts/             Module generator
    utils/               Stripe transfers, S3, email, sockets, pagination
```

Each module normally has `routes`, `controller`, `service` and `validation` files. Requests pass through them in this order: route, authentication, validation, controller, service, database.

## API overview

All paths start with `/api/v1`. Send the access token in the `Authorization` header for protected routes.

| Area | Paths |
| --- | --- |
| Accounts | `/auth`, `/users` |
| Trainers and gyms | `/trainers`, `/gyms`, `/specialties`, `/service-types`, `/socials` |
| Programs and orders | `/products`, `/custom-pricing`, `/orders`, `/payments` |
| Trainer plans | `/subscription-plans`, `/subscription-order`, `/subscription-pricing-rules`, `/subscription-admin-overrides` |
| Referrals | `/referrals`, `/applied-referrals`, `/referral-reward-settings` |
| Community | `/posts`, `/likes`, `/comments`, `/shares`, `/reviews` |
| Favorites | `/favorite-trainers`, `/favorite-products`, `/favorite-gyms` |
| Safety and support | `/moderation`, `/forbidden-words`, `/support`, `/notifications` |
| Administration | `/admin`, `/visitors` |
| Site content | `/faqs`, `/about-us`, `/terms-&-conditions`, `/privacy-policy`, `/disclaimer`, `/contact-us-info`, `/founding-teams`, `/newsletter-subscriber` |
| Stripe webhook | `/stripe/payment-webhook` |

Rate limits per IP address are 100 requests a minute overall and 5 a minute for login.

## Real-time chat events

Connect to the `/messages` Socket.IO namespace with a valid access token.

| Direction | Events |
| --- | --- |
| Client to server | `message`, `fetchChats`, `messageList`, `unReadMessages` |
| Server to client | `message`, `chats`, `messageList`, `unReadMessages`, `noUnreadMessages`, `onlineUsers`, `userStatus`, `new-notification`, `error` |

## Known limitations

- There are no automated tests yet.
- Trainer distance search loads all matching trainers before filtering, so it will slow down as the number of trainers grows.
- Online status and the forbidden-word list live in memory. Running several server instances would need a shared store such as Redis.
- Socket.IO needs a long-running server, so chat will not work reliably on serverless hosting, even though a `vercel.json` is included.

## License

The repository includes the [Apache License 2.0](LICENSE).
