# SofSkills backend

FastAPI service for SofSkills: course catalog, orders/payments, student enrollments, single-level affiliate commissions, payouts, admin reporting, and the live contract used by the React frontend.

All money is stored as `Decimal(12, 2)`. Commission rates are percentages (`20.00` means 20%). There is **no** team tree, downline, or multi-level commission logic: one paid order can create at most one commission for one active affiliate.

## Stack

- Python 3.12, FastAPI, Pydantic v2, pydantic-settings
- SQLAlchemy 2.0 async + Alembic (PostgreSQL in production, SQLite supported for local/dev tests)
- Redis + ARQ worker for scheduled commission approval and click cleanup
- JWT access/refresh tokens, bcrypt password hashes, Fernet-encrypted payout details
- S3-compatible object storage with a local filesystem fallback
- pytest + httpx, ruff, mypy

## Layout

```text
backend/
  app/
    api/v1/          # Native API and /compat frontend API
    core/            # config, security, encryption, errors, storage, logging
    db/              # async engine/session and declarative base
    models/          # SQLAlchemy models
    schemas/         # Pydantic request/response models
    services/        # business logic (orders, commissions, payouts, etc.)
    tests/           # pytest suite
    workers/tasks.py # ARQ jobs
  alembic/versions/  # migrations
  scripts/seed.py    # demo data seed
  docker-compose.yml # postgres + redis + api + worker + nginx
```

## Local setup

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install pytest pytest-asyncio httpx factory-boy ruff mypy
copy .env.example .env
```

For a quick local run without Docker, point `.env` at SQLite:

```dotenv
DATABASE_URL=sqlite+aiosqlite:///./sofskills.db
REDIS_URL=redis://localhost:6379/0
RATE_LIMIT_BACKEND=local
STORAGE_BACKEND=local
FRONTEND_ORIGIN=http://localhost:5173,http://192.168.1.41:5173
```

Then migrate, seed, and start the API:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m scripts.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

> Run the seed as a module (`python -m scripts.seed`). Running `python scripts/seed.py` directly does not put the project root on `sys.path` and fails with `ModuleNotFoundError: No module named 'app'`.

Useful URLs:

- Health: `http://127.0.0.1:8000/health`
- OpenAPI docs: `http://127.0.0.1:8000/docs`
- Native API base: `http://127.0.0.1:8000/api/v1`
- Frontend compat API base: `http://127.0.0.1:8000/api/v1/compat`

### Worker

Scheduled jobs are in `app/workers/tasks.py`:

- `approve_commissions` runs every minute and moves due commissions from `pending` to `approved`.
- `cleanup_expired_clicks` runs daily at 03:00 and deletes referral clicks older than 90 days.

```powershell
.\.venv\Scripts\python.exe -m arq app.workers.tasks.WorkerSettings
```

Redis is only required for the ARQ worker and distributed rate limiting. Local development uses the in-process rate limiter when `RATE_LIMIT_BACKEND=local`.

## Demo accounts

Seeded by `scripts/seed.py`; every demo password is `password123`.

| Email | Role |
| --- | --- |
| `student@sofskills.com` | `student` |
| `affiliate@sofskills.com` | `affiliate` (`SOF20`) |
| `admin@sofskills.com` | `admin` |

The seeded package is `starter-bundle` / `Starter Bundle`, priced at `149.00 PKR` with a `20.00%` commission rate. An admin can reset demo data through `POST /api/v1/compat/admin/demo/reset`.

## Configuration

Values come from environment variables or `backend/.env`. See `.env.example` for the full template.

| Group | Variables | Notes |
| --- | --- | --- |
| Core | `PROJECT_NAME`, `DEBUG`, `API_V1_STR`, `FRONTEND_ORIGIN`, `SECRET_KEY` | `FRONTEND_ORIGIN` is comma-separated for CORS. Change `SECRET_KEY` in production. |
| Database | `DATABASE_URL`, `REDIS_URL`, `RATE_LIMIT_BACKEND` | Use `postgresql+asyncpg://...` and `RATE_LIMIT_BACKEND=redis` in production. |
| Auth | `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `LOGIN_RATE_LIMIT`, `LOGIN_RATE_WINDOW_MINUTES`, `LOGIN_LOCK_MINUTES` | JWT token types are `access`, `refresh`, `verify`, and `reset`. |
| Webhook | `WEBHOOK_SECRET` | HMAC secret for raw payment webhook bodies. |
| Encryption | `ENCRYPTION_KEY` | Fernet key for payout account details. Generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. If empty, a dev key is derived from `SECRET_KEY`. |
| Business | `DEFAULT_COMMISSION_RATE`, `REFUND_DAYS`, `MIN_PAYOUT` | Defaults are also seeded into the settings table and can be changed by an admin. |
| Manual payments | `JAZZCASH_ACCOUNT_NAME`, `JAZZCASH_NUMBER`, `EASYPAISA_ACCOUNT_NAME`, `EASYPAISA_NUMBER`, `BANK_ACCOUNT_TITLE`, `BANK_ACCOUNT_NUMBER`, `BANK_NAME` | Receiving account details shown on checkout for JazzCash, EasyPaisa and bank transfer. A blank value is omitted from the API and the corresponding row is hidden. Restart the API after changing them. |
| Storage | `STORAGE_BACKEND`, `UPLOAD_DIR`, `S3_ENDPOINT_URL`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` | `local` writes under `UPLOAD_DIR`; using a signed URL keeps files private. |
| Email | `EMAILS_ENABLED`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Disabled by default; receipts and password reset emails are skipped when disabled. |

## API surface

### Native API (`/api/v1`)

- `/auth` — register, login, refresh, logout, `/me`, email verification, forgot/reset/change password.
- `/public` — published packages, course details, referral click tracking.
- `/student` — my courses, lesson lists, lesson progress, my orders.
- `/orders` and `/payments` — create/read orders, upload manual payment proof (bank account, JazzCash, EasyPaisa), signed payment webhook.
- `/affiliate` — apply, profile, stats, referrals, commissions, payout requests/list.
- `/admin` — packages, courses/lessons, users, orders, affiliates, commissions, payouts, settings, reports, audit logs. Every route requires the `admin` role.

### Frontend compat API (`/api/v1/compat`)

This router serves the exact camelCase JSON shapes the existing React app expects, backed by real database rows and services rather than localStorage mocks.

- Public: auth, packages, courses, settings, contact, referral clicks.
- Student: profile, orders, enrollments, lesson completion.
- Affiliate: dashboard, referrals, payouts.
- Admin: dashboard, packages, courses, users, orders, affiliates, payouts, settings, audit log, `commissions/approve-due`.

Pagination is `{items, total, page, pageSize}`; native endpoints use `{items, pagination}`. Errors use `{error: {code, message, details}}`.

**Admin-only compat routes** require `require_admin`, the same as the native admin router. A student token cannot read or mutate admin data.

## Commission and payout rules

1. A referral click is recorded only for an active affiliate code. Self-referrals are rejected.
2. An order snapshots the affiliate id and package commission rate at creation time.
3. Gateway/webhook payments that become `paid` call `order_service.fulfill_paid_order()`: enrollments and exactly one commission are written in one transaction.
4. Manual payments (bank account, JazzCash, EasyPaisa) stay `pending` until an admin approves them; approval reads the pending payment method and runs the same fulfillment path.
5. A refund reverses the commission and deactivates that order's enrollments.
6. A payout request is bounded by the affiliate's approved, unpaid balance and must meet `minimumPayout`.
7. Approving a payout requires an approved, unpaid request; marking it paid allocates `paid_amount` across commissions (partial allocations are supported). Fully allocated commissions become `paid`.
8. Admin writes are recorded in `audit_logs`. Compat audit queries accept case-insensitive `action` and `entity` filters.
9. Commission approval can be triggered immediately with `POST /api/v1/admin/commissions/approve-due` or `POST /api/v1/compat/admin/commissions/approve-due`.

Payout account details are encrypted at rest with Fernet and decrypted only by admin payout reads/services.

### Manual payment destinations

JazzCash, EasyPaisa and bank transfer are confirmed by an admin after the buyer submits a transaction reference and proof. Configure the receiving accounts in `backend/.env`:

```dotenv
JAZZCASH_ACCOUNT_NAME=SofSkills
JAZZCASH_NUMBER=0300 1234567
EASYPAISA_ACCOUNT_NAME=SofSkills
EASYPAISA_NUMBER=0345 1234567
BANK_ACCOUNT_TITLE=SofSkills
BANK_ACCOUNT_NUMBER=0000 1234567890
BANK_NAME=Your Bank
```

These values are exposed by `GET /api/v1/compat/settings/public` as `accountName`, `accountNumber` and `bankName` on the matching payment method. Checkout renders them with the order total. A blank value is omitted, so the row is hidden. Restart the API after editing them. They are read-only from the frontend and are not part of the admin-editable settings table.

### Payment webhook

Send a raw JSON body to `POST /api/v1/payments/webhook` with header:

```text
X-Webhook-Signature: sha256=<hex-hmac>
```

The HMAC is `sha256(WEBHOOK_SECRET, raw_body)`. A bare hex digest is also accepted. Signature verification happens before JSON parsing, so malformed or unsigned bodies are rejected.

Payload:

```json
{
  "event": "payment.succeeded",
  "order_id": "00000000-0000-0000-0000-000000000000",
  "gateway_ref": "gateway-reference",
  "status": "paid",
  "amount": "149.00"
}
```

Webhook fulfillment is idempotent: repeated events for the same order do not duplicate enrollments or commissions.

## Frontend integration

The React app must use live data, not the old localStorage mock backend. In the repository root `.env`:

```dotenv
VITE_API_URL=http://192.168.1.41:8000/api/v1/compat
VITE_USE_MOCKS=false
```

Set `VITE_API_URL` to the API address reachable from the browser (use the LAN IP, not `localhost`, when viewing from another device). The frontend and API must both allow each other's origins through CORS (`FRONTEND_ORIGIN`).

Old browser records created while mocks were enabled live only in the `sofskills_mock_db_v2` localStorage key. They do not exist in the backend/admin API; recreate them through the live app or reset demo data.

## Quality checks

```powershell
.\.venv\Scripts\python.exe -m pytest -q --tb=short --show-capture=no
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m mypy app scripts alembic
.\.venv\Scripts\python.exe -m alembic upgrade head
```

Ruff ignores `B008` (`Depends`/`Query` in defaults is the FastAPI idiom), `E501`, and a few upgrade rules that would change enumerated/string behavior. Mypy is clean across `app`, `scripts`, and `alembic`.

## Docker / deployment

The compose stack (project name `skilltree`) provides PostgreSQL, Redis, the API, the ARQ worker, nginx on port `8080`, and the Vite frontend on port `5173`. It reads `backend/.env`, so create that file first.

```powershell
cd backend
copy .env.example .env   # first run only
docker compose up -d --build
docker compose logs -f api frontend
```

- The API container runs `scripts/entrypoint.sh`: `alembic upgrade head`, optional seed when `SEED_ON_START=true`, then uvicorn.
- `api` is published on `8000`; nginx proxies `/api`, `/docs`, `/openapi.json`, `/health`, and `/uploads` on `8080`.
- Uploads are shared between `api` and nginx through the `uploads_data` volume.
- `frontend` installs npm packages into its own volume on start-up, so the first run takes a few minutes. Open `http://localhost:5173`. It is a development server and is not meant for production.
- `worker` starts once the API is healthy, so migrations run only once.
- `postgres_data` persists the database. Back it up before upgrades.

Before a production deploy:

1. Set strong `SECRET_KEY`, `WEBHOOK_SECRET`, and a real `ENCRYPTION_KEY`.
2. Keep `DEBUG=false` and set `FRONTEND_ORIGIN` to the exact frontend origins; do not use a wildcard with credentials.
3. Use managed PostgreSQL and Redis or keep the compose services on a private network.
4. Configure S3-compatible storage and SMTP; the local filesystem and disabled email are development defaults.
5. Run `alembic upgrade head` as a release step and keep the previous database backup.
6. Build the frontend with `VITE_USE_MOCKS=false` and a browser-reachable `VITE_API_URL`; serve `dist/` from nginx, a CDN, or another static host.
7. Run the ARQ worker alongside the API so due commissions are approved automatically.

## Troubleshooting

- **`ModuleNotFoundError: No module named 'app'` during seed** — use `python -m scripts.seed`.
- **No commissions appear after a purchase** — confirm `VITE_USE_MOCKS=false`, that the browser is hitting the compat API, and that the referral code belongs to an active affiliate and is not the buyer's own code.
- **Manual payment order stays pending** — expected for bank account, JazzCash and EasyPaisa; an admin must approve the payment, which then creates enrollments and the commission.
- **Payout request rejected** — check the approved unpaid balance and `minimumPayout` in admin settings.
- **Webhook returns 403** — recompute HMAC over the exact raw body with the configured `WEBHOOK_SECRET`; header may be `sha256=<hex>` or bare hex.
- **Admin routes return 401/403** — log in with an `admin` role account; compat admin endpoints are protected too.
- **CORS failure from LAN device** — add `http://<lan-ip>:5173` to `FRONTEND_ORIGIN` and restart the API.
