# Deploying SkillsTree: step by step

Everything you need to ship a change to https://skillstree.online by yourself.
Run the steps in order. Copy a block, paste it, and read the output before moving on.

The server also hosts **Royal Vacation**. Never touch its folder, containers, database or
web config. Every command below only affects the `skilltree` project and the two images
`skilltree-server-api` and `skilltree-server-web`.

## How it works

- Images are **built on your PC** and sent to the server. The server never builds or pulls code.
- On the server only `~/skilltree` exists: `docker-compose.yml`, `nginx.conf`, `.env`, `backup.sh`.
- Starting the API runs database migrations automatically.
- Four containers: `skilltree-postgres-1`, `skilltree-api-1`, `skilltree-web-1` (plus Royal Vacation's own, which you leave alone).

## Set these once per terminal (Git Bash on your PC)

```bash
cd /d/wamp64-old/www/skilltree
KEY=/d/wamp64-old/www/royal-vacation/r-llive.pem
SRV=ubuntu@3.122.160.101
SSH="ssh -i $KEY -o StrictHostKeyChecking=no $SRV"
```

## 1. Check the code (on your PC)

```bash
npx tsc --noEmit                                   # frontend types, must print nothing
cd backend
./.venv/Scripts/python.exe -m ruff check app alembic   # must say "All checks passed!"
./.venv/Scripts/python.exe -m pytest -q -p no:logging --show-capture=no --tb=short   # about 5 minutes
cd ..
```

Do not deploy if any of these fail.

## 2. Commit and push

```bash
git status
git add -A
git commit -m "feat: short description of the change"
git push
```

Never commit `.env` files or keys.

## 3. Build the images (on your PC)

Backend change (anything under `backend/`):

```bash
docker build -q -t skilltree-server-api backend
```

Frontend change (anything under `src/`, `public/`, `index.html`). The `MSYS_NO_PATHCONV=1`
prefix is required in Git Bash, otherwise the API address is turned into a Windows path
and the site cannot reach the API:

```bash
MSYS_NO_PATHCONV=1 docker build -q -t skilltree-server-web -f Dockerfile.frontend \
  --build-arg VITE_API_URL=/api/v1/compat --build-arg VITE_SHOW_DEMO_LOGIN=false .
```

Build only what changed. If you changed both, build both.

## 4. Record Royal Vacation's containers (safety check)

This saves how its containers looked before you deploy, so you can prove nothing moved.

```bash
$SSH 'mkdir -p ~/skilltree/rv-backup && docker ps -aq --filter label=com.docker.compose.project=royal-vacation | xargs docker inspect --format "{{.Name}} {{.Id}} {{.Image}} {{.State.Status}} {{.State.StartedAt}}" | sort > ~/skilltree/rv-backup/containers.before-deploy'
```

## 5. Back up the database (recommended before any change that has a migration)

```bash
$SSH '~/skilltree/backup.sh'
```

Backups land in `~/skilltree/backups`. Copy them off the server now and then.
You can also download one from the admin panel: Admin, Backups.

## 6. Send the images to the server

Both images (backend and frontend changed):

```bash
docker save skilltree-server-api skilltree-server-web | gzip | $SSH 'gunzip | docker load'
```

Only one changed (smaller, faster):

```bash
docker save skilltree-server-api | gzip | $SSH 'gunzip | docker load'   # backend only
docker save skilltree-server-web | gzip | $SSH 'gunzip | docker load'   # frontend only
```

## 7. Restart SkillsTree

Backend changed (or both):

```bash
$SSH 'cd ~/skilltree && docker compose up -d api web'
```

Frontend only:

```bash
$SSH 'cd ~/skilltree && docker compose up -d web'
```

Wait about 30 seconds. The API runs migrations while starting.

If you changed `deploy/server/nginx.conf` or `deploy/server/docker-compose.yml`, copy them first:

```bash
scp -i $KEY deploy/server/nginx.conf deploy/server/docker-compose.yml $SRV:~/skilltree/
$SSH 'cd ~/skilltree && docker compose up -d --force-recreate web'
```

Never overwrite the server's `.env` with a local file.

## 8. Check that it worked

```bash
$SSH 'docker ps --format "{{.Names}} {{.Status}}" | grep skilltree'      # api must say (healthy)
$SSH 'docker logs --since 3m skilltree-api-1 2>&1 | grep -ci error'      # should print 0
$SSH 'cd ~/skilltree && docker compose exec -T api alembic current'      # shows the newest migration
for p in / /register /packages /courses /shop /login; do
  curl -s -o /dev/null -w "$p %{http_code}\n" https://skillstree.online$p
done
```

Every page should print `200`. A `000` or `502` right after the restart usually clears within
a minute; check again.

Check Royal Vacation was not touched (must print `RV-IDENTICAL`), and that it is up:

```bash
$SSH 'docker ps -aq --filter label=com.docker.compose.project=royal-vacation | xargs docker inspect --format "{{.Name}} {{.Id}} {{.Image}} {{.State.Status}} {{.State.StartedAt}}" | sort | diff - ~/skilltree/rv-backup/containers.before-deploy && echo RV-IDENTICAL'
curl -s -o /dev/null -w "royal-vacation %{http_code}\n" https://royal-vacation.com
```

Then open the site, hard refresh (Ctrl+F5), and try the page you changed.

## If something goes wrong

Look at the logs:

```bash
$SSH 'docker logs --tail 80 skilltree-api-1'
$SSH 'docker logs --tail 40 skilltree-web-1'
```

Restart only SkillsTree:

```bash
$SSH 'cd ~/skilltree && docker compose restart api web'
```

Go back to the previous version: check out the earlier commit on your PC
(`git log --oneline`, then `git checkout <commit>`), rebuild the images (step 3), send
them (step 6) and restart (step 7), then `git checkout main` again. A migration that
already ran is not undone by this. If a deploy added a migration and you must undo it,
restore the backup from step 5 (see Restore below) instead of guessing.

## Restore a backup (replaces current data)

```bash
$SSH 'cd ~/skilltree && ls backups'     # pick the stamp
$SSH 'cd ~/skilltree && docker compose stop api web && gunzip -c backups/db-<stamp>.sql.gz | docker compose exec -T postgres psql -U skilltree -d skilltree && docker compose start api web'
$SSH 'cd ~/skilltree && docker compose exec -T api tar -C /app -xzf - < backups/uploads-<stamp>.tar.gz'
```

## Settings that live in the server `.env`

Edit with `$SSH 'nano ~/skilltree/.env'`, then `$SSH 'cd ~/skilltree && docker compose up -d api'`.

| Variable | Use |
| --- | --- |
| `SAFEPAY_ENV`, `SAFEPAY_API_KEY`, `SAFEPAY_SECRET_KEY`, `SAFEPAY_WEBHOOK_SECRET` | Online card payments. Leave empty to keep them off. |
| `SITE_URL` | `https://skillstree.online` |
| `FRONTEND_ORIGIN` | The address people open |
| `CAPTCHA_DISABLED` | `true` only if wrong captcha keys lock everyone out |
| `SEED_ON_START` | Keep `false`. `true` resets settings and is for the very first start only. |

Never paste keys into chat, code or commits. Keep a private copy of `.env`: without
`ENCRYPTION_KEY` the KYC records cannot be read.

## Housekeeping (occasionally)

```bash
$SSH 'df -h / | tail -1'                         # free disk space
$SSH 'docker image ls | grep skilltree'          # old images pile up after each deploy
$SSH 'docker image prune -f'                     # removes only unused, untagged images
```

`docker image prune -f` removes dangling images from every project on the server. It is safe
for running containers, but if you want zero risk to Royal Vacation, skip it and remove only
SkillsTree's old images by ID with `docker rmi <id>`.

## Quick copy: backend and frontend both changed

```bash
cd /d/wamp64-old/www/skilltree
KEY=/d/wamp64-old/www/royal-vacation/r-llive.pem; SRV=ubuntu@3.122.160.101; SSH="ssh -i $KEY -o StrictHostKeyChecking=no $SRV"
git add -A && git commit -m "feat: ..." && git push
docker build -q -t skilltree-server-api backend
MSYS_NO_PATHCONV=1 docker build -q -t skilltree-server-web -f Dockerfile.frontend --build-arg VITE_API_URL=/api/v1/compat --build-arg VITE_SHOW_DEMO_LOGIN=false .
$SSH 'mkdir -p ~/skilltree/rv-backup && docker ps -aq --filter label=com.docker.compose.project=royal-vacation | xargs docker inspect --format "{{.Name}} {{.Id}} {{.Image}} {{.State.Status}} {{.State.StartedAt}}" | sort > ~/skilltree/rv-backup/containers.before-deploy'
docker save skilltree-server-api skilltree-server-web | gzip | $SSH 'gunzip | docker load'
$SSH 'cd ~/skilltree && docker compose up -d api web'
sleep 30
$SSH 'docker ps --format "{{.Names}} {{.Status}}" | grep skilltree; docker logs --since 3m skilltree-api-1 2>&1 | grep -ci error'
for p in / /register /packages /courses /shop; do curl -s -o /dev/null -w "$p %{http_code}\n" https://skillstree.online$p; done
$SSH 'docker ps -aq --filter label=com.docker.compose.project=royal-vacation | xargs docker inspect --format "{{.Name}} {{.Id}} {{.Image}} {{.State.Status}} {{.State.StartedAt}}" | sort | diff - ~/skilltree/rv-backup/containers.before-deploy && echo RV-IDENTICAL'
```
