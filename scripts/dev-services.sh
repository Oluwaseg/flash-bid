#!/usr/bin/env bash
# Boots the local PostgreSQL and Redis services used by FlashBid.
# No Docker required. By default a private Postgres cluster is created under
# ~/.local/share/flashbid/postgres so it works even without a matching OS/DB role.
set -euo pipefail

PG_PORT="${FLASHBID_PG_PORT:-55432}"
PG_USER="${FLASHBID_PG_USER:-flashbid}"
PG_DB="${FLASHBID_PG_DB:-flashbid}"
PGDATA_DIR="${FLASHBID_PGDATA:-$HOME/.local/share/flashbid/postgres}"
REDIS_PORT="${FLASHBID_REDIS_PORT:-6379}"

if ! pg_isready -h 127.0.0.1 -p "$PG_PORT" -q >/dev/null 2>&1; then
  mkdir -p "$(dirname "$PGDATA_DIR")"
  if [ ! -f "$PGDATA_DIR/PG_VERSION" ]; then
    echo "Initializing private PostgreSQL cluster at $PGDATA_DIR"
    initdb -D "$PGDATA_DIR" -A trust -U "$PG_USER" --no-instructions >/dev/null
  fi
  pg_ctl -D "$PGDATA_DIR" -l "$PGDATA_DIR/server.log" \
    -o "-p $PG_PORT -h 127.0.0.1 -k /tmp" start >/dev/null
  echo "PostgreSQL started on port $PG_PORT"
else
  echo "PostgreSQL already listening on port $PG_PORT"
fi

if ! psql -h 127.0.0.1 -p "$PG_PORT" -U "$PG_USER" -d postgres -tAc \
  "SELECT 1 FROM pg_database WHERE datname = '$PG_DB'" | grep -q 1; then
  psql -h 127.0.0.1 -p "$PG_PORT" -U "$PG_USER" -d postgres -c \
    "CREATE DATABASE $PG_DB" >/dev/null
  echo "Created database $PG_DB"
fi

if ! redis-cli -p "$REDIS_PORT" ping >/dev/null 2>&1; then
  redis-server --port "$REDIS_PORT" --daemonize yes
  echo "Redis started on port $REDIS_PORT"
else
  echo "Redis already running on port $REDIS_PORT"
fi

cat <<EOF

FlashBid services ready:
  DATABASE_URL=postgresql://$PG_USER:$PG_USER@127.0.0.1:$PG_PORT/$PG_DB?schema=public
  REDIS_URL=redis://127.0.0.1:$REDIS_PORT
EOF
