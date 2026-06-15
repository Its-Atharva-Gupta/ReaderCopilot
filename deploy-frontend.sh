#!/usr/bin/env bash

set -euo pipefail

FRONTEND_DIR="${FRONTEND_DIR:-./frontend}"
BUILD_DIR="${BUILD_DIR:-build}"
NETLIFY_STATE_FILE=".netlify/state.json"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

LIVE_URL=""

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

usage() {
  cat <<EOF
Usage: $0 [--dir <frontend_dir>]

Options:
  --dir <frontend_dir>   Override the frontend directory (default: ${FRONTEND_DIR})
EOF
}

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --dir)
        [[ $# -ge 2 ]] || {
          log_error "--dir requires a value."
          usage
          exit 1
        }
        FRONTEND_DIR="$2"
        shift 2
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        log_error "Unknown argument: $1"
        usage
        exit 1
        ;;
    esac
  done
}

ensure_netlify_cli() {
  if command -v netlify >/dev/null 2>&1; then
    log_success "Netlify CLI is already installed."
    return
  fi

  log_warn "Netlify CLI not found. Installing globally with npm..."
  npm install -g netlify-cli
  log_success "Netlify CLI installed."
}

enter_frontend_dir() {
  [[ -d "$FRONTEND_DIR" ]] || {
    log_error "Frontend directory not found: $FRONTEND_DIR"
    exit 1
  }

  cd "$FRONTEND_DIR"
  log_success "Entered frontend directory: $(pwd)"
}

verify_frontend_project() {
  [[ -f package.json ]] || {
    log_error "No package.json found in $(pwd)."
    exit 1
  }
}

install_dependencies() {
  log_info "Installing frontend dependencies..."
  npm install
  log_success "Frontend dependencies installed."
}

build_frontend() {
  log_info "Building frontend..."
  npm run build
  log_success "Frontend build completed."
}

initialize_netlify_if_needed() {
  if [[ -f "$NETLIFY_STATE_FILE" ]]; then
    log_success "Netlify site is already linked."
    return
  fi

  log_warn "Netlify site is not linked yet. Running netlify init..."
  netlify init
  log_success "Netlify site linked."
}

extract_live_url() {
  local deploy_output="$1"
  local candidate=""

  candidate="$(printf '%s\n' "$deploy_output" | grep -E 'Website URL:|Production URL:' | grep -Eo 'https://[^[:space:]]+' | tail -n 1 || true)"

  if [[ -z "$candidate" ]]; then
    candidate="$(printf '%s\n' "$deploy_output" | grep -Eo 'https://[^[:space:]]+' | grep 'netlify' | tail -n 1 || true)"
  fi

  if [[ -n "$candidate" ]]; then
    LIVE_URL="$candidate"
  fi
}

deploy_frontend() {
  [[ -d "$BUILD_DIR" ]] || {
    log_error "Build directory not found: $(pwd)/$BUILD_DIR"
    log_warn "If this project uses Vite, you may want to set BUILD_DIR=dist."
    exit 1
  }

  log_info "Deploying frontend to Netlify from $BUILD_DIR..."
  local deploy_output
  deploy_output="$(netlify deploy --prod --dir="$BUILD_DIR" 2>&1)"
  printf '%s\n' "$deploy_output"
  extract_live_url "$deploy_output"
  log_success "Netlify deployment finished."
}

print_summary() {
  if [[ -n "$LIVE_URL" ]]; then
    log_success "Live Netlify URL: $LIVE_URL"
  else
    log_warn "Deployment completed, but the live URL could not be parsed automatically."
    log_warn "Check the Netlify CLI output above for the production URL."
  fi
}

main() {
  parse_args "$@"
  ensure_netlify_cli
  enter_frontend_dir
  verify_frontend_project
  initialize_netlify_if_needed
  install_dependencies
  build_frontend
  deploy_frontend
  print_summary
}

main "$@"
