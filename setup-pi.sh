#!/usr/bin/env bash

set -euo pipefail

TARGET_USER="${SUDO_USER:-$USER}"
TARGET_HOME="$(getent passwd "$TARGET_USER" | cut -d: -f6)"
GITHUB_REPO_URL="${GITHUB_REPO_URL:-https://github.com/Its-Atharva-Gupta/ReaderCopilot.git}"
CLONE_PARENT_DIR="${CLONE_PARENT_DIR:-$TARGET_HOME}"
REPO_DIR="${REPO_DIR:-$CLONE_PARENT_DIR/ReaderCopilot}"
BACKEND_DIR="${BACKEND_DIR:-$REPO_DIR/backend}"
BACKEND_PORT="${BACKEND_PORT:-5000}"
START_CMD="${START_CMD:-npm start}"
PM2_PROCESS_NAME="${PM2_PROCESS_NAME:-backend}"
TUNNEL_MODE="${TUNNEL_MODE:-quick}"
TUNNEL_NAME="${TUNNEL_NAME:-pi-backend}"
TUNNEL_HOSTNAME="${TUNNEL_HOSTNAME:-pi-backend.example.com}"
CLOUDFLARED_URL="${CLOUDFLARED_URL:-https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64}"
NGINX_CONFIG_PATH="${NGINX_CONFIG_PATH:-/etc/nginx/sites-available/backend}"
CLOUDFLARED_SERVICE_PATH="${CLOUDFLARED_SERVICE_PATH:-/etc/systemd/system/cloudflared.service}"
QUICK_TUNNEL_LOG_PATH="${QUICK_TUNNEL_LOG_PATH:-$TARGET_HOME/.cloudflared/quick-tunnel.log}"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

PM2_STARTUP_OUTPUT=""
PUBLIC_TUNNEL_URL=""
RESOLVED_START_CMD="$START_CMD"
TUNNEL_ID=""

log_info() {
  printf "${BLUE}==>${NC} %s\n" "$1"
}

log_success() {
  printf "${GREEN}==>${NC} %s\n" "$1"
}

log_warn() {
  printf "${YELLOW}==>${NC} %s\n" "$1"
}

log_error() {
  printf "${RED}==>${NC} %s\n" "$1" >&2
}

ensure_sudo() {
  if [[ "${EUID}" -ne 0 ]] && ! command -v sudo >/dev/null 2>&1; then
    log_error "This script needs root privileges for apt, nginx, ufw, and systemd. Install sudo or run as root."
    exit 1
  fi
}

run_as_root() {
  if [[ "${EUID}" -eq 0 ]]; then
    bash -lc "$1"
  else
    sudo bash -lc "$1"
  fi
}

run_as_target_user() {
  if [[ "${EUID}" -eq 0 ]]; then
    sudo -u "$TARGET_USER" -H bash -lc "$1"
  else
    bash -lc "$1"
  fi
}

command_exists() {
  command -v "$1" >/dev/null 2>&1
}

ensure_arm64() {
  local arch
  arch="$(uname -m)"
  if [[ "$arch" != "aarch64" && "$arch" != "arm64" ]]; then
    log_warn "This script is tuned for Raspberry Pi OS / Debian on ARM64. Detected architecture: $arch"
  else
    log_success "Detected ARM64 architecture: $arch"
  fi
}

update_system() {
  log_info "Updating system packages..."
  run_as_root "apt-get update"
  run_as_root "DEBIAN_FRONTEND=noninteractive apt-get upgrade -y"
  log_success "System update complete."
}

install_base_dependencies() {
  log_info "Checking base system dependencies..."

  local missing_packages=()

  command_exists git || missing_packages+=("git")
  command_exists curl || missing_packages+=("curl")
  command_exists nginx || missing_packages+=("nginx")
  command_exists ufw || missing_packages+=("ufw")
  command_exists pip3 || missing_packages+=("python3-pip")
  command_exists node || missing_packages+=("nodejs")
  command_exists npm || missing_packages+=("npm")

  if [[ ${#missing_packages[@]} -eq 0 ]]; then
    log_success "All base dependencies are already installed."
    return
  fi

  log_warn "Installing missing packages: ${missing_packages[*]}"
  run_as_root "DEBIAN_FRONTEND=noninteractive apt-get install -y ${missing_packages[*]}"
  log_success "Base dependencies installed."
}

ensure_nvm_and_node() {
  log_info "Installing or loading nvm and the latest LTS Node.js..."

  run_as_target_user "mkdir -p '${TARGET_HOME}/.nvm'"

  if [[ ! -s "${TARGET_HOME}/.nvm/nvm.sh" ]]; then
    log_warn "nvm not found for ${TARGET_USER}. Installing nvm..."
    run_as_target_user "export PROFILE='${TARGET_HOME}/.bashrc'; curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash"
  else
    log_success "nvm is already installed for ${TARGET_USER}."
  fi

  run_as_target_user "export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; nvm install --lts; nvm alias default 'lts/*'; nvm use default"
  log_success "Latest LTS Node.js is installed and set as default."
}

install_pm2() {
  log_info "Ensuring PM2 is installed globally..."
  if run_as_target_user "export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; command -v pm2 >/dev/null 2>&1"; then
    log_success "PM2 is already installed."
    return
  fi

  run_as_target_user "export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; npm install -g pm2"
  log_success "PM2 installed."
}

install_cloudflared() {
  log_info "Ensuring Cloudflare Tunnel client is installed..."

  if command_exists cloudflared; then
    log_success "cloudflared is already installed at $(command -v cloudflared)"
    return
  fi

  local temp_file
  temp_file="$(mktemp)"
  curl -fsSL "$CLOUDFLARED_URL" -o "$temp_file"
  chmod +x "$temp_file"
  run_as_root "mv '$temp_file' /usr/local/bin/cloudflared"
  log_success "cloudflared installed at /usr/local/bin/cloudflared"
}

clone_or_update_repo() {
  log_info "Cloning or updating application repository..."

  run_as_target_user "mkdir -p '$CLONE_PARENT_DIR'"

  if [[ -d "$REPO_DIR/.git" ]]; then
    log_success "Repository already exists at $REPO_DIR"
    run_as_target_user "cd '$REPO_DIR' && git fetch --all --prune"
    run_as_target_user "cd '$REPO_DIR' && git pull --ff-only"
    log_success "Repository updated."
    return
  fi

  if [[ -d "$REPO_DIR" ]]; then
    log_error "Target repo directory exists but is not a Git repository: $REPO_DIR"
    log_error "Move or remove it, then re-run the script."
    exit 1
  fi

  run_as_target_user "git clone '$GITHUB_REPO_URL' '$REPO_DIR'"
  log_success "Repository cloned to $REPO_DIR"
}

enter_backend_dir() {
  [[ -d "$BACKEND_DIR" ]] || {
    log_error "Backend directory not found: $BACKEND_DIR"
    exit 1
  }

  cd "$BACKEND_DIR"
  log_success "Entered backend directory: $(pwd)"
}

install_backend_dependencies() {
  log_info "Installing backend dependencies..."

  if [[ -f package.json ]]; then
    log_info "Detected Node backend."
    run_as_target_user "cd '$(pwd)' && export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; npm install"
    log_success "Node backend dependencies installed."
    return
  fi

  if [[ -f requirements.txt ]]; then
    log_info "Detected Python backend via requirements.txt."
    run_as_target_user "cd '$(pwd)' && python3 -m pip install --user -r requirements.txt"
    log_success "Python backend dependencies installed."
    return
  fi

  if [[ -f manage.py ]]; then
    log_warn "Detected a Python backend via manage.py, but no requirements.txt was found."
    log_warn "Dependency installation for this backend may need to be handled manually."
    return
  fi

  log_warn "No package.json, requirements.txt, or manage.py found. Skipping backend dependency installation."
}

ensure_env_file() {
  log_info "Checking backend environment file..."

  if [[ -f .env ]]; then
    log_success "Backend .env file already exists."
    return
  fi

  if [[ -f .env.example ]]; then
    cp .env.example .env
    log_warn "Created .env from .env.example."
    log_warn "Fill in ${BACKEND_DIR}/.env before re-running this script."
    exit 1
  fi

  log_warn "No .env file found, and no .env.example is available to copy."
  log_warn "Create ${BACKEND_DIR}/.env manually before continuing."
  exit 1
}

ensure_sql_runner() {
  local runner="$1"
  if command_exists "$runner"; then
    return
  fi

  if [[ "$runner" == "sqlite3" ]]; then
    log_warn "sqlite3 not found. Installing it now..."
    run_as_root "apt-get install -y sqlite3"
  elif [[ "$runner" == "psql" ]]; then
    log_warn "psql not found. Installing PostgreSQL client now..."
    run_as_root "apt-get install -y postgresql-client"
  fi
}

run_sql_file() {
  local sql_file="$1"

  if grep -Eiq 'pragma|sqlite|autoincrement' "$sql_file"; then
    ensure_sql_runner "sqlite3"
    log_info "Running SQLite SQL file: $sql_file"
    sqlite3 app.db < "$sql_file"
    log_success "SQLite schema applied from $sql_file"
    return
  fi

  if grep -Eiq 'postgres|serial|owner to|language plpgsql' "$sql_file"; then
    ensure_sql_runner "psql"
    if [[ -z "${DATABASE_URL:-}" ]]; then
      log_warn "DATABASE_URL is not set, so PostgreSQL SQL file ${sql_file} cannot be run automatically."
      log_warn "Run it manually with psql once your database connection string is available."
      return
    fi
    log_info "Running PostgreSQL SQL file: $sql_file"
    psql "${DATABASE_URL:-}" -f "$sql_file"
    log_success "PostgreSQL schema applied from $sql_file"
    return
  fi

  log_warn "Could not confidently detect SQL dialect for $sql_file. Database setup may need to be run manually."
}

setup_database() {
  log_info "Setting up the backend database..."

  if [[ -f package.json ]] && grep -Eq '"prisma"' package.json; then
    log_info "Prisma detected in package.json."
    run_as_target_user "cd '$(pwd)' && export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; npx prisma generate"
    run_as_target_user "cd '$(pwd)' && export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; npx prisma migrate deploy"
    log_success "Prisma database setup complete."
    return
  fi

  if [[ -f schema.sql ]]; then
    run_sql_file "schema.sql"
    return
  fi

  if [[ -f init.sql ]]; then
    run_sql_file "init.sql"
    return
  fi

  if [[ -f manage.py ]]; then
    log_info "Django backend detected. Running migrations..."
    run_as_target_user "cd '$(pwd)' && python3 manage.py migrate"
    log_success "Django migrations applied."
    return
  fi

  log_warn "No Prisma schema, SQL file, or Django manage.py migration flow detected."
  log_warn "Database setup may need to be done manually."
}

resolve_start_command() {
  if [[ "$START_CMD" == "npm start" && ! -f package.json && -f manage.py ]]; then
    RESOLVED_START_CMD="python3 manage.py runserver 0.0.0.0:${BACKEND_PORT}"
    log_warn "Default START_CMD detected on a Python backend. Using: ${RESOLVED_START_CMD}"
  else
    RESOLVED_START_CMD="$START_CMD"
  fi
}

start_backend_with_pm2() {
  resolve_start_command

  log_info "Starting backend with PM2..."

  if run_as_target_user "export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; pm2 describe '${PM2_PROCESS_NAME}' >/dev/null 2>&1"; then
    log_warn "PM2 process ${PM2_PROCESS_NAME} already exists. Replacing it..."
    run_as_target_user "export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; pm2 delete '${PM2_PROCESS_NAME}'"
  fi

  run_as_target_user "cd '$(pwd)' && export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; pm2 start bash --name '${PM2_PROCESS_NAME}' -- -lc \"cd '$(pwd)' && ${RESOLVED_START_CMD}\""
  run_as_target_user "export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; pm2 save"
  PM2_STARTUP_OUTPUT="$(run_as_target_user "export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; pm2 startup" || true)"

  log_success "Backend started with PM2 as process: ${PM2_PROCESS_NAME}"
  if [[ -n "$PM2_STARTUP_OUTPUT" ]]; then
    log_warn "Run the PM2 startup command shown below if PM2 asks for one:"
    printf '%s\n' "$PM2_STARTUP_OUTPUT"
  fi
}

configure_nginx() {
  log_info "Configuring Nginx reverse proxy..."

  run_as_root "cat > '$NGINX_CONFIG_PATH' <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    location / {
        proxy_pass http://127.0.0.1:${BACKEND_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
"

  run_as_root "ln -sfn '$NGINX_CONFIG_PATH' /etc/nginx/sites-enabled/backend"
  if [[ -e /etc/nginx/sites-enabled/default ]]; then
    run_as_root "rm -f /etc/nginx/sites-enabled/default"
  fi
  run_as_root "nginx -t"
  run_as_root "systemctl reload nginx"
  log_success "Nginx reverse proxy configured on port 80."
}

configure_cloudflare_tunnel() {
  log_info "Configuring Cloudflare Tunnel..."

  run_as_target_user "mkdir -p '${TARGET_HOME}/.cloudflared'"

  if [[ "$TUNNEL_MODE" == "quick" ]]; then
    configure_quick_tunnel
    return
  fi

  configure_named_tunnel
}

configure_quick_tunnel() {
  log_warn "Using Cloudflare Quick Tunnel mode."
  log_warn "This mode is free and does not require buying a domain."
  log_warn "The tradeoff is that the public URL may change whenever the tunnel restarts."

  run_as_root "mkdir -p '$(dirname "$QUICK_TUNNEL_LOG_PATH")'"
  run_as_root "touch '$QUICK_TUNNEL_LOG_PATH'"
  run_as_root "chown '${TARGET_USER}:${TARGET_USER}' '$QUICK_TUNNEL_LOG_PATH'"

  run_as_root "cat > '$CLOUDFLARED_SERVICE_PATH' <<EOF
[Unit]
Description=Cloudflare Quick Tunnel
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${TARGET_USER}
Environment=HOME=${TARGET_HOME}
ExecStart=/usr/local/bin/cloudflared tunnel --no-autoupdate --url http://localhost:80
StandardOutput=append:${QUICK_TUNNEL_LOG_PATH}
StandardError=append:${QUICK_TUNNEL_LOG_PATH}
Restart=always
RestartSec=5s

[Install]
WantedBy=multi-user.target
EOF
"

  run_as_root "systemctl daemon-reload"
  run_as_root "systemctl enable cloudflared"
  run_as_root "systemctl restart cloudflared"

  PUBLIC_TUNNEL_URL=""
  local attempt
  for attempt in {1..20}; do
    PUBLIC_TUNNEL_URL="$(grep -Eo 'https://[-a-zA-Z0-9]+\.trycloudflare\.com' "$QUICK_TUNNEL_LOG_PATH" | tail -n 1 || true)"
    if [[ -n "$PUBLIC_TUNNEL_URL" ]]; then
      break
    fi
    sleep 2
  done

  if [[ -n "$PUBLIC_TUNNEL_URL" ]]; then
    log_success "Quick Tunnel configured and enabled on boot."
    log_success "Current public URL: ${PUBLIC_TUNNEL_URL}"
  else
    log_warn "Quick Tunnel service started, but the public URL was not captured yet."
    log_warn "Check the current tunnel URL in: ${QUICK_TUNNEL_LOG_PATH}"
  fi
}

configure_named_tunnel() {
  if [[ "$TUNNEL_HOSTNAME" == "pi-backend.example.com" ]]; then
    log_error "TUNNEL_MODE=domain requires a real Cloudflare-managed hostname."
    log_error "Set TUNNEL_HOSTNAME to something like api.yourdomain.com and rerun."
    exit 1
  fi

  if [[ ! -f "${TARGET_HOME}/.cloudflared/cert.pem" ]]; then
    log_warn "Cloudflare login is required. A browser-based login flow will be started."
    run_as_target_user "cloudflared tunnel login"
  else
    log_success "Cloudflare login certificate already exists."
  fi

  if ! run_as_target_user "cloudflared tunnel list | awk 'NR>1 {print \$2}' | grep -Fx '${TUNNEL_NAME}' >/dev/null 2>&1"; then
    run_as_target_user "cloudflared tunnel create '${TUNNEL_NAME}'"
    log_success "Created Cloudflare tunnel: ${TUNNEL_NAME}"
  else
    log_success "Cloudflare tunnel ${TUNNEL_NAME} already exists."
  fi

  TUNNEL_ID="$(run_as_target_user "cloudflared tunnel list | awk '\$2 == \"${TUNNEL_NAME}\" {print \$1; exit}'")"
  [[ -n "$TUNNEL_ID" ]] || {
    log_error "Could not determine Cloudflare tunnel ID for ${TUNNEL_NAME}."
    exit 1
  }

  run_as_target_user "cat > '${TARGET_HOME}/.cloudflared/config.yml' <<EOF
tunnel: ${TUNNEL_ID}
credentials-file: ${TARGET_HOME}/.cloudflared/${TUNNEL_ID}.json

ingress:
  - hostname: ${TUNNEL_HOSTNAME}
    service: http://localhost:80
  - service: http_status:404
EOF"

  run_as_target_user "cloudflared tunnel route dns '${TUNNEL_NAME}' '${TUNNEL_HOSTNAME}'" || log_warn "DNS route may already exist or may need manual attention."

  run_as_root "cat > '$CLOUDFLARED_SERVICE_PATH' <<EOF
[Unit]
Description=Cloudflare Tunnel
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=/usr/local/bin/cloudflared tunnel --config ${TARGET_HOME}/.cloudflared/config.yml run
Restart=on-failure
RestartSec=5s

[Install]
WantedBy=multi-user.target
EOF
"

  run_as_root "systemctl daemon-reload"
  run_as_root "systemctl enable cloudflared"
  run_as_root "systemctl restart cloudflared"
  PUBLIC_TUNNEL_URL="https://${TUNNEL_HOSTNAME}"
  log_success "Named Cloudflare Tunnel configured and enabled on boot."
}

configure_firewall() {
  log_info "Configuring UFW firewall..."
  run_as_root "ufw allow 22/tcp"
  run_as_root "ufw allow 80/tcp"
  run_as_root "ufw default deny incoming"
  run_as_root "ufw default allow outgoing"
  run_as_root "ufw --force enable"
  log_success "UFW configured."
}

print_summary() {
  local pm2_status
  pm2_status="$(run_as_target_user "export NVM_DIR='${TARGET_HOME}/.nvm'; . '${TARGET_HOME}/.nvm/nvm.sh'; pm2 status '${PM2_PROCESS_NAME}'" || true)"

  printf '\n%s\n' "============================================================"
  printf ' Setup Complete\n'
  printf '%s\n' "============================================================"
  printf ' PM2 status:\n%s\n\n' "$pm2_status"
  if [[ -n "$PUBLIC_TUNNEL_URL" ]]; then
    printf ' Cloudflare tunnel public URL:\n %s\n\n' "$PUBLIC_TUNNEL_URL"
  else
    printf ' Cloudflare tunnel public URL:\n Not captured automatically yet.\n'
    printf ' Check: %s\n\n' "$QUICK_TUNNEL_LOG_PATH"
  fi
  printf ' Reminders:\n'
  if [[ -n "$PUBLIC_TUNNEL_URL" ]]; then
    printf ' - Set REACT_APP_API_URL or VITE_API_URL in Netlify to: %s\n' "$PUBLIC_TUNNEL_URL"
  else
    printf ' - Set REACT_APP_API_URL or VITE_API_URL in Netlify to the current tunnel URL from %s\n' "$QUICK_TUNNEL_LOG_PATH"
  fi
  printf ' - Set backend CORS origin to your Netlify frontend URL.\n'
  printf ' - If PM2 printed a startup command earlier, run it once with sudo.\n'
  if [[ "$TUNNEL_MODE" == "quick" ]]; then
    printf ' - Quick Tunnel mode is free forever, but the URL may change after restarts.\n'
  fi
  printf '%s\n' "============================================================"
}

main() {
  ensure_sudo
  ensure_arm64
  update_system
  install_base_dependencies
  ensure_nvm_and_node
  install_pm2
  install_cloudflared
  clone_or_update_repo
  enter_backend_dir
  install_backend_dependencies
  ensure_env_file
  setup_database
  start_backend_with_pm2
  configure_nginx
  configure_cloudflare_tunnel
  configure_firewall
  print_summary
}

main "$@"
