#!/usr/bin/env bash
# ╔══════════════════════════════════════════════════════════════════════════╗
# ║  NEF-Chat — Update Script                                               ║
# ║  Verwendung: bash update.sh [pfad/zur/nef-chat.zip]                     ║
# ╚══════════════════════════════════════════════════════════════════════════╝
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
BLUE='\033[0;34m'; CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'
info()    { echo -e "${CYAN}  ➜  ${NC}$*"; }
success() { echo -e "${GREEN}  ✔  ${NC}$*"; }
warn()    { echo -e "${YELLOW}  ⚠  ${NC}$*"; }
error()   { echo -e "${RED}  ✘  ${NC}$*" >&2; exit 1; }
step()    { echo -e "\n${BOLD}${BLUE}══ $* ${NC}"; }

echo -e "${BOLD}"
cat << 'BANNER'
  ╔════════════════════════════════════════════════╗
  ║  🔄 NEF-Chat — Update Script                   ║
  ╚════════════════════════════════════════════════╝
BANNER
echo -e "${NC}"

# ── Locate zip ────────────────────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALL_DIR="$SCRIPT_DIR"

if [[ $# -ge 1 ]]; then
  ZIP_PATH="$(realpath "$1")"
else
  # Auto-find newest nef-chat*.zip in ~ or current dir
  ZIP_PATH=$(find "$HOME" -maxdepth 2 -name "nef-chat*.zip" -newer "$INSTALL_DIR/server.js" \
    2>/dev/null | sort -t_ -k1 | tail -1 || true)
  if [[ -z "$ZIP_PATH" ]]; then
    error "Kein ZIP angegeben und keines gefunden.\nVerwendung: bash update.sh ~/nef-chat.zip"
  fi
  info "ZIP auto-gefunden: $ZIP_PATH"
fi

[[ -f "$ZIP_PATH" ]] || error "ZIP nicht gefunden: $ZIP_PATH"

# ── Sanity checks ─────────────────────────────────────────────────────────────
step "Prüfe Umgebung"
[[ -f "$INSTALL_DIR/docker-compose.yml" ]] || error "docker-compose.yml nicht gefunden in $INSTALL_DIR"
[[ -f "$INSTALL_DIR/.env" ]]               || error ".env nicht gefunden — bitte zuerst install.sh ausführen"

SUDO=""
if ! docker compose version &>/dev/null 2>&1; then
  if docker-compose version &>/dev/null 2>&1; then COMPOSE="docker-compose"
  else error "Docker Compose nicht gefunden"; fi
else COMPOSE="docker compose"; fi
command -v docker &>/dev/null || error "Docker nicht gefunden"
success "Alles bereit"

# ── Backup ────────────────────────────────────────────────────────────────────
step "Backup erstellen"
BACKUP_DIR="$INSTALL_DIR/backups/$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

# Backup code files (not uploads or DB — those are in Docker volumes)
for f in server.js package.json Dockerfile docker-compose.yml public/index.html public/sw.js; do
  src="$INSTALL_DIR/$f"
  if [[ -f "$src" ]]; then
    mkdir -p "$BACKUP_DIR/$(dirname "$f")"
    cp "$src" "$BACKUP_DIR/$f"
  fi
done
success "Backup gespeichert: $BACKUP_DIR"

# ── Extract new files ─────────────────────────────────────────────────────────
step "Extrahiere neue Dateien"
TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT

unzip -q "$ZIP_PATH" -d "$TMP_DIR"

# Find the inner folder (zip might be xpchat/ or nef-chat/)
SRC_DIR=$(find "$TMP_DIR" -maxdepth 2 -name "server.js" | head -1 | xargs dirname)
[[ -n "$SRC_DIR" ]] || error "server.js nicht im ZIP gefunden — falsches Archiv?"
info "Quelle: $SRC_DIR"

# Files to update (never touch .env or uploads/)
UPDATE_FILES=(
  server.js
  package.json
  dra_content.js
  Dockerfile
  docker-compose.yml
  .dockerignore
  public/index.html
  public/sw.js
)

UPDATED=0
for f in "${UPDATE_FILES[@]}"; do
  src="$SRC_DIR/$f"
  dst="$INSTALL_DIR/$f"
  if [[ -f "$src" ]]; then
    mkdir -p "$(dirname "$dst")"
    cp "$src" "$dst"
    info "Aktualisiert: $f"
    ((UPDATED++)) || true
  fi
done
success "$UPDATED Dateien aktualisiert"

# ── Pre-generate VAPID keys if missing ────────────────────────────────────────
step "VAPID Keys prüfen"
source .env 2>/dev/null || true
if [[ -z "${VAPID_PUBLIC:-}" ]] || [[ -z "${VAPID_PRIVATE:-}" ]]; then
  info "Generiere VAPID Keys…"
  # Generate using node if available, else skip (server will do it on start)
  if command -v node &>/dev/null; then
    VAPID_JSON=$(node -e "const wp=require('./node_modules/web-push'); const k=wp.generateVAPIDKeys(); console.log(JSON.stringify(k));" 2>/dev/null || echo "")
    if [[ -n "$VAPID_JSON" ]]; then
      VPUB=$(echo "$VAPID_JSON" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['publicKey'])")
      VPRV=$(echo "$VAPID_JSON" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['privateKey'])")
      # Remove old entries
      sed -i '/^VAPID_PUBLIC=/d;/^VAPID_PRIVATE=/d' .env
      echo "VAPID_PUBLIC="${VPUB}"" >> .env
      echo "VAPID_PRIVATE="${VPRV}"" >> .env
      success "VAPID Keys generiert und in .env gespeichert"
    fi
  else
    info "node nicht verfügbar lokal — Server generiert Keys beim Start"
  fi
else
  success "VAPID Keys vorhanden"
fi

# ── Rebuild & restart ─────────────────────────────────────────────────────────
step "Image bauen & Container neu starten"
cd "$INSTALL_DIR"

# Always rebuild — static files (index.html, sw.js) are baked into the image
$SUDO $COMPOSE build --quiet
success "Image neu gebaut"

$SUDO $COMPOSE up -d --force-recreate app
success "Container neu gestartet"

# ── Wait for health ───────────────────────────────────────────────────────────
step "Warte auf NEF-Chat…"
source .env
HOST_PORT=${HOST_PORT:-3000}
MAX_WAIT=45; WAITED=0
while true; do
  STATUS=$(docker inspect --format='{{.State.Health.Status}}' nef-chat 2>/dev/null || echo "unknown")
  [[ "$STATUS" == "healthy" ]] && break
  curl -sf "http://localhost:${HOST_PORT}/" &>/dev/null && break
  [[ $WAITED -ge $MAX_WAIT ]] && { warn "Timeout — prüfe: docker logs nef-chat"; break; }
  sleep 2; WAITED=$((WAITED+2))
  echo -ne "  ⏳ ${WAITED}s\r"
done
echo ""
success "NEF-Chat läuft!"

# ── Cleanup old backups (keep last 5) ─────────────────────────────────────────
BACKUP_COUNT=$(ls -1 "$INSTALL_DIR/backups/" 2>/dev/null | wc -l)
if [[ $BACKUP_COUNT -gt 5 ]]; then
  ls -1t "$INSTALL_DIR/backups/" | tail -n +6 | xargs -I{} rm -rf "$INSTALL_DIR/backups/{}"
  info "Alte Backups bereinigt (behalte letzte 5)"
fi

# ── Rollback hint ─────────────────────────────────────────────────────────────
echo ""
echo -e "  ${BOLD}Rollback falls nötig:${NC}"
echo -e "    ${YELLOW}cp $BACKUP_DIR/server.js $INSTALL_DIR/${NC}"
echo -e "    ${YELLOW}cp $BACKUP_DIR/public/index.html $INSTALL_DIR/public/${NC}"
echo -e "    ${YELLOW}$COMPOSE up -d --force-recreate app${NC}"
echo ""
success "Update abgeschlossen 🎖️"
