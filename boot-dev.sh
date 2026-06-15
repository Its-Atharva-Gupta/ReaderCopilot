#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="$ROOT_DIR/.run"
POSTGRES_DATA_DIR="$ROOT_DIR/.postgres-data"
POSTGRES_LOG="$RUN_DIR/postgres.log"
BACKEND_LOG="$RUN_DIR/backend.log"
FRONTEND_LOG="$RUN_DIR/frontend.log"

POSTGRES_PID_FILE="$RUN_DIR/postgres.pid"
BACKEND_PID_FILE="$RUN_DIR/backend.pid"
FRONTEND_PID_FILE="$RUN_DIR/frontend.pid"

POSTGRES_BIN_DIR="${POSTGRES_BIN_DIR:-}"
PG_CTL=""
INITDB=""
PSQL=""
CREATEDB=""

POSTGRES_HOST="127.0.0.1"
POSTGRES_PORT="5433"
POSTGRES_DB="studynest"
BACKEND_HOST="127.0.0.1"
BACKEND_PORT="8000"
FRONTEND_HOST="127.0.0.1"
FRONTEND_PORT="5173"

mkdir -p "$RUN_DIR"

log() {
  printf '[boot-dev] %s\n' "$1"
}

fail() {
  printf '[boot-dev] Error: %s\n' "$1" >&2
  exit 1
}

set_postgres_binaries_from_dir() {
  local bin_dir="$1"
  [[ -n "$bin_dir" ]] || return 1
  [[ -x "$bin_dir/pg_ctl" ]] || return 1
  [[ -x "$bin_dir/initdb" ]] || return 1
  [[ -x "$bin_dir/psql" ]] || return 1
  [[ -x "$bin_dir/createdb" ]] || return 1

  POSTGRES_BIN_DIR="$bin_dir"
  PG_CTL="$bin_dir/pg_ctl"
  INITDB="$bin_dir/initdb"
  PSQL="$bin_dir/psql"
  CREATEDB="$bin_dir/createdb"
  return 0
}

resolve_postgres_binaries() {
  if [[ -n "$POSTGRES_BIN_DIR" ]] && set_postgres_binaries_from_dir "$POSTGRES_BIN_DIR"; then
    log "Using PostgreSQL binaries from POSTGRES_BIN_DIR=$POSTGRES_BIN_DIR"
    return 0
  fi

  if command -v pg_config >/dev/null 2>&1; then
    local pg_bindir
    pg_bindir="$(pg_config --bindir 2>/dev/null || true)"
    if set_postgres_binaries_from_dir "$pg_bindir"; then
      log "Using PostgreSQL binaries from pg_config: $POSTGRES_BIN_DIR"
      return 0
    fi
  fi

  local candidate
  for candidate in /usr/lib/postgresql/*/bin; do
    if set_postgres_binaries_from_dir "$candidate"; then
      log "Using PostgreSQL binaries from discovered path: $POSTGRES_BIN_DIR"
      return 0
    fi
  done

  fail "PostgreSQL server binaries were not found. Install PostgreSQL server or set POSTGRES_BIN_DIR to the correct bin directory."
}

kill_pid_from_file() {
  local pid_file="$1"

  if [[ ! -f "$pid_file" ]]; then
    return 0
  fi

  local pid
  pid="$(cat "$pid_file")"

  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    for _ in {1..20}; do
      if ! kill -0 "$pid" 2>/dev/null; then
        break
      fi
      sleep 0.25
    done
    if kill -0 "$pid" 2>/dev/null; then
      kill -9 "$pid" 2>/dev/null || true
    fi
  fi

  rm -f "$pid_file"
}

kill_port_listener() {
  local port="$1"
  local pids=""

  if command -v lsof >/dev/null 2>&1; then
    pids="$(lsof -ti tcp:"$port" 2>/dev/null || true)"
  elif command -v fuser >/dev/null 2>&1; then
    pids="$(fuser "$port"/tcp 2>/dev/null || true)"
  fi

  if [[ -z "$pids" ]]; then
    return 0
  fi

  for pid in $pids; do
    kill "$pid" 2>/dev/null || true
  done

  sleep 1

  for pid in $pids; do
    if kill -0 "$pid" 2>/dev/null; then
      kill -9 "$pid" 2>/dev/null || true
    fi
  done
}

stop_previous_instances() {
  log "Stopping previous frontend and backend instances..."
  kill_pid_from_file "$FRONTEND_PID_FILE"
  kill_pid_from_file "$BACKEND_PID_FILE"
  kill_port_listener "$FRONTEND_PORT"
  kill_port_listener "$BACKEND_PORT"

  if [[ -d "$POSTGRES_DATA_DIR" ]]; then
    log "Stopping previous project Postgres instance if it exists..."
    "$PG_CTL" -D "$POSTGRES_DATA_DIR" stop -m fast >/dev/null 2>&1 || true
  fi

  rm -f "$POSTGRES_PID_FILE"
}

ensure_postgres_cluster() {
  if [[ -d "$POSTGRES_DATA_DIR/base" ]]; then
    return 0
  fi

  log "Initializing local Postgres data directory..."
  "$INITDB" -D "$POSTGRES_DATA_DIR" >/dev/null
}

wait_for_postgres() {
  for _ in {1..40}; do
    if "$PSQL" -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -d postgres -c '\q' >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.5
  done

  fail "Postgres did not become ready. Check $POSTGRES_LOG"
}

ensure_database_exists() {
  if "$PSQL" -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -d postgres -Atqc "SELECT 1 FROM pg_database WHERE datname = '$POSTGRES_DB'" | grep -q 1; then
    return 0
  fi

  log "Creating Postgres database $POSTGRES_DB..."
  "$CREATEDB" -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" "$POSTGRES_DB"
}

start_postgres() {
  ensure_postgres_cluster

  log "Starting local Postgres on $POSTGRES_HOST:$POSTGRES_PORT..."
  "$PG_CTL" \
    -D "$POSTGRES_DATA_DIR" \
    -l "$POSTGRES_LOG" \
    -o "-h $POSTGRES_HOST -p $POSTGRES_PORT -k /tmp" \
    start >/dev/null

  if [[ -f "$POSTGRES_DATA_DIR/postmaster.pid" ]]; then
    head -n 1 "$POSTGRES_DATA_DIR/postmaster.pid" > "$POSTGRES_PID_FILE"
  fi

  wait_for_postgres
  ensure_database_exists
}

run_backend_migrations() {
  log "Running backend migrations..."
  (
    cd "$ROOT_DIR/backend"
    DATABASE_URL="postgresql://$USER@$POSTGRES_HOST:$POSTGRES_PORT/$POSTGRES_DB" \
      venv/bin/python manage.py migrate >/dev/null
  )
}

seed_backend_taxonomy() {
  log "Seeding starter taxonomy..."
  (
    cd "$ROOT_DIR/backend"
    DATABASE_URL="postgresql://$USER@$POSTGRES_HOST:$POSTGRES_PORT/$POSTGRES_DB" \
      venv/bin/python manage.py seed_taxonomy >/dev/null
  )
}

start_backend() {
  log "Starting Django backend on http://$BACKEND_HOST:$BACKEND_PORT..."
  (
    cd "$ROOT_DIR/backend"
    nohup env DATABASE_URL="postgresql://$USER@$POSTGRES_HOST:$POSTGRES_PORT/$POSTGRES_DB" \
      venv/bin/python manage.py runserver "$BACKEND_HOST:$BACKEND_PORT" --noreload \
      >"$BACKEND_LOG" 2>&1 &
    echo $! > "$BACKEND_PID_FILE"
  )
}

start_frontend() {
  log "Starting Vite frontend on http://$FRONTEND_HOST:$FRONTEND_PORT..."
  (
    cd "$ROOT_DIR/frontend"
    nohup npm run dev -- --host "$FRONTEND_HOST" --port "$FRONTEND_PORT" \
      >"$FRONTEND_LOG" 2>&1 &
    echo $! > "$FRONTEND_PID_FILE"
  )
}

wait_for_http() {
  local url="$1"
  local label="$2"

  for _ in {1..40}; do
    if curl -sS -o /dev/null "$url" >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.5
  done

  fail "$label did not become ready. Check its log in $RUN_DIR"
}

main() {
  command -v curl >/dev/null 2>&1 || fail "curl is required"
  command -v npm >/dev/null 2>&1 || fail "npm is required"
  resolve_postgres_binaries
  [[ -x "$ROOT_DIR/backend/venv/bin/python" ]] || fail "backend virtualenv is missing"

  stop_previous_instances
  start_postgres
  run_backend_migrations
  seed_backend_taxonomy
  start_backend
  start_frontend
  wait_for_http "http://$BACKEND_HOST:$BACKEND_PORT/api/notes/taxonomy/" "Backend"
  wait_for_http "http://$FRONTEND_HOST:$FRONTEND_PORT" "Frontend"

  log "All services are up."
  log "Postgres: postgresql://$USER@$POSTGRES_HOST:$POSTGRES_PORT/$POSTGRES_DB"
  log "Backend:  http://$BACKEND_HOST:$BACKEND_PORT"
  log "Frontend: http://$FRONTEND_HOST:$FRONTEND_PORT"
  log "Logs: $RUN_DIR"
}

main "$@"
