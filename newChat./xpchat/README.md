# 💬 NEF-Chat — Neuer Extra Funktioneller Chat
> *nef = nicht erfüllt (Militärjargon) 😄*

Self-hosted Gruppen-Chat im Windows XP Luna-Stil.  
PostgreSQL-Edition — performant für 15–100+ gleichzeitige Nutzer.

---

## ✅ Features
- 🔐 Registrierung & Anmeldung (bcrypt, JWT)
- 💬 Echtzeit-Chat via WebSocket
- 🖼️ Foto-Upload (jpg/png/gif/webp, max 8 MB)
- 📬 Beitrittsanfragen mit Live-Benachrichtigungen
- 🖥️ Windows XP Luna Design (Bliss-Wallpaper, echte Taskleiste)
- 🐘 PostgreSQL mit Connection-Pool (max 20 Verbindungen)
- 🔑 Prepared Statements — SQL-Injection-sicher

---

## 🚀 Setup

### 1. Voraussetzungen
- [Node.js](https://nodejs.org) v18+
- [PostgreSQL](https://www.postgresql.org/download/) 14+ (lokal oder Cloud)

### 2. PostgreSQL einrichten

**Option A — Lokal (Linux/macOS):**
```bash
sudo -u postgres psql << SQL
  CREATE USER nefchat WITH PASSWORD 'nefchat';
  CREATE DATABASE nefchat OWNER nefchat;
  GRANT ALL PRIVILEGES ON DATABASE nefchat TO nefchat;
SQL
```

**Option A — Lokal (Windows, psql als Admin):**
```sql
CREATE USER nefchat WITH PASSWORD 'nefchat';
CREATE DATABASE nefchat OWNER nefchat;
GRANT ALL PRIVILEGES ON DATABASE nefchat TO nefchat;
```

**Option B — Docker (einfachster Weg):**
```bash
docker run -d \
  --name nef-postgres \
  -e POSTGRES_USER=nefchat \
  -e POSTGRES_PASSWORD=nefchat \
  -e POSTGRES_DB=nefchat \
  -p 5432:5432 \
  postgres:16-alpine
```

**Option C — Cloud (kostenlos):**
| Anbieter | Notizen |
|---|---|
| [Supabase](https://supabase.com) | Free tier, SSL nötig (siehe unten) |
| [Railway](https://railway.app) | Free tier, `DATABASE_URL` direkt kopieren |
| [Render](https://render.com) | Free PostgreSQL DB |
| [Neon](https://neon.tech) | Serverless, sehr günstig |

### 3. App starten

```bash
cd nef-chat
npm install

# Standard (lokales PG mit Default-Einstellungen):
npm start

# Eigene Verbindung:
DATABASE_URL=postgresql://user:pass@host:5432/dbname npm start

# Mit HTTPS/SSL (Supabase, Railway, Render):
# In server.js die ssl-Zeile einkommentieren:
#   ssl: { rejectUnauthorized: false }
DATABASE_URL=postgresql://... npm start
```

Das Schema (Tabellen, Indexes) wird beim ersten Start **automatisch** erstellt.

---

## ⚙️ Umgebungsvariablen

| Variable | Standard | Beschreibung |
|---|---|---|
| `DATABASE_URL` | `postgresql://nefchat:nefchat@localhost:5432/nefchat` | PostgreSQL-Verbindung |
| `PORT` | `3000` | HTTP-Port |
| `JWT_SECRET` | *(unsicher)* | **Bitte ändern!** JWT-Signaturschlüssel |

---

## 🌐 Im lokalen Netzwerk erreichbar machen

```bash
# Server auf allen Interfaces lauschen lassen (server.js ändert sich nicht —
# Node bindet automatisch an 0.0.0.0 wenn PORT gesetzt ist)
PORT=3000 npm start
# Dann erreichbar unter http://192.168.x.x:3000
```

---

## 🔒 Sicherheitshinweise für Produktion

1. **`JWT_SECRET`** als zufälligen langen String setzen:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
2. **HTTPS** via Nginx oder Caddy (Reverse Proxy + Let's Encrypt)
3. **Starkes DB-Passwort** verwenden
4. **`uploads/`** regelmäßig sichern (enthält gesendete Bilder)

---

## 📁 Dateistruktur

```
nef-chat/
├── server.js          # Express + WebSocket + PostgreSQL Backend
├── package.json
└── public/
    ├── index.html     # Frontend (Windows XP UI, alles in einer Datei)
    └── uploads/       # Hochgeladene Bilder (wird automatisch erstellt)
```
