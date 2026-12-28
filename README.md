# PropElite — Where Dreams Find Their Address

PropElite gives every real estate agency or independent consultant its own public page and AI assistant. The assistant answers visitors from the agency's listings and services, requests viewings, captures contact details, and creates follow-ups. The agency manages everything from one private dashboard.

Built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS 4**, **Framer Motion**, and **SQLite** (`better-sqlite3`).

> Note on Framer: the site uses **Framer Motion** for animation inside the Next.js codebase. It is not built in the Framer website builder.

## Run it

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For a production build:

```bash
npm run build
npm start
```

The database is created and seeded on the first request that uses it. No extra setup step is needed.

## Demo accounts

| Profile | Sign-in email | Password |
| --- | --- | --- |
| PropElite (agency, Ludhiana) — full demo with leads, visits and follow-ups | `demo@skyline.estate` | `demo1234` |
| Staff agent at PropElite — separate login with limited access (no Team or Settings) | `agent@skyline.estate` | `demo1234` |
| Capital Crest Realty (consultant, New Delhi) | `rohan@capitalcrest.example` | `demo1234` |
| Urban Nest Realty (agency, Bengaluru) | `nisha@urbannest.example` | `demo1234` |
| Coastal Keys Realty (agency, Panaji) | `maria@coastalkeys.example` | `demo1234` |
| Punjab Prime Realty (agency, Ludhiana) — INR listings for the Indian demo | `harpreet@punjabprime.example` | `demo1234` |

Demo public pages:

- `/site/skyline-realty`
- `/site/capital-crest-realty`
- `/site/urban-nest-realty`
- `/site/coastal-keys-realty`
- `/site/punjab-prime-realty`

## What is included

### Public website

- `/` — marketing site: product overview, how it works, storefront preview, audience sections, FAQ and calls to action.
- `/agencies` — searchable agency and consultant directory with filters for type, city and keywords.
- `/site/[slug]/properties/[id]` — a full property details page for each listing: photo gallery, price and verified valuation, specs, description, features, nearby facilities, map and virtual tour, a **property visit request** form, a **property enquiry** form and direct agency contact details.
- `/site/[slug]` — each agency's own public page: hero, listings with sale/rent, search by city or locality, residential/commercial and nearby facility filters, a Google Maps view with directions for listings with coordinates, nearby schools, hospitals and markets when the agency has added them, a **price comparison** section (available listings compared by price, size and locality, with asking price and verified market valuation shown in separate columns), **virtual property tours** (360-degree images with drag-to-look or an embedded external tour), services with prices and downloadable quotations, about section, contact details with a **request a callback** form (saves the phone number as a lead with source "Callback request"), enquiry form, and the AI chat widget.
- `/register` and `/login` — sign-up and sign-in for agencies and independent consultants. New sign-ups get a verification email with a one-time link (`/verify-email`). Until the email is confirmed, the owner sees a small banner in the dashboard with a button to send a new link.
- `/forgot-password` and `/reset-password` — request a one-time reset link and choose a new password. Links expire after 30 minutes and work once. Owners, staff accounts and the platform owner can all reset. Without an email provider configured, local development shows the link on screen instead of sending email. The platform admin page (`/admin`) has an **Email delivery test** card that shows if email is set up and sends a test message.

### Subscription plans

PropElite charges real estate agencies a monthly subscription. Buyers and tenants use public agency pages and chatbots for free. Pricing is shown on `/pricing` and can be changed in the dashboard under **Subscription** (`/dashboard/plan`).

| Plan | Monthly price | Services | Features unlocked |
| --- | --- | --- | --- |
| Starter | ₹999 | Property management + basic chatbot | Properties, public page, basic AI chat, services, quotations, documents, lead capture |
| Professional | ₹1,999 | CRM + AI chatbot + appointments | Everything in Starter, plus CRM (lead pipeline, follow-ups, team accounts), appointments (visits), custom AI assistant settings and the AI description generator |
| Business | ₹3,999 | All features + automation + analytics | Everything in Professional, plus automation and analytics |

- New sign-ups start on the Starter plan. Demo agencies are on Business so every feature can be tried.
- The account owner changes the plan on the Subscription page. Managers and agents cannot change it.
- Locked dashboard pages redirect to the Subscription page with a note. Locked API actions return 403 with the plan that includes the feature. Hidden menu items follow the same rules.
- **Prices are proposed for testing with customers, not guaranteed market rates.** Payment collection is not connected yet, so changing a plan updates the workspace features without taking money.

### Multi-agency SaaS model

- **Separate workspaces** — every agency or consultant that registers gets its own account, dashboard, public page (`/site/...`) and AI assistant. All data is keyed to that agency.
- **Private data** — every dashboard read and write (properties, services, leads, messages, visits, follow-ups, notifications, agents) is limited to the signed-in user's agency. Another agency cannot read or change it.
- **Staff login accounts** — each agency can give its agents their own email and password from the Agents page. An agent signs in on the same login page and sees only their own agency's dashboard.
- **Roles** — Owners manage the business profile, team and everything else. Managers can manage the team and day-to-day work. Agents can handle properties, leads, visits, services and the assistant, but cannot open Team or Settings.
- **Own AI assistant** — each agency has its own assistant name, greeting, tone and on/off switch. It answers only from that agency's listings and services.

### Agency dashboard (`/dashboard`)

- **Overview** — available listings, new leads, upcoming visits, open follow-ups, recent leads, visit list, next tasks and listing snapshot.
- **Analytics** — business overview for owners: total properties listed, available and sold property counts, total customer enquiries, most viewed properties, agent performance (leads, wins, visits, completed visits) and appointment statistics by status. A property view is counted once per visitor session when the visitor opens the listing map, asks the assistant about it or starts a booking for it.
- **Automation** — always-on rules that handle routine work. New enquiries are assigned to the active agent with the fewest open leads. The system writes a short summary of the customer's requirements, saves it on the lead, queues a confirmation email to the customer, alerts the assigned agent and schedules a follow-up task for the next morning. Booking a viewing alerts the assigned agent and schedules customer reminders 24 hours and 2 hours before the visit. Rescheduling moves the reminders and alerts the agent; cancelling or completing a visit cancels the remaining reminders, and cancelling also alerts the agent. When `RESEND_API_KEY` or the WhatsApp Cloud API keys are set, a background scheduler checks every minute, moves due reminders to the send queue and sends ready messages and visit confirmations by themselves. Without keys, messages wait in the dashboard with Send (email app or WhatsApp) and Mark as sent buttons. The Automation page lists the rules, requirement summaries, ready and scheduled messages with an auto-send status, and a recent activity log. Leads also show their requirement summary and it updates when the customer shares more or staff edit the lead.
- **Properties** — add, edit, feature, change status, or remove listings. Each listing has a title, description, type (flat, house, plot, commercial, shop and more), purpose (sale or rent), asking price, currency, location, size, rooms, features, description and up to 8 photos. The description field has a **Generate with AI** button: fill in the title and basic details (location, size, bedrooms, features, nearby places) and the app writes a professional description from those facts only. It uses OpenRouter when `OPENROUTER_API_KEY` is set, or OpenAI when `OPENAI_API_KEY` is set, otherwise a built-in template. The agent can edit the text before saving; the generator does not invent features or make ownership or legal claims. Each listing can also have an optional **verified market valuation** (amount, source and a verified switch) and a **virtual tour** (an external tour link and up to 4 uploaded 360-degree images). Optional latitude and longitude place the listing on the public map view. Optional nearby schools, hospitals and markets show on the public page and power the nearby facility filter and assistant search. Each listing also tracks views for the analytics page. Photos can be uploaded from the device (JPG, PNG or WEBP, up to 8 MB each) or added by link. The "Mark as" menu on each card sets the listing to Available, Sold or Rented in one step. New or edited listings appear on the public page immediately, and the public page shows a photo gallery when a listing has more than one photo.
- **Services & quotes** — manage services with pricing, included features, and an optional quotation file (PDF, PNG, JPG or WEBP, up to 8 MB). Files can be viewed, downloaded, replaced or removed.
- **Documents** — store property papers and agency records (title deeds, ownership records, encumbrance certificates, tax receipts, NOCs, lease agreements, floor plans and more). Upload a PDF, PNG, JPG or WEBP file up to 8 MB, link it to a property or keep it as a general record, add notes, and set a verification status: Pending review, Verified or Needs attention. "Verified" records that a staff member checked the uploaded copy and shows who marked it and when. It is not a legal title check and does not prove ownership, and the AI assistant does not verify documents. Documents are private: only the signed-in agency can list, open or delete them.
- **Leads & follow-ups** — search and filter leads, change lead status, add follow-up tasks, and mark tasks done or pending. Website enquiries and assistant conversations create leads automatically.
- **Visits** — viewing requests from the assistant arrive as pending. Confirm, cancel, complete, reopen or reschedule them. Staff can also schedule a visit manually. The form checks if the property or the lead's assigned agent already has a visit within one hour and shows the clash before saving. Confirming, rescheduling or cancelling a visit creates a customer notification that staff can send by email or WhatsApp from the visit card.
- **AI assistant** — change the assistant name, greeting, tone and on/off state, then test it in a safe preview panel. Preview messages do not create leads, visits or tasks.
- **Agents (Team)** — add, edit, pause or remove agents. Set an optional email and password to give an agent a separate dashboard login. Active agents can sign in; paused agents cannot. Only the account owner or a manager can open this page.
- **Settings** — edit the business profile, contact details, cover image, public web address (`/site/...`) and assistant details. The profile drives both the public page and the directory card. Only the account owner can open this page.

### AI assistant behaviour

The assistant works without any external AI account. It reads the agency's own data and handles:

- Property search by purpose, type (flat, house, villa, plot, commercial, shop), bedrooms/BHK, city or area and budget ("2 bedroom apartments for rent", "villas under 5M", "3 BHK house under ₹70 lakh in Ludhiana", "commercial shop for rent"). Budgets accept ₹/Rs/INR and words like lakh, crore, k, million. A budget of ₹5 lakh or more is treated as a purchase budget unless rent is mentioned. If a city or area is named, the assistant prefers listings there. If nothing matches exactly, it shows the closest available options and says so.
- **AI property recommendations** — ask for a recommendation ("recommend a property", "what suits me") and the assistant ranks available listings by the visitor's budget, location, purpose, type and bedrooms. It remembers preferences shared earlier in the same chat, so a follow-up like "what do you recommend?" uses the budget and area already given.
- **Price comparison** — ask "compare property prices in Mumbai" to get available listings side by side by asking price, size, price per unit and locality. The assistant also answers "what is the market valuation of ...?" by separating the asking price from the verified market valuation and saying when no verified valuation exists.
- Search results appear in the chat as property cards with photo, price, title, area, city, type, BHK, size and status, plus "Details" and "Book viewing" buttons. Cards are saved with the chat history.
- Property details, prices, features, nearby schools, hospitals and markets, availability and "price negotiable?" questions. Location search covers city and locality names in the listings, and search words like "near a school" or "near a hospital" prefer listings that have that nearby facility.
- Service and fee questions, including service names, pricing and quotation availability.
- Viewing requests with natural dates and times ("Saturday at 3 pm", "tomorrow at 4pm", "25 December at 11:00").
- Contact capture (name, email, phone) and callback requests.
- Office details, opening-hours questions and general "about" questions.
- Lead and follow-up creation, plus an offline mode that still saves messages and contact details when the assistant is paused.

Open-ended questions that do not match a known intent fall back to a safe reply. If `OPENROUTER_API_KEY` or `OPENAI_API_KEY` is set, those open-ended questions are sent to that AI provider with a system prompt limited to the agency's own facts. OpenRouter wins when both keys are set. Listings, bookings, contact capture and follow-ups always use the built-in logic.

## Environment variables

Copy `.env.example` to `.env.local` and change values as needed.

| Variable | Purpose |
| --- | --- |
| `AUTH_SECRET` | Long random value used to sign the login cookie. Set this in production. |
| `OPENROUTER_API_KEY` | Optional. Enables OpenRouter for open-ended chat fallback and listing descriptions. |
| `OPENROUTER_MODEL` | Optional. OpenRouter model name. Default: `openai/gpt-4o-mini`. |
| `OPENAI_API_KEY` | Optional. Enables OpenAI for open-ended chat fallback and listing descriptions when no OpenRouter key is set. |
| `OPENAI_MODEL` | Optional. Defaults to `gpt-4o-mini`. |
| `RESEND_API_KEY` | Optional. Enables real email for password reset links and sign-up verification (Resend). |
| `EMAIL_FROM` | Optional. Sender shown on those emails. Defaults to `PropElite <onboarding@resend.dev>`. |
| `APP_URL` | Optional. Public address used in emailed links, e.g. `https://app.example.com`. |
| `DATABASE_PATH` | Optional. Defaults to `data/dari.db`. |

## Data and uploaded files

- Database: `data/dari.db` (SQLite). Created and seeded automatically.
- Quotation uploads: `data/uploads/`. Served only through `/api/files/[name]`, which validates the stored file name and type.
- Demo agencies get generated sample quotation PDFs so the download flow can be tried immediately.

For production on a serverless host, replace the local SQLite and local uploads with a hosted database and object storage (for example, Postgres and S3-compatible storage). The data access is centralised in `lib/db.ts` and `lib/services.ts`, which keeps that move straightforward.

## Checks

```bash
npm run typecheck
npm run build
```

With the app running, an end-to-end API smoke test is included:

```bash
node scripts/smoke.mjs
```

It covers public pages, chat search, details, booking and contact capture, preview isolation, demo login, registration, property CRUD, ownership checks, quotation upload and download, file type and size rejection, settings and slug changes, public contact form leads, lead status changes, follow-up completion, visit scheduling and assistant pause/offline mode. It removes the data it creates.

## Project map

```text
app/
  page.tsx                      Landing page
  agencies/                     Public directory
  site/[slug]/                  Public agency website
  login/, register/             Auth pages
  dashboard/                    Overview, properties, leads, visits, services, assistant, settings
  api/                          Auth, properties, services, leads, visits, follow-ups, settings, chat, files
components/
  chat/                         Shared chat panel and public floating widget
  site/                         Public agency website experience
  dashboard/                    Dashboard shell, managers, modals, forms
  auth/, landing sections       Auth layout and landing page parts
lib/
  db.ts                         Schema, demo seed and sample quotation generation
  assistant.ts                  Conversation engine, persistence and preview mode
  auth.ts                       Signed HttpOnly session cookie helpers
  services.ts                   Service validation and safe quotation file storage
  format.ts, ui.ts, types.ts    Formatting, badge styles and shared types
scripts/smoke.mjs               API smoke test
```

## Security notes

- Passwords are hashed with scrypt and a random salt.
- Sessions use an HMAC-signed, HttpOnly, SameSite=Lax cookie.
- Every dashboard read and write is limited to the signed-in agency's own records.
- Staff accounts use their own password hash and session. Paused or removed agents lose access at once. Only the owner can change business settings, and only the owner or a manager can manage team accounts.
- Uploads are checked for extension, declared size, and file signature, stored under random names, and capped at 8 MB.
- Public contact and chat inputs are validated and length-limited.

## Current limits

- This is a single-server build. It uses local SQLite and local files, not a hosted multi-region database or object store.
- The monthly plan system and feature gating are in place. Payment collection is not connected: changing a plan takes effect immediately without charging a card, and there is no automatic renewal charge yet. The prices (₹999, ₹1,999 and ₹3,999 per month) are proposed prices for testing with customers, not guaranteed market rates.
- Follow-ups are tasks inside the dashboard. Automation messages (enquiry confirmations, agent alerts, visit confirmations and appointment reminders) send by themselves when a provider is configured: Resend for email (`RESEND_API_KEY`, `EMAIL_FROM`) and the WhatsApp Cloud API for WhatsApp (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`). A background scheduler runs every minute and sends ready messages. Without keys, messages stay in the dashboard as ready-to-send messages that staff send with one click through their email app or WhatsApp. A failed send is tried up to 3 times, then the message waits for staff and shows the last error.
- Email sending is optional. Without `RESEND_API_KEY`, reset and verification links are written to the server log, and local development shows them on screen. In production, set `RESEND_API_KEY` so users get the links by email and automation messages send by themselves.
- Property photos are uploaded to local disk (`data/uploads`) or added by URL, like quotation files. Cover images and logos are still added by URL only. For a hosted deployment, move uploads to object storage.
- The optional AI fallback (OpenRouter or OpenAI) answers open-ended questions and writes listing descriptions only. It is not used to make bookings or write to the database.
