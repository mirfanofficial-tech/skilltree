#!/bin/sh
set -e

echo "Running database migrations..."
alembic upgrade head

if [ "${SEED_ON_START:-false}" = "true" ]; then
  echo "Seeding database..."
  python -m scripts.seed
fi

exec "$@"
