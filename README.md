# SofSkills Frontend

A complete React frontend for the SofSkills online course platform. Courses are sold in
packages (bundles); buyers can optionally earn a **single-level** commission by sharing a
referral link. There is no team tree, no downline and no multi-level commission — commission
is paid only to the one affiliate whose link led to an actual package purchase.

The app ships with an in-browser mock backend so it works immediately without a server.
Switch one environment variable to point it at the FastAPI backend.

## Features

- **Public site** — home, package grid + comparison table, package/course details, about,
  contact, terms, privacy, refund policy, FAQ, authentication flows.
- **Referral capture** — `?ref=CODE` is stored in a 30-day cookie and applied at checkout.
- **Student area** — my courses with progress, video player with lesson sidebar, marking
  lessons complete, orders/invoices, profile and password, become-an-affiliate action.
- **Checkout** — package summary, card gateway, JazzCash, EasyPaisa or bank-account payment,
  proof upload, order confirmation and live order status page.
- **Affiliate area** — referral link/code with copy, clicks/purchases/earnings dashboard,
  referrals table, payout requests and payout history.
- **Admin panel** — dashboard with charts, dynamic package/course/lesson management, users,
  orders (including manual payment verification/refunds), affiliates, payouts, settings, audit log.
- **Technical** — React Router role guards, JWT access/refresh handling with automatic
  refresh, TanStack Query, React Hook Form + Zod, reusable DataTable/FormField components,
  loading/empty/error states, light/dark mode, responsive and accessible layout.

## Requirements

- Node.js 18 or newer (tested with Node 22)
- npm 9 or newer

## Setup

```bash
npm install
cp .env.example .env
npm run dev
```

Open <http://localhost:5173>.

On Windows PowerShell, if `npm.ps1` is blocked by the execution policy, use:

```powershell
node "C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js" install
node "C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js" run dev
```

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `/api` | Base URL of the FastAPI backend. |
| `VITE_USE_MOCKS` | `true` | Set to `false` to use the real HTTP API instead of mock data. |

Example `.env` for a separate FastAPI server:

```env
VITE_API_URL=http://localhost:8000/api
VITE_USE_MOCKS=false
```

The frontend expects JSON responses. Lists are expected as
`{ items: T[], total: number, page: number, pageSize: number }`; single resources are
returned directly. The mock layer in `src/services/mockRequest.ts` documents every endpoint
path used by the UI and can be used as the contract for the backend.

## Demo accounts

All demo passwords are `password123`.

| Role | Email | Access |
| --- | --- | --- |
| Admin | `admin@sofskills.com` | Admin panel + student + affiliate |
| Affiliate | `affiliate@sofskills.com` | Affiliate area + student |
| Student | `student@sofskills.com` | Student dashboard |

Try an affiliate link: <http://localhost:5173/?ref=JORDAN20>, then register or sign in and
buy a package. The referral appears in the affiliate area.

Mock data is persisted in `localStorage` under `sofskills_mock_db_v2`. Admins can reset it
from **Admin → Settings → Danger zone**, or clear that key in browser dev tools.

## Scripts

```bash
npm run dev        # Start Vite dev server
npm run build      # Type-check and create a production build in dist/
npm run preview    # Serve the production build locally
npm run typecheck  # Type-check only
```

## Project structure

```
src/
├── components/     Reusable UI kit and layouts (Navbar, Footer, DashboardLayout)
├── context/        Auth and theme providers
├── data/           Mock database seed
├── hooks/          useAuth, useTheme, useDebounce
├── pages/          public/, auth/, checkout/, dashboard/, affiliate/, admin/
├── routes/         ProtectedRoute and GuestRoute
├── services/       Axios client, automatic token refresh, API services, mock backend
├── types/          Shared domain types
└── utils/          Formatting, token storage, referral cookie, video helpers, toasts
```

## Notes for backend integration

- Packages and commission percentages always come from the API — nothing is hardcoded in
  the UI. Admin edits are immediately reflected in public pages.
- Access/refresh tokens are stored in `localStorage`; on a `401` the client calls
  `POST /auth/refresh` once and retries the original request.
- Bank transfer orders are created as `pending`; an admin approves or rejects them. Approval
  enrolls the buyer and moves a referral's commission from pending to approved.
- Marking a payout as paid moves commission from approved to paid. Refunding an order reverses
  its referral commission.
- Commission is single-level: the order stores the one affiliate code captured from the
  referral cookie at checkout. There is no uplift for recursively invited affiliates.
