# Running SkillsTree beside other apps on one server

The server gets only this folder (`docker-compose.yml`, `nginx.conf`, `.env`)
in `~/skilltree`, plus two images built on another machine. Nothing is shared
with other Docker projects on the host, and ports 80 and 443 are not used.

## Build and send the images (from the repository root)

In Git Bash on Windows, prefix the frontend build with `MSYS_NO_PATHCONV=1`,
otherwise `/api/v1/compat` is rewritten into a Windows path and the app cannot
reach the API.

```bash
docker build -t skilltree-server-api backend
docker build -t skilltree-server-web -f Dockerfile.frontend --build-arg VITE_API_URL=/api/v1/compat --build-arg VITE_SHOW_DEMO_LOGIN=false .
docker save skilltree-server-api skilltree-server-web | gzip | ssh -i <key> ubuntu@<server> 'gunzip | docker load'
```

## First start (on the server, in `~/skilltree`)

Create `.env` (mode 600) with long random values:

| Variable | Notes |
| --- | --- |
| `POSTGRES_PASSWORD` | hex or alphanumeric, it is placed in a URL |
| `SECRET_KEY`, `WEBHOOK_SECRET` | long random strings |
| `ENCRYPTION_KEY` | Fernet key; losing or changing it makes KYC data unreadable |
| `SEED_PASSWORD` | password given to the seeded accounts |
| `FRONTEND_ORIGIN` | the address people open, e.g. `http://<server>:8090` |
| `DEBUG` | `false` |
| `PORT` | public port, default 8090 |

```bash
SEED_ON_START=true docker compose up -d   # creates the starting data once
docker compose up -d                      # restarts the API with seeding off
```

## Online payment (Safepay)

Optional. Without these keys the checkout only offers the manual methods
(receipt upload). Add them to the same `.env`, then `docker compose up -d`:

| Variable | Notes |
| --- | --- |
| `SAFEPAY_ENV` | `sandbox` for testing, `production` once Safepay approves the account |
| `SAFEPAY_API_KEY` | public key from the Safepay dashboard |
| `SAFEPAY_SECRET_KEY` | secret key, never commit it |
| `SAFEPAY_WEBHOOK_SECRET` | shared secret of the webhook endpoint |
| `SITE_URL` | `https://skillstree.online` (where buyers return to) |

In the Safepay dashboard add a webhook endpoint pointing to
`https://skillstree.online/api/v1/compat/payments/safepay/webhook`
for the payment-succeeded event. Orders are also confirmed when the buyer
returns to the site, so a missed webhook does not lose a payment.

## Updates

Send new images as above, then run `docker compose up -d`. Database migrations
run when the API starts.

When `nginx.conf` or `docker-compose.yml` in this folder has changed, copy it to
`~/skilltree` as well, then run `docker compose up -d --force-recreate web`.

## Search engines and link previews

`nginx.conf` sends known crawlers (Google, Bing, WhatsApp, Facebook and similar) to the
API, which answers with a plain page holding the right title, description, share image
and structured data for each course, package and product. Everyone else gets the app.
`/sitemap.xml` is built by the API from the published courses, active packages and
products, and `/robots.txt` keeps private pages (admin, dashboards, checkout) out.
After submitting `https://skillstree.online/sitemap.xml` in Google Search Console,
Google starts indexing. A changed `nginx.conf` must be copied to the server (see Updates).

## No background worker

To keep the footprint small there is no worker or Redis here. Nothing is
approved automatically: an administrator uses **Affiliates → Approve due
commissions**, and the action is recorded in the audit log. Old referral clicks
are not purged, and login attempt counts reset when the API restarts.

## Domain and HTTPS

The web container also joins the network of an HTTPS proxy already running on
the server (`PROXY_NETWORK`, default `royal-vacation_default`) as
`skilltree-web`. The proxy needs its own site block pointing at
`skilltree-web:80`; that configuration belongs to the other application.

## Captcha

A super administrator enters Google reCAPTCHA v2 keys under Admin, Settings.
If wrong or revoked keys keep everyone out, add `CAPTCHA_DISABLED=true` to
`.env` and run `docker compose up -d`.

## Payments

Buyers pay outside the platform and upload a receipt; an administrator approves
the order. Receiving accounts are entered under Admin, Settings.

## Backups

A super administrator can download one from **Admin, Backups**: a `.tar.gz`
holding `database.sql` and `uploads/`, with nothing left on the server.

The script below does the same on the server itself. To restore a downloaded
archive, extract it, then feed `database.sql` to `psql` and copy `uploads/`
back as in the restore steps below.

Backups are run by hand; nothing is scheduled. On the server:

```bash
~/skilltree/backup.sh
```

It writes the database and the uploaded receipts to `~/skilltree/backups`, and
removes copies older than 14 days after a successful run.

Backups on the same disk do not survive losing the server, so copy them
elsewhere. Keep a copy of `.env` too, stored apart from them: without
`ENCRYPTION_KEY` the KYC records cannot be read.

Restore (this replaces the current data):

```bash
cd ~/skilltree
docker compose stop api web
gunzip -c backups/db-<stamp>.sql.gz | docker compose exec -T postgres psql -U skilltree -d skilltree
docker compose start api web
docker compose exec -T api tar -C /app -xzf - < backups/uploads-<stamp>.tar.gz
```
