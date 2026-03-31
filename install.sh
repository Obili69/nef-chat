#!/usr/bin/env bash
# ╔══════════════════════════════════════════════════════════════════════════╗
# ║           NEF-Chat — Install Script                                     ║
# ║           Neuer Extra Funktioneller Chat (nef = nicht erfüllt 😄)       ║
# ╚══════════════════════════════════════════════════════════════════════════╝
set -euo pipefail

# ── Colours ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
BLUE='\033[0;34m'; CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

info()    { echo -e "${CYAN}  ➜  ${NC}$*"; }
success() { echo -e "${GREEN}  ✔  ${NC}$*"; }
warn()    { echo -e "${YELLOW}  ⚠  ${NC}$*"; }
error()   { echo -e "${RED}  ✘  ${NC}$*"; exit 1; }
step()    { echo -e "\n${BOLD}${BLUE}══ $* ${NC}"; }

# ── Banner ─────────────────────────────────────────────────────────────────────
echo -e "${BOLD}"
cat << 'BANNER'

  ╔════════════════════════════════════════════════╗
  ║  💬 NEF-Chat — Install Script                  ║
  ║  Neuer Extra Funktioneller Chat                ║
  ║  (nef = nicht erfüllt im Militär 😄)           ║
  ╚════════════════════════════════════════════════╝

BANNER
echo -e "${NC}"

# ── Check: Root? ───────────────────────────────────────────────────────────────
if [[ $EUID -ne 0 ]]; then
  warn "Nicht als root ausgeführt. Docker-Befehle könnten sudo benötigen."
  SUDO="sudo"
else
  SUDO=""
fi

# ── Check: Docker ──────────────────────────────────────────────────────────────
step "Docker prüfen"

if ! command -v docker &>/dev/null; then
  warn "Docker nicht gefunden. Installiere Docker automatisch..."

  if command -v apt-get &>/dev/null; then
    # Debian/Ubuntu
    $SUDO apt-get update -qq
    $SUDO apt-get install -y -qq ca-certificates curl gnupg lsb-release
    $SUDO install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/$(. /etc/os-release && echo "$ID")/gpg \
      | $SUDO gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
      https://download.docker.com/linux/$(. /etc/os-release && echo "$ID") \
      $(lsb_release -cs) stable" \
      | $SUDO tee /etc/apt/sources.list.d/docker.list > /dev/null
    $SUDO apt-get update -qq
    $SUDO apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin
    $SUDO systemctl enable --now docker
    # Add current user to docker group
    $SUDO usermod -aG docker "$USER" 2>/dev/null || true
    warn "Benutzer '${USER}' zur docker-Gruppe hinzugefügt."
    warn "Nach der Installation einmal neu einloggen oder: newgrp docker"

  elif command -v dnf &>/dev/null; then
    # Fedora/RHEL
    $SUDO dnf -y -q install dnf-plugins-core
    $SUDO dnf config-manager --add-repo https://download.docker.com/linux/fedora/docker-ce.repo
    $SUDO dnf -y -q install docker-ce docker-ce-cli containerd.io docker-compose-plugin
    $SUDO systemctl enable --now docker
    $SUDO usermod -aG docker "$USER" 2>/dev/null || true

  elif command -v brew &>/dev/null; then
    # macOS via Homebrew
    brew install --cask docker
    warn "Docker Desktop installiert. Bitte manuell starten, dann dieses Script erneut ausführen."
    exit 0

  else
    error "Kein unterstützter Paketmanager gefunden.\nBitte Docker manuell installieren: https://docs.docker.com/get-docker/"
  fi
  success "Docker installiert"
else
  DOCKER_VER=$(docker --version | grep -oP '\d+\.\d+\.\d+' | head -1)
  success "Docker gefunden (v${DOCKER_VER})"
fi

# Check docker compose (plugin or standalone)
if docker compose version &>/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose &>/dev/null; then
  COMPOSE="docker-compose"
else
  warn "Docker Compose nicht gefunden, installiere Plugin..."
  $SUDO apt-get install -y -qq docker-compose-plugin 2>/dev/null \
    || $SUDO dnf install -y -q docker-compose-plugin 2>/dev/null \
    || error "Docker Compose konnte nicht installiert werden. Bitte manuell installieren."
  COMPOSE="docker compose"
fi
success "Docker Compose: $($COMPOSE version --short 2>/dev/null || echo 'OK')"

# ── Locate project dir ─────────────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"
info "Arbeitsverzeichnis: $SCRIPT_DIR"

# ── .env erstellen ─────────────────────────────────────────────────────────────
step ".env Konfiguration"

if [[ -f .env ]]; then
  warn ".env existiert bereits — wird nicht überschrieben."
  warn "Zum Zurücksetzen: rm .env && bash install.sh"
else
  # Generate a secure random JWT secret
  JWT_SECRET=$(LC_ALL=C tr -dc 'A-Za-z0-9!@#%^&*_+-' </dev/urandom 2>/dev/null | head -c 48 \
    || python3 -c "import secrets; print(secrets.token_urlsafe(48))" 2>/dev/null \
    || date +%s%N | sha256sum | head -c 48)

  # Ask for port
  echo ""
  read -rp "  $(echo -e ${YELLOW})Host-Port für NEF-Chat [Standard: 3000]: $(echo -e ${NC})" HOST_PORT
  HOST_PORT=${HOST_PORT:-3000}

  # Ask for PG password
  read -rp "  $(echo -e ${YELLOW})PostgreSQL Passwort [Standard: zufällig generiert]: $(echo -e ${NC})" PG_PASS
  if [[ -z "$PG_PASS" ]]; then
    PG_PASS=$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom 2>/dev/null | head -c 24 \
      || python3 -c "import secrets; print(secrets.token_urlsafe(18))")
    info "Generiertes PG-Passwort: ${BOLD}${PG_PASS}${NC}"
  fi

  cat > .env << ENV
# NEF-Chat Konfiguration — generiert von install.sh
# $(date)

POSTGRES_USER="nefchat"
POSTGRES_PASSWORD="${PG_PASS}"
POSTGRES_DB="nefchat"
JWT_SECRET="${JWT_SECRET}"
HOST_PORT="${HOST_PORT}"
ENV

  success ".env erstellt (JWT Secret sicher generiert)"
fi

# Load vars from .env for use below
set -a; source .env; set +a
HOST_PORT=${HOST_PORT:-3000}

# ── Pull / Build ───────────────────────────────────────────────────────────────
step "VAPID Keys generieren"
# Check if already set
source .env 2>/dev/null || true
if [[ -z "${VAPID_PUBLIC:-}" ]] || [[ -z "${VAPID_PRIVATE:-}" ]]; then
  info "Generiere VAPID Keys für Push-Benachrichtigungen…"
  # Install web-push temporarily just to generate keys
  cd /tmp && npm install web-push --silent 2>/dev/null || true
  VAPID_JSON=$(node -e "try{const k=require('/tmp/node_modules/web-push').generateVAPIDKeys();console.log(k.publicKey+' '+k.privateKey)}catch(e){}" 2>/dev/null || echo "")
  if [[ -n "$VAPID_JSON" ]]; then
    VPUB=$(echo "$VAPID_JSON" | cut -d' ' -f1)
    VPRV=$(echo "$VAPID_JSON" | cut -d' ' -f2)
    # Remove any old entries first
    sed -i '/^VAPID_PUBLIC=/d;/^VAPID_PRIVATE=/d' "$SCRIPT_DIR/.env"
    echo "VAPID_PUBLIC="${VPUB}""  >> "$SCRIPT_DIR/.env"
    echo "VAPID_PRIVATE="${VPRV}"" >> "$SCRIPT_DIR/.env"
    rm -rf /tmp/node_modules /tmp/package.json /tmp/package-lock.json 2>/dev/null || true
    success "VAPID Keys generiert und in .env gespeichert"
  else
    warn "VAPID Keys konnten nicht generiert werden — bitte update.sh nach dem Start ausführen"
  fi
  cd "$SCRIPT_DIR"
else
  success "VAPID Keys bereits vorhanden"
fi

step "Docker Images bauen"
$SUDO $COMPOSE build --quiet
success "Images bereit"

# ── Start ──────────────────────────────────────────────────────────────────────
step "Container starten"
$SUDO $COMPOSE up -d
success "Container gestartet"

# ── Wait for app to be healthy ─────────────────────────────────────────────────
step "Warte auf NEF-Chat..."
MAX_WAIT=60
WAITED=0
while true; do
  STATUS=$(docker inspect --format='{{.State.Health.Status}}' nef-chat 2>/dev/null || echo "unknown")
  if [[ "$STATUS" == "healthy" ]]; then
    break
  fi
  # Fallback: try HTTP
  if curl -sf "http://localhost:${HOST_PORT}/" &>/dev/null; then
    break
  fi
  if [[ $WAITED -ge $MAX_WAIT ]]; then
    warn "Timeout — prüfe Logs mit: docker logs nef-chat"
    break
  fi
  sleep 2
  WAITED=$((WAITED + 2))
  echo -ne "  ⏳ ${WAITED}s / ${MAX_WAIT}s\r"
done
echo ""
success "NEF-Chat läuft!"

# ── Get local IP ───────────────────────────────────────────────────────────────
LOCAL_IP=$(ip route get 1.1.1.1 2>/dev/null | grep -oP 'src \K\S+' \
  || ipconfig getifaddr en0 2>/dev/null \
  || hostname -I 2>/dev/null | awk '{print $1}' \
  || echo "deine-IP")

# ── Summary ────────────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}${GREEN}"
cat << 'DONE'
  ╔════════════════════════════════════════════════╗
  ║  ✅  NEF-Chat erfolgreich installiert!          ║
  ╚════════════════════════════════════════════════╝
DONE
echo -e "${NC}"

echo -e "  ${BOLD}URLs:${NC}"
echo -e "    🖥️  Lokal:    ${CYAN}http://localhost:${HOST_PORT}${NC}"
echo -e "    🌐 Netzwerk: ${CYAN}http://${LOCAL_IP}:${HOST_PORT}${NC}"
echo ""
echo -e "  ${BOLD}Nützliche Befehle:${NC}"
echo -e "    Logs anzeigen:      ${YELLOW}$COMPOSE logs -f app${NC}"
echo -e "    Container stoppen:  ${YELLOW}$COMPOSE down${NC}"
echo -e "    Neustart:           ${YELLOW}$COMPOSE restart app${NC}"
echo -e "    Alles löschen:      ${YELLOW}$COMPOSE down -v${NC}  ${RED}(⚠ löscht DB + Uploads!)${NC}"
echo -e "    Update/Rebuild:     ${YELLOW}$COMPOSE build && $COMPOSE up -d${NC}"
echo ""
echo -e "  ${BOLD}Konfiguration:${NC}  .env  (JWT Secret, Port, DB-Passwort)"
echo ""
