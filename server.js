const express   = require('express');
const http      = require('http');
const WebSocket = require('ws');
const { Pool }  = require('pg');
const bcrypt    = require('bcryptjs');
const jwt       = require('jsonwebtoken');
const multer    = require('multer');
const webpush   = require('web-push');
const path      = require('path');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!require('fs').existsSync(UPLOADS_DIR)) require('fs').mkdirSync(UPLOADS_DIR, { recursive: true });
const fs        = require('fs');
const crypto    = require('crypto');
const { DRA_CONTENT, BEKLEIDUNG_CONTENT, STGW_CONTENT } = require('./dra_content');

const app    = express();
const server = http.createServer(app);
const wss    = new WebSocket.Server({ server });

const JWT_SECRET   = process.env.JWT_SECRET   || 'nef-chat-change-this-in-production';
const PORT         = process.env.PORT         || 3000;
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://nefchat:nefchat@localhost:5432/nefchat';
const UPLOAD_DIR   = path.join(__dirname, 'public', 'uploads');
const GIPHY_KEY    = process.env.GIPHY_API_KEY || '';
const CLAUDE_KEY   = process.env.CLAUDE_API_KEY  || '';
const MAX_IMG_SIZE = 8 * 1024 * 1024;

if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ─── PostgreSQL Pool ──────────────────────────────────────────────────────────
const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  // ssl: { rejectUnauthorized: false }  // ← enable for cloud PG
});
pool.on('error', err => console.error('PG pool error:', err.message));

const db = {
  query: (t, p) => pool.query(t, p),
  one:   async (t, p) => { const r = await pool.query(t, p); return r.rows[0]; },
  all:   async (t, p) => { const r = await pool.query(t, p); return r.rows; },
};

// ─── VAPID / Web Push ─────────────────────────────────────────────────────────
// Keys are generated once and persisted in .env via the start() function
let VAPID_PUBLIC  = process.env.VAPID_PUBLIC  || '';
let VAPID_PRIVATE = process.env.VAPID_PRIVATE || '';
let VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:admin@localhost';

function initWebPush() {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
    // Auto-generate keys in memory — they won't persist but push will work
    // until next restart. Run update.sh to persist keys properly in .env
    console.log('  ⚠  Keine VAPID-Keys in Umgebungsvariablen!');
    console.log('  ⚠  Generiere temporäre Keys (gehen beim Neustart verloren).');
    console.log('  ⚠  Führe update.sh aus um Keys dauerhaft in .env zu speichern.');
    const keys  = webpush.generateVAPIDKeys();
    VAPID_PUBLIC  = keys.publicKey;
    VAPID_PRIVATE = keys.privateKey;
    // Print so admin can copy-paste into .env manually
    console.log(`\n  Füge diese Zeilen in .env ein:\n  VAPID_PUBLIC="${VAPID_PUBLIC}"\n  VAPID_PRIVATE="${VAPID_PRIVATE}"\n`);
  }
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
  console.log('  ✔  Web Push / VAPID bereit');
  console.log(`  ℹ  VAPID Public Key: ${VAPID_PUBLIC.slice(0,20)}…`);
}

// ─── Schema ───────────────────────────────────────────────────────────────────
async function initSchema() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      username      TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at    TIMESTAMPTZ DEFAULT NOW()
    );
    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT NULL;

    CREATE TABLE IF NOT EXISTS game_scores (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game       TEXT NOT NULL,  -- 'mines' | '2048'
      value      INTEGER NOT NULL,  -- time in sec for mines, score for 2048
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_gscores ON game_scores(game, value);

    CREATE TABLE IF NOT EXISTS groups (
      id          SERIAL PRIMARY KEY,
      name        TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      owner_id    INTEGER NOT NULL REFERENCES users(id),
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS group_members (
      group_id  INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id   INTEGER NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
      joined_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (group_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS join_requests (
      id         SERIAL PRIMARY KEY,
      group_id   INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
      status     TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (group_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id         SERIAL PRIMARY KEY,
      group_id   INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
      text       TEXT NOT NULL DEFAULT '',
      image_url  TEXT DEFAULT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint   TEXT NOT NULL,
      p256dh     TEXT NOT NULL,
      auth       TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (user_id, endpoint)
    );
    CREATE INDEX IF NOT EXISTS idx_messages_group    ON messages(group_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_group_members_usr ON group_members(user_id);
    CREATE INDEX IF NOT EXISTS idx_join_requests_grp ON join_requests(group_id, status);
    CREATE INDEX IF NOT EXISTS idx_users_username    ON users(LOWER(username));
    CREATE INDEX IF NOT EXISTS idx_push_user         ON push_subscriptions(user_id);

    CREATE TABLE IF NOT EXISTS group_admins (
      group_id  INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id   INTEGER NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
      PRIMARY KEY (group_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS feature_requests (
      id          SERIAL PRIMARY KEY,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title       TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status      TEXT NOT NULL DEFAULT 'open',  -- open | planned | done | rejected
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS feature_votes (
      request_id  INTEGER NOT NULL REFERENCES feature_requests(id) ON DELETE CASCADE,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (request_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_fr_status ON feature_requests(status, created_at DESC);

    CREATE TABLE IF NOT EXISTS direct_messages (
      id          SERIAL PRIMARY KEY,
      from_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      text        TEXT,
      image_url   TEXT DEFAULT NULL,
      read_at     TIMESTAMPTZ DEFAULT NULL,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_dm_convo ON direct_messages(
      LEAST(from_id,to_id), GREATEST(from_id,to_id), created_at DESC
    );
    CREATE INDEX IF NOT EXISTS idx_dm_to_unread ON direct_messages(to_id, read_at);

    -- Message reactions (group + DM)
    CREATE TABLE IF NOT EXISTS message_reactions (
      message_id  INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
      user_id     INTEGER NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
      emoji       TEXT NOT NULL,
      created_at  TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (message_id, user_id, emoji)
    );
    CREATE INDEX IF NOT EXISTS idx_reactions_msg ON message_reactions(message_id);

    -- Add reply_to and reactions support to messages (safe if already exists)
    ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to INTEGER REFERENCES messages(id) ON DELETE SET NULL;
    ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_preview TEXT DEFAULT NULL;
  `);
  console.log('  ✔  Schema ready');
  await ensureWelcomeGroup();
}

// ─── Welcome Group ────────────────────────────────────────────────────────────
async function ensureWelcomeGroup() {
  let bot = await db.one(`SELECT id FROM users WHERE username = 'nef-bot'`);
  if (!bot) {
    const hash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    bot = await db.one(
      `INSERT INTO users (username, password_hash) VALUES ('nef-bot', $1) RETURNING id`,
      [hash]
    );
    console.log('  ✔  nef-bot erstellt');
  }
  const existing = await db.one(`SELECT id FROM groups WHERE name = '👋 Willkommen'`);
  if (!existing) {
    const grp = await db.one(
      `INSERT INTO groups (name, description, owner_id) VALUES ($1, $2, $3) RETURNING id`,
      ['👋 Willkommen', 'Die offizielle NEF-Chat Willkommensgruppe 🎖️', bot.id]
    );
    await db.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)`, [grp.id, bot.id]);
    await db.query(
      `INSERT INTO messages (group_id, user_id, text) VALUES ($1, $2, $3)`,
      [grp.id, bot.id,
       '👋 Willkommen bei NEF-Chat!\n\nNEF = Neuer Extra Funktioneller Chat — und ja, das ist ein Witz. Im Militär bedeutet NEF = nicht erfüllt. 🎖️\n\nErstelle eine Gruppe, lade Leute ein oder trete bestehenden Gruppen bei. Viel Spass!']
    );
    console.log('  ✔  Willkommensgruppe erstellt');
  }
  await ensureAiGroup(bot.id);
  await resolveAutoAcceptPending();
}

// ─── AI Group ─────────────────────────────────────────────────────────────────
async function resolveAutoAcceptPending() {
  // Accept any pending requests for auto-accept groups
  await db.query(`
    INSERT INTO group_members (group_id, user_id)
    SELECT jr.group_id, jr.user_id FROM join_requests jr
    JOIN groups g ON g.id = jr.group_id
    WHERE g.name IN ('👋 Willkommen', '🪖 Armee Assistent') AND jr.status = 'pending'
    ON CONFLICT DO NOTHING
  `);
  await db.query(`
    UPDATE join_requests SET status = 'accepted'
    WHERE group_id IN (SELECT id FROM groups WHERE name IN ('👋 Willkommen', '🪖 Armee Assistent'))
    AND status = 'pending'
  `);
  console.log('  ✔  Pending auto-accept Anfragen aufgelöst');
}

async function ensureAiGroup(botId) {
  if (!CLAUDE_KEY) return;
  const existing = await db.one(`SELECT id FROM groups WHERE name = '🪖 Armee Assistent'`);
  if (!existing) {
    const grp = await db.one(
      `INSERT INTO groups (name, description, owner_id) VALUES ($1, $2, $3) RETURNING id`,
      ['🪖 Armee Assistent', 'KI-Assistent mit Kenntnissen über das Dienstreglement der Armee (DRA 51.002). Stelle Fragen auf Deutsch!', botId]
    );
    await db.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)`, [grp.id, botId]);
    await db.query(
      `INSERT INTO messages (group_id, user_id, text) VALUES ($1, $2, $3)`,
      [grp.id, botId,
       '🪖 Willkommen beim Armee Assistenten!\n\nIch beantworte Fragen basierend auf dem Dienstreglement der Armee (DRA, Reglement 51.002 d, Stand 01.01.2022).\n\nBeispiele:\n• Was sind die Pflichten des Gruppenführers?\n• Wie lange darf eine Ausgangssperre dauern?\n• Was ist der Unterschied zwischen Ausgang und Urlaub?\n• Wann darf die Schusswaffe eingesetzt werden?\n\n⚠️ Dieser Assistent ersetzt keine offizielle Rechtsauskunft.']
    );
    console.log('  ✔  Armee Assistent Gruppe erstellt');
  }
}

// ─── Multer ───────────────────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename:    (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext || '.jpg'}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: MAX_IMG_SIZE },
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg','image/png','image/gif','image/webp'].includes(file.mimetype);
    cb(ok ? null : new Error('Nur Bilder erlaubt (jpg/png/gif/webp)'), ok);
  }
});

// ─── Middleware ───────────────────────────────────────────────────────────────

// ─── PIN Gate ─────────────────────────────────────────────────────────────────
const SITE_PIN   = process.env.SITE_PIN || 'FU-RS-63-1';
const PIN_COOKIE = 'nef_access';
const PIN_TOKEN  = 'a3f9c12b8e4d7016';

function parseCookies(str) {
  const out = {};
  (str||'').split(';').forEach(c => {
    const i = c.indexOf('=');
    if (i > 0) out[c.slice(0,i).trim()] = c.slice(i+1).trim();
  });
  return out;
}

function hasPin(req) {
  return parseCookies(req.headers.cookie)[PIN_COOKIE] === PIN_TOKEN;
}

function pinPage(err) {
  return '<!DOCTYPE html><html lang="de"><head>'
    + '<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>NEF-Chat</title>'
    + '<style>'
    + '*{box-sizing:border-box;margin:0;padding:0}'
    + 'body{font-family:Tahoma,Arial,sans-serif;background:linear-gradient(135deg,#0a246a,#1e5fa0,#3a9040);min-height:100vh;display:flex;align-items:center;justify-content:center}'
    + '.box{background:#ece9d8;border:3px solid #0a246a;border-radius:6px;padding:32px 28px;width:min(320px,90vw);text-align:center;box-shadow:4px 4px 16px rgba(0,0,0,.5)}'
    + 'h1{font-size:16px;color:#0a246a;margin:6px 0 2px}'
    + '.sub{font-size:11px;color:#666;margin-bottom:22px}'
    + 'input{width:100%;padding:9px;font-size:18px;letter-spacing:4px;text-align:center;border:2px solid #7a96c2;border-radius:3px;margin-bottom:10px;font-family:monospace}'
    + 'input:focus{outline:none;border-color:#0a246a}'
    + 'button{width:100%;padding:9px;background:linear-gradient(180deg,#4a80d0,#2255a0);color:#fff;border:none;border-radius:3px;font-size:13px;font-weight:bold;cursor:pointer}'
    + '.err{color:#cc0000;font-size:11px;margin-top:8px;min-height:16px}'
    + '</style></head><body>'
    + '<div class="box">'
    + '<div style="font-size:36px">&#127890;</div>'
    + '<h1>NEF-Chat</h1>'
    + '<div class="sub">Neuer Extra Funktioneller Chat</div>'
    + '<form method="POST" action="/_pin">'
    + '<input type="password" name="pin" placeholder="PIN" autocomplete="off" autofocus>'
    + '<button type="submit">Zugang</button>'
    + '<div class="err">' + (err||'') + '</div>'
    + '</form></div></body></html>';
}

// PIN submit
app.post('/_pin', express.urlencoded({ extended: false }), (req, res) => {
  const pin = (req.body.pin || '').trim();
  if (pin === SITE_PIN) {
    res.setHeader('Set-Cookie', PIN_COOKIE + '=' + PIN_TOKEN + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400');
    return res.redirect('/');
  }
  res.send(pinPage('Falscher PIN'));
});

// Main route — PIN protected
app.get(['/', '/index.html'], (req, res) => {
  if (!hasPin(req)) return res.send(pinPage(''));
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Service worker must never be cached — Cloudflare or any CDN would break push
app.get('/sw.js', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Service-Worker-Allowed', '/');
  res.sendFile(path.join(__dirname, 'public', 'sw.js'));
});
// manifest.json also should not be aggressively cached
app.get('/manifest.json', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public', 'manifest.json'));
});

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
// Serve static assets EXCEPT index.html — that goes through PIN gate
app.use('/uploads', express.static(UPLOADS_DIR));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Kein Token' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Ungültiger Token' }); }
}

// ─── Auth ─────────────────────────────────────────────────────────────────────
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)           return res.status(400).json({ error: 'Fehlende Felder' });
  if (username.trim().length < 3)       return res.status(400).json({ error: 'Benutzername zu kurz (min. 3)' });
  if (!/^[a-zA-Z0-9_\-äöüÄÖÜß]+$/.test(username.trim())) return res.status(400).json({ error: 'Ungültige Zeichen' });
  if (password.length < 6)              return res.status(400).json({ error: 'Kennwort zu kurz (min. 6)' });
  try {
    const hash = await bcrypt.hash(password, 12);
    const row  = await db.one(
      `INSERT INTO users (username, password_hash) VALUES (LOWER($1), $2) RETURNING id, username`,
      [username.trim(), hash]
    );
    // Auto-join welcome + AI groups
    const welcome = await db.one(`SELECT id FROM groups WHERE name = '👋 Willkommen'`);
    if (welcome) await db.query(
      `INSERT INTO group_members (group_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [welcome.id, row.id]
    );
    const aiGrp = await db.one(`SELECT id FROM groups WHERE name = '🪖 Armee Assistent'`);
    if (aiGrp) await db.query(
      `INSERT INTO group_members (group_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [aiGrp.id, row.id]
    );
    const token = jwt.sign({ id: row.id, username: row.username }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, id: row.id, username: row.username });
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: 'Benutzername bereits vergeben' });
    console.error(e); res.status(500).json({ error: 'Serverfehler' });
  }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Fehlende Felder' });
  try {
    const user = await db.one(`SELECT * FROM users WHERE username = LOWER($1)`, [username.trim()]);
    if (!user) return res.status(401).json({ error: 'Ungültige Anmeldedaten' });
    if (!await bcrypt.compare(password, user.password_hash)) return res.status(401).json({ error: 'Ungültige Anmeldedaten' });
    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, id: user.id, username: user.username });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── Config endpoint (safe public config for frontend) ───────────────────────
app.get('/api/config', (req, res) => {
  res.json({
    hasGif:  !!GIPHY_KEY,
    hasAi:   !!CLAUDE_KEY,
    hasPush: !!(VAPID_PUBLIC && VAPID_PRIVATE),
    vapidPublicKey: VAPID_PUBLIC || null,
    version: '2.3.0'
  });
});

// ─── GIF Search (Giphy proxy — keeps API key server-side) ────────────────────
function giphyToResult(item) {
  return {
    id:      item.id,
    title:   item.title || '',
    url:     item.images?.original?.url       || '',
    preview: item.images?.fixed_height_small?.url || item.images?.original?.url || '',
  };
}

app.get('/api/gif/search', auth, async (req, res) => {
  if (!GIPHY_KEY) return res.status(503).json({ error: 'Kein Giphy API Key konfiguriert' });
  const q     = (req.query.q || '').trim().slice(0, 100);
  const limit = Math.min(parseInt(req.query.limit) || 24, 50);
  if (!q) return res.status(400).json({ error: 'Query fehlt' });
  try {
    const url = `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_KEY}&q=${encodeURIComponent(q)}&limit=${limit}&rating=pg-13&lang=de`;
    const r   = await fetch(url);
    if (!r.ok) throw new Error(`Giphy: ${r.status}`);
    const data = await r.json();
    res.json({ results: (data.data || []).map(giphyToResult) });
  } catch (e) {
    console.error('Giphy search error:', e.message);
    res.status(502).json({ error: 'GIF-Suche fehlgeschlagen' });
  }
});

app.get('/api/gif/trending', auth, async (req, res) => {
  if (!GIPHY_KEY) return res.status(503).json({ error: 'Kein Giphy API Key' });
  try {
    const url = `https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_KEY}&limit=24&rating=pg-13`;
    const r   = await fetch(url);
    if (!r.ok) throw new Error(`Giphy: ${r.status}`);
    const data = await r.json();
    res.json({ results: (data.data || []).map(giphyToResult) });
  } catch (e) {
    res.status(502).json({ error: 'Trending GIFs fehlgeschlagen' });
  }
});

// ─── Push Subscription ────────────────────────────────────────────────────────
// Expose VAPID public key to clients
app.get('/api/push/vapid-key', (req, res) => {
  if (!VAPID_PUBLIC) return res.status(503).json({ error: 'VAPID nicht konfiguriert', publicKey: null });
  res.json({ publicKey: VAPID_PUBLIC });
});

app.post('/api/push/subscribe', auth, async (req, res) => {
  const { endpoint, keys } = req.body;
  if (!endpoint || !keys?.p256dh || !keys?.auth)
    return res.status(400).json({ error: 'Ungültige Subscription' });
  try {
    await db.query(`
      INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id, endpoint) DO UPDATE SET p256dh=$3, auth=$4
    `, [req.user.id, endpoint, keys.p256dh, keys.auth]);
    res.json({ success: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.delete('/api/push/subscribe', auth, async (req, res) => {
  const { endpoint } = req.body;
  if (endpoint) {
    await db.query(`DELETE FROM push_subscriptions WHERE user_id=$1 AND endpoint=$2`, [req.user.id, endpoint]);
  } else {
    await db.query(`DELETE FROM push_subscriptions WHERE user_id=$1`, [req.user.id]);
  }
  res.json({ success: true });
});

// ─── Push helper ─────────────────────────────────────────────────────────────
async function pushToUser(userId, payload) {
  const subs = await db.all(
    `SELECT * FROM push_subscriptions WHERE user_id = $1`, [userId]
  );
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload)
      );
    } catch (e) {
      // 410 Gone = subscription expired, clean up
      if (e.statusCode === 410 || e.statusCode === 404) {
        await db.query(`DELETE FROM push_subscriptions WHERE id=$1`, [sub.id]);
      }
    }
  }
}

// Push to all offline members of a group (those not connected via WS)
async function pushToGroupOfflineMembers(groupId, senderUserId, payload) {
  const members = await db.all(
    `SELECT user_id FROM group_members WHERE group_id=$1 AND user_id != $2`,
    [groupId, senderUserId]
  );
  // Find who is online (connected via WS)
  const onlineIds = new Set();
  wss.clients.forEach(c => { if (c.userId && c.readyState === WebSocket.OPEN) onlineIds.add(c.userId); });

  for (const { user_id } of members) {
    // Only push if user is not currently connected via WS
    if (!onlineIds.has(user_id)) {
      await pushToUser(user_id, payload);
    }
  }
}

// ─── Groups ───────────────────────────────────────────────────────────────────
app.get('/api/groups', auth, async (req, res) => {
  try {
    const rows = await db.all(`
      SELECT g.*, u.username AS owner_name,
        (SELECT COUNT(*) FROM group_members WHERE group_id=g.id)::int AS member_count,
        EXISTS(SELECT 1 FROM group_members WHERE group_id=g.id AND user_id=$1)::int AS is_member,
        EXISTS(SELECT 1 FROM join_requests  WHERE group_id=g.id AND user_id=$1 AND status='pending')::int AS has_request
      FROM groups g JOIN users u ON g.owner_id=u.id
      ORDER BY g.created_at DESC
    `, [req.user.id]);
    res.json(rows);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.post('/api/groups', auth, async (req, res) => {
  const { name, description } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Name erforderlich' });
  if (name.trim().length > 50) return res.status(400).json({ error: 'Name zu lang' });
  try {
    const row = await db.one(
      `INSERT INTO groups (name, description, owner_id) VALUES ($1,$2,$3) RETURNING id, name`,
      [name.trim(), (description||'').trim(), req.user.id]
    );
    await db.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1,$2)`, [row.id, req.user.id]);
    res.json(row);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.post('/api/groups/:id/request', auth, async (req, res) => {
  const gid = parseInt(req.params.id);
  try {
    const group = await db.one(`SELECT * FROM groups WHERE id=$1`, [gid]);
    if (!group) return res.status(404).json({ error: 'Gruppe nicht gefunden' });
    if (group.owner_id === req.user.id) return res.status(400).json({ error: 'Du bist der Besitzer' });
    if (await db.one(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [gid, req.user.id]))
      return res.status(400).json({ error: 'Bereits Mitglied' });

    // Auto-accept for welcome and AI group
    const autoAccept = ['👋 Willkommen', '🪖 Armee Assistent'].includes(group.name);
    if (autoAccept) {
      await db.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [gid, req.user.id]);
      wsNotify(req.user.id, { type:'request_accepted', groupId:gid, groupName:group.name });
      return res.json({ success: true, autoAccepted: true });
    }

    await db.query(`INSERT INTO join_requests (group_id, user_id) VALUES ($1,$2)`, [gid, req.user.id]);
    wsNotify(group.owner_id, { type:'join_request', groupId:gid, groupName:group.name, userId:req.user.id, username:req.user.username });
    await pushToUser(group.owner_id, {
      title: '📬 Neue Beitrittsanfrage',
      body:  `${req.user.username} möchte "${group.name}" beitreten`,
      url:   '/'
    });
    res.json({ success: true });
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: 'Anfrage bereits gesendet' });
    console.error(e); res.status(500).json({ error: 'Serverfehler' });
  }
});

app.get('/api/groups/:id/requests', auth, async (req, res) => {
  const gid = parseInt(req.params.id);
  try {
    if (!await db.one(`SELECT 1 FROM groups WHERE id=$1 AND owner_id=$2`, [gid, req.user.id]))
      return res.status(403).json({ error: 'Verboten' });
    res.json(await db.all(`
      SELECT jr.*, u.username FROM join_requests jr
      JOIN users u ON jr.user_id=u.id
      WHERE jr.group_id=$1 AND jr.status='pending' ORDER BY jr.created_at ASC
    `, [gid]));
  } catch (e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.post('/api/groups/:id/requests/:uid/:action', auth, async (req, res) => {
  const gid=parseInt(req.params.id), uid=parseInt(req.params.uid), action=req.params.action;
  try {
    const group = await db.one(`SELECT * FROM groups WHERE id=$1 AND owner_id=$2`, [gid, req.user.id]);
    if (!group) return res.status(403).json({ error: 'Verboten' });
    await db.query(`UPDATE join_requests SET status=$1 WHERE group_id=$2 AND user_id=$3`,
      [action==='accept'?'accepted':'rejected', gid, uid]);
    if (action === 'accept') {
      await db.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [gid, uid]);
      wsNotify(uid, { type:'request_accepted', groupId:gid, groupName:group.name });
      await pushToUser(uid, { title:'✅ Anfrage angenommen!', body:`Du bist jetzt in "${group.name}"!`, url:'/' });
    } else {
      wsNotify(uid, { type:'request_rejected', groupId:gid, groupName:group.name });
      await pushToUser(uid, { title:'❌ Anfrage abgelehnt', body:`Deine Anfrage für "${group.name}" wurde abgelehnt.`, url:'/' });
    }
    res.json({ success: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.get('/api/groups/:id/messages', auth, async (req, res) => {
  const gid = parseInt(req.params.id);
  try {
    if (!await db.one(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [gid, req.user.id]))
      return res.status(403).json({ error: 'Kein Mitglied' });
    const rows = await db.all(`
      SELECT m.id, m.group_id, m.user_id, m.text, m.image_url, m.created_at,
             m.reply_to, m.reply_preview, u.username, u.avatar_url,
             COALESCE(
               json_agg(DISTINCT jsonb_build_object('emoji', r.emoji, 'user_id', r.user_id))
               FILTER (WHERE r.emoji IS NOT NULL), '[]'
             ) AS reactions
      FROM messages m
      JOIN users u ON m.user_id=u.id
      LEFT JOIN message_reactions r ON r.message_id=m.id
      WHERE m.group_id=$1
      GROUP BY m.id, u.username, u.avatar_url
      ORDER BY m.created_at DESC LIMIT 100
    `, [gid]);
    res.json(rows.reverse());
  } catch (e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.get('/api/requests/count', auth, async (req, res) => {
  try {
    res.json(await db.all(`
      SELECT jr.group_id, COUNT(*)::int AS count
      FROM join_requests jr JOIN groups g ON jr.group_id=g.id
      WHERE g.owner_id=$1 AND jr.status='pending' GROUP BY jr.group_id
    `, [req.user.id]));
  } catch (e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── Reactions ───────────────────────────────────────────────────────────────
app.post('/api/messages/:id/react', auth, async (req, res) => {
  const msgId = parseInt(req.params.id);
  const { emoji } = req.body;
  if (!emoji || emoji.length > 8) return res.status(400).json({ error: 'Ungültiges Emoji' });
  try {
    // Check user is member of the group this message belongs to
    const msg = await db.one(`SELECT group_id FROM messages WHERE id=$1`, [msgId]);
    if (!msg) return res.status(404).json({ error: 'Nachricht nicht gefunden' });
    const isMember = await db.one(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [msg.group_id, req.user.id]);
    if (!isMember) return res.status(403).json({ error: 'Kein Mitglied' });

    const existing = await db.one(
      `SELECT 1 FROM message_reactions WHERE message_id=$1 AND user_id=$2 AND emoji=$3`,
      [msgId, req.user.id, emoji]
    );
    if (existing) {
      await db.query(`DELETE FROM message_reactions WHERE message_id=$1 AND user_id=$2 AND emoji=$3`, [msgId, req.user.id, emoji]);
    } else {
      await db.query(`INSERT INTO message_reactions (message_id, user_id, emoji) VALUES ($1,$2,$3)`, [msgId, req.user.id, emoji]);
    }

    // Get updated reactions for broadcast
    const reactions = await db.all(
      `SELECT emoji, user_id FROM message_reactions WHERE message_id=$1`, [msgId]
    );
    const payload = JSON.stringify({
      type: 'reaction_update', messageId: msgId, groupId: msg.group_id, reactions
    });
    const members = await db.all(`SELECT user_id FROM group_members WHERE group_id=$1`, [msg.group_id]);
    const memberSet = new Set(members.map(m=>m.user_id));
    wss.clients.forEach(c => {
      if (c.readyState===WebSocket.OPEN && c.userId && memberSet.has(c.userId)) c.send(payload);
    });
    res.json({ success:true, removed: !!existing, reactions });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── GIF Message (URL-based, no file upload) ─────────────────────────────────
app.post('/api/groups/:id/gif', auth, async (req, res) => {
  const gid = parseInt(req.params.id);
  const { gifUrl, title } = req.body;
  if (!gifUrl || !gifUrl.match(/^https:\/\/media[0-9]?\.giphy\.com\//i))
    return res.status(400).json({ error: 'Ungültige GIF URL' });
  try {
    if (!await db.one(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [gid, req.user.id]))
      return res.status(403).json({ error: 'Kein Mitglied' });
    const group = await db.one(`SELECT name FROM groups WHERE id=$1`, [gid]);
    const row   = await db.one(
      `INSERT INTO messages (group_id, user_id, text, image_url) VALUES ($1,$2,$3,$4) RETURNING id`,
      [gid, req.user.id, title || '', gifUrl]
    );
    const payload = JSON.stringify({
      type:'message', id:row.id, groupId:gid,
      userId:req.user.id, username:req.user.username,
      text: title || '', image_url: gifUrl, created_at: new Date().toISOString()
    });
    const members   = await db.all(`SELECT user_id FROM group_members WHERE group_id=$1`, [gid]);
    const memberSet = new Set(members.map(m => m.user_id));
    wss.clients.forEach(c => {
      if (c.readyState===WebSocket.OPEN && c.userId && memberSet.has(c.userId)) c.send(payload);
    });
    await pushToGroupOfflineMembers(gid, req.user.id, {
      title: `🎭 ${req.user.username} in ${group.name}`,
      body:  'Hat ein GIF gesendet',
      url:   '/'
    });
    res.json({ success: true, messageId: row.id });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── Image Upload ─────────────────────────────────────────────────────────────
app.post('/api/groups/:id/upload', auth, upload.single('image'), async (req, res) => {
  const gid = parseInt(req.params.id);
  try {
    if (!await db.one(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [gid, req.user.id])) {
      if (req.file) fs.unlink(req.file.path, ()=>{});
      return res.status(403).json({ error: 'Kein Mitglied' });
    }
    if (!req.file) return res.status(400).json({ error: 'Kein Bild' });
    const imageUrl = `/uploads/${req.file.filename}`;
    const caption  = (req.body.caption||'').trim().slice(0,500);
    const row = await db.one(
      `INSERT INTO messages (group_id, user_id, text, image_url) VALUES ($1,$2,$3,$4) RETURNING id`,
      [gid, req.user.id, caption, imageUrl]
    );
    const group = await db.one(`SELECT name FROM groups WHERE id=$1`, [gid]);
    const payload = JSON.stringify({
      type:'message', id:row.id, groupId:gid,
      userId:req.user.id, username:req.user.username,
      text:caption, image_url:imageUrl, created_at:new Date().toISOString()
    });
    const members = await db.all(`SELECT user_id FROM group_members WHERE group_id=$1`, [gid]);
    const memberSet = new Set(members.map(m=>m.user_id));
    wss.clients.forEach(c => {
      if (c.readyState===WebSocket.OPEN && c.userId && memberSet.has(c.userId)) c.send(payload);
    });
    // Push to offline members
    await pushToGroupOfflineMembers(gid, req.user.id, {
      title: `📷 ${req.user.username} in ${group.name}`,
      body:  caption || 'Hat ein Foto gesendet',
      url:   '/',
      image: imageUrl
    });
    res.json({ success:true, imageUrl, messageId:row.id });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Bild zu gross (max. 8 MB)' });
  if (err.message) return res.status(400).json({ error: err.message });
  next(err);
});

// ─── WebSocket ────────────────────────────────────────────────────────────────
function wsNotify(userId, payload) {
  wss.clients.forEach(c => {
    if (c.userId===userId && c.readyState===WebSocket.OPEN) c.send(JSON.stringify(payload));
  });
}

function broadcastOnline() {
  const online = [];
  wss.clients.forEach(c => { if (c.userId && c.readyState === WebSocket.OPEN) online.push(c.userId); });
  const unique = [...new Set(online)];
  const payload = JSON.stringify({ type: 'online_users', userIds: unique });
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(payload); });
}

wss.on('connection', ws => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', async raw => {
    let msg; try { msg=JSON.parse(raw); } catch { return; }

    if (msg.type === 'auth') {
      try {
        const user=jwt.verify(msg.token, JWT_SECRET);
        ws.userId=user.id; ws.username=user.username;
        ws.send(JSON.stringify({ type:'auth_ok', username:user.username }));
        broadcastOnline(); // notify everyone of new online user
      } catch { ws.send(JSON.stringify({ type:'auth_error' })); }
      return;
    }
    if (!ws.userId) return;

    if (msg.type === 'message') {
      const text=(msg.text||'').trim();
      if (!text||text.length>2000) return;
      try {
        if (!await db.one(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [msg.groupId, ws.userId])) return;
        const replyTo      = msg.replyTo || null;
        const replyPreview = msg.replyPreview || null;
        const row = await db.one(
          `INSERT INTO messages (group_id, user_id, text, reply_to, reply_preview)
           VALUES ($1,$2,$3,$4,$5) RETURNING id, created_at`,
          [msg.groupId, ws.userId, text, replyTo, replyPreview]
        );
        const group   = await db.one(`SELECT name FROM groups WHERE id=$1`, [msg.groupId]);
        const payload = JSON.stringify({
          type:'message', id:row.id, groupId:msg.groupId,
          userId:ws.userId, username:ws.username, avatar_url:ws.avatarUrl||null,
          text, image_url:null, created_at:row.created_at,
          reply_to:replyTo, reply_preview:replyPreview, reactions:[]
        });
        const members = await db.all(`SELECT user_id FROM group_members WHERE group_id=$1`, [msg.groupId]);
        const memberSet = new Set(members.map(m=>m.user_id));
        wss.clients.forEach(c => {
          if (c.readyState===WebSocket.OPEN && c.userId && memberSet.has(c.userId)) c.send(payload);
        });
        // Trigger AI response if this is the AI group
        if (CLAUDE_KEY && group.name === '🪖 Armee Assistent') {
          triggerAiResponse(msg.groupId, ws.userId, ws.username, text, members, memberSet).catch(console.error);
        }
        // Push to offline members
        await pushToGroupOfflineMembers(msg.groupId, ws.userId, {
          title: `💬 ${ws.username} in ${group.name}`,
          body:  text.length > 80 ? text.slice(0,78)+'…' : text,
          url:   '/'
        });
      } catch (e) { console.error('WS msg error:', e.message); }
    }
  });
  ws.on('close', () => { ws.userId=null; setTimeout(broadcastOnline, 200); });
});

const heartbeat = setInterval(() => {
  wss.clients.forEach(ws => {
    if (!ws.isAlive) { ws.terminate(); return; }
    ws.isAlive=false; ws.ping();
  });
}, 30000);
wss.on('close', ()=>clearInterval(heartbeat));

// ─── Profile ──────────────────────────────────────────────────────────────────
app.get('/api/profile', auth, async (req, res) => {
  try {
    const u = await db.one(`SELECT id, username, avatar_url, created_at FROM users WHERE id=$1`, [req.user.id]);
    res.json(u);
  } catch(e) { res.status(500).json({ error: 'Serverfehler' }); }
});

app.patch('/api/profile', auth, async (req, res) => {
  const { username, password, avatarUrl } = req.body;
  try {
    if (username) {
      const trimmed = username.trim();
      if (trimmed.length < 3 || trimmed.length > 20) return res.status(400).json({ error: 'Username 3–20 Zeichen' });
      if (!/^[a-zA-Z0-9_äöüÄÖÜ-]+$/.test(trimmed)) return res.status(400).json({ error: 'Ungültige Zeichen im Username' });
      const exists = await db.one(`SELECT id FROM users WHERE LOWER(username)=LOWER($1) AND id!=$2`, [trimmed, req.user.id]);
      if (exists) return res.status(400).json({ error: 'Username bereits vergeben' });
      await db.query(`UPDATE users SET username=$1 WHERE id=$2`, [trimmed, req.user.id]);
    }
    if (password) {
      if (password.length < 6) return res.status(400).json({ error: 'Passwort min. 6 Zeichen' });
      const hash = await bcrypt.hash(password, 12);
      await db.query(`UPDATE users SET password_hash=$1 WHERE id=$2`, [hash, req.user.id]);
    }
    if (avatarUrl !== undefined) {
      await db.query(`UPDATE users SET avatar_url=$1 WHERE id=$2`, [avatarUrl || null, req.user.id]);
    }
    const updated = await db.one(`SELECT id, username, avatar_url FROM users WHERE id=$1`, [req.user.id]);
    res.json({ success: true, username: updated.username, avatarUrl: updated.avatar_url });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// Avatar upload
app.post('/api/profile/avatar', auth, multer({
  storage: multer.diskStorage({
    destination: (req,file,cb) => cb(null, UPLOADS_DIR),
    filename: (req,file,cb) => cb(null, `avatar_${req.user.id}_${Date.now()}${require('path').extname(file.originalname)}`)
  }),
  limits: { fileSize: 2*1024*1024 },
  fileFilter: (req,file,cb) => cb(null, file.mimetype.startsWith('image/'))
}).single('avatar'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Kein Bild' });
  const url = `/uploads/${req.file.filename}`;
  await db.query(`UPDATE users SET avatar_url=$1 WHERE id=$2`, [url, req.user.id]);
  res.json({ success: true, avatarUrl: url });
});

// Home stats
app.get('/api/stats', auth, async (req, res) => {
  try {
    const [users, groups, messages] = await Promise.all([
      db.one(`SELECT COUNT(*)::int AS c FROM users WHERE username != 'nef-bot'`),
      db.one(`SELECT COUNT(*)::int AS c FROM groups`),
      db.one(`SELECT COUNT(*)::int AS c FROM messages`)
    ]);
    // Top active users (last 7 days)
    const top = await db.all(`
      SELECT u.username, u.avatar_url, COUNT(m.id)::int AS msg_count
      FROM messages m JOIN users u ON u.id=m.user_id
      WHERE m.created_at > NOW()-INTERVAL '7 days' AND u.username != 'nef-bot'
      GROUP BY u.id, u.username, u.avatar_url
      ORDER BY msg_count DESC LIMIT 5
    `);
    res.json({ users: users.c, groups: groups.c, messages: messages.c, topUsers: top });
  } catch(e) { res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── Jass 4-Player Lobby ──────────────────────────────────────────────────────
const jassLobbies = new Map(); // lobbyId → { id, host, players:[{id,username,team}], groupId, status }

app.post('/api/jass4/create', auth, async (req, res) => {
  const { groupId } = req.body;
  const lobbyId = require('crypto').randomBytes(5).toString('hex');
  const lobby = {
    id: lobbyId, groupId,
    host: { id: req.user.id, username: req.user.username },
    players: [{ id: req.user.id, username: req.user.username, team: 0 }],
    status: 'waiting'
  };
  jassLobbies.set(lobbyId, lobby);
  // Broadcast to group members
  const members = await db.all(`SELECT user_id FROM group_members WHERE group_id=$1`, [groupId]);
  const msg = JSON.stringify({ type:'jass4_lobby', lobbyId, host: req.user.username, players: lobby.players });
  wss.clients.forEach(c => {
    if (c.readyState===WebSocket.OPEN && members.some(m=>m.user_id===c.userId)) c.send(msg);
  });
  res.json({ success:true, lobbyId });
});

app.post('/api/jass4/:id/join', auth, async (req, res) => {
  const lobby = jassLobbies.get(req.params.id);
  if (!lobby) return res.status(404).json({ error: 'Lobby nicht gefunden' });
  if (lobby.status !== 'waiting') return res.status(400).json({ error: 'Spiel läuft bereits' });
  if (lobby.players.find(p=>p.id===req.user.id)) return res.status(400).json({ error: 'Bereits dabei' });
  if (lobby.players.length >= 4) return res.status(400).json({ error: 'Lobby voll (4/4)' });
  const team = lobby.players.length % 2; // alternating teams: 0,1,0,1
  lobby.players.push({ id:req.user.id, username:req.user.username, team });
  const members = await db.all(`SELECT user_id FROM group_members WHERE group_id=$1`, [lobby.groupId]);
  const msg = JSON.stringify({ type:'jass4_lobby', lobbyId:lobby.id, host:lobby.host.username, players:lobby.players });
  wss.clients.forEach(c => {
    if (c.readyState===WebSocket.OPEN && members.some(m=>m.user_id===c.userId)) c.send(msg);
  });
  res.json({ success:true, players:lobby.players });
});

app.post('/api/jass4/:id/start', auth, async (req, res) => {
  const lobby = jassLobbies.get(req.params.id);
  if (!lobby) return res.status(404).json({ error: 'Lobby nicht gefunden' });
  if (lobby.host.id !== req.user.id) return res.status(403).json({ error: 'Nur Host kann starten' });
  if (lobby.players.length < 2) return res.status(400).json({ error: 'Mindestens 2 Spieler' });
  lobby.status = 'playing';

  // Build & shuffle 36-card deck
  const SUITS=['♠','♥','♦','♣'], RANKS=['6','7','8','9','10','B','D','K','A'];
  const deck=[];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({suit,rank});
  for (let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}

  const n = lobby.players.length;
  const cardsEach = Math.floor(36/n);
  const trumpf = SUITS[Math.floor(Math.random()*4)];
  const hands = lobby.players.map((_,i) => deck.slice(i*cardsEach,(i+1)*cardsEach));

  const gameState = {
    trumpf, hands, teams:[0,1,0,1].slice(0,n),
    scores:[0,0], trick:[], round:1,
    totalRounds: cardsEach, currentPlayer:0,
    players: lobby.players
  };
  lobby.gameState = gameState;

  // Send each player only their own hand
  lobby.players.forEach((p,i) => {
    const payload = JSON.stringify({
      type:'jass4_start', lobbyId:lobby.id,
      players:lobby.players, trumpf, myIdx:i,
      myHand:hands[i], round:1, totalRounds:cardsEach,
      currentPlayer:0, scores:[0,0], trick:[]
    });
    wss.clients.forEach(c=>{ if(c.readyState===WebSocket.OPEN&&c.userId===p.id) c.send(payload); });
  });
  res.json({ success:true });
});

app.post('/api/jass4/:id/play', auth, async (req, res) => {
  const lobby = jassLobbies.get(req.params.id);
  if (!lobby||lobby.status!=='playing') return res.status(400).json({error:'Kein aktives Spiel'});
  const st = lobby.gameState;
  const pIdx = st.players.findIndex(p=>p.id===req.user.id);
  if (pIdx<0) return res.status(403).json({error:'Nicht im Spiel'});

  // Trumpf selection phase
  if (st.phase==='trumpf') {
    if (st.trumpfPlayer!==pIdx) return res.status(400).json({error:'Du wählst nicht den Trumpf'});
    const {trumpf, schieben} = req.body;
    const n = st.players.length;
    if (schieben) {
      // Max schieben = n-1 times (last player must choose)
      if (st.schiebenCount >= n-1) return res.status(400).json({error:'Kann nicht mehr schieben'});
      st.schiebenCount++;
      st.trumpfPlayer = (st.trumpfPlayer+1)%n;
      const schMsg = JSON.stringify({type:'jass4_update',lobbyId:lobby.id,
        phase:'trumpf',trumpfPlayer:st.trumpfPlayer,schiebenCount:st.schiebenCount,
        trick:[],scores:st.scores,round:st.round,myHand:null,result:null});
      st.players.forEach((p,i)=>{
        const msg2 = JSON.parse(schMsg); msg2.myHand=st.hands[i];
        wss.clients.forEach(c=>{if(c.readyState===WebSocket.OPEN&&c.userId===p.id)c.send(JSON.stringify(msg2));});
      });
      return res.json({success:true});
    }
    if (!['♠','♥','♦','♣'].includes(trumpf)) return res.status(400).json({error:'Ungültiger Trumpf'});
    st.trumpf = trumpf;
    st.phase = 'battle';
    st.currentPlayer = 0;
    const startMsg = {type:'jass4_update',lobbyId:lobby.id,phase:'battle',trumpf,
      trick:[],scores:st.scores,round:st.round,currentPlayer:0,result:null};
    st.players.forEach((p,i)=>{
      const msg2={...startMsg,myHand:st.hands[i]};
      wss.clients.forEach(c=>{if(c.readyState===WebSocket.OPEN&&c.userId===p.id)c.send(JSON.stringify(msg2));});
    });
    return res.json({success:true});
  }

  if (st.currentPlayer!==pIdx) return res.status(400).json({error:'Nicht dein Zug'});
  const {cardIdx} = req.body;
  const card = st.hands[pIdx][cardIdx];
  if (!card) return res.status(400).json({error:'Ungültige Karte'});

  // Folgepflicht check
  if (st.trick.length>0) {
    const ledSuit = st.trick[0].card.suit;
    const hasSuit = st.hands[pIdx].some((c,i)=>i!==cardIdx&&c.suit===ledSuit);
    if (hasSuit&&card.suit!==ledSuit) return res.status(400).json({error:'Folgepflicht!'});
  }

  st.hands[pIdx].splice(cardIdx,1);
  st.trick.push({pIdx,card});
  const n=st.players.length;

  let result=null;
  if (st.trick.length===n) {
    // Resolve trick
    const VALS={'6':0,'7':0,'8':0,'9':0,'10':10,'B':2,'D':3,'K':4,'A':11};
    const TVALS={'6':0,'7':0,'8':0,'9':14,'10':10,'B':20,'D':3,'K':4,'A':11};
    const cv=(c)=>(c.suit===st.trumpf?TVALS:VALS)[c.rank];
    const ledSuit=st.trick[0].card.suit;
    let best=st.trick[0];
    for (const t of st.trick.slice(1)) {
      const bT=best.card.suit===st.trumpf,tT=t.card.suit===st.trumpf;
      if (tT&&!bT) best=t;
      else if (!bT&&t.card.suit===ledSuit&&cv(t.card)>cv(best.card)) best=t;
      else if (bT&&tT&&cv(t.card)>cv(best.card)) best=t;
    }
    const pts=st.trick.reduce((a,t)=>a+cv(t.card),0)+(st.round===st.totalRounds?5:0);
    const winTeam=st.teams[best.pIdx];
    st.scores[winTeam]+=pts;
    const trickSummary={winner:best.pIdx,winTeam,pts,cards:[...st.trick]};
    st.trick=[]; st.round++; st.currentPlayer=best.pIdx;

    if (st.round>st.totalRounds) {
      // Game over
      lobby.status='done';
      const winningTeam=st.scores[0]>st.scores[1]?0:1;
      result={scores:st.scores,winningTeam,players:st.players};
    }

    // Broadcast trick result + new state to all players
    st.players.forEach((p,i)=>{
      const payload=JSON.stringify({type:'jass4_update',lobbyId:lobby.id,
        trick:[],trickResult:trickSummary,currentPlayer:st.currentPlayer,
        scores:st.scores,round:st.round,myHand:st.hands[i],result
      });
      wss.clients.forEach(c=>{if(c.readyState===WebSocket.OPEN&&c.userId===p.id)c.send(payload);});
    });
  } else {
    st.currentPlayer=(pIdx+1)%n;
    // Broadcast played card to all
    st.players.forEach((p,i)=>{
      const payload=JSON.stringify({type:'jass4_update',lobbyId:lobby.id,
        trick:st.trick,currentPlayer:st.currentPlayer,
        scores:st.scores,round:st.round,myHand:st.hands[i],result:null
      });
      wss.clients.forEach(c=>{if(c.readyState===WebSocket.OPEN&&c.userId===p.id)c.send(payload);});
    });
  }
  res.json({success:true});
});

app.get('/api/jass4/:id', auth, (req,res)=>{
  const l=jassLobbies.get(req.params.id);
  if(!l) return res.status(404).json({error:'Nicht gefunden'});
  res.json({id:l.id,players:l.players,status:l.status,host:l.host});
});

// ─── Game Scores ─────────────────────────────────────────────────────────────
app.post('/api/scores/:game', auth, async (req, res) => {
  const { game } = req.params;
  if (!['mines','2048'].includes(game)) return res.status(400).json({ error: 'Invalid game' });
  const value = parseInt(req.body.time || req.body.score);
  if (isNaN(value) || value < 0) return res.status(400).json({ error: 'Invalid value' });
  try {
    await db.query(`INSERT INTO game_scores (user_id, game, value) VALUES ($1,$2,$3)`, [req.user.id, game, value]);
    res.json({ success: true });
  } catch(e) { res.status(500).json({ error: 'Serverfehler' }); }
});

app.get('/api/scores/:game', auth, async (req, res) => {
  const { game } = req.params;
  const order = game === 'mines' ? 'ASC' : 'DESC'; // mines: lowest time wins, 2048: highest score wins
  try {
    const rows = await db.all(`
      SELECT DISTINCT ON (u.username) u.username,
        gs.value, gs.created_at::date AS date
      FROM game_scores gs JOIN users u ON u.id = gs.user_id
      WHERE gs.game = $1
      ORDER BY u.username, gs.value ${order}
    `, [game]);
    // Re-sort by value
    rows.sort((a,b) => game==='mines' ? a.value-b.value : b.value-a.value);
    res.json(rows.slice(0,10).map((r,i) => ({
      user: r.username,
      [game==='mines'?'time':'score']: r.value,
      date: new Date(r.date).toLocaleDateString('de-DE')
    })));
  } catch(e) { res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── Group Admins ────────────────────────────────────────────────────────────
app.get('/api/groups/:id/admins', auth, async (req, res) => {
  const gid = parseInt(req.params.id);
  try {
    if (!await db.one(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [gid, req.user.id]))
      return res.status(403).json({ error: 'Kein Mitglied' });
    const rows = await db.all(`
      SELECT ga.user_id, u.username FROM group_admins ga
      JOIN users u ON u.id = ga.user_id WHERE ga.group_id=$1`, [gid]);
    res.json(rows);
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.post('/api/groups/:id/admins/:uid', auth, async (req, res) => {
  const gid = parseInt(req.params.id);
  const uid = parseInt(req.params.uid);
  try {
    const group = await db.one(`SELECT * FROM groups WHERE id=$1`, [gid]);
    if (!group || group.owner_id !== req.user.id) return res.status(403).json({ error: 'Nur Besitzer kann Admins ernennen' });
    if (uid === req.user.id) return res.status(400).json({ error: 'Du bist bereits Besitzer' });
    await db.query(`INSERT INTO group_admins (group_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [gid, uid]);
    res.json({ success: true });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.delete('/api/groups/:id/admins/:uid', auth, async (req, res) => {
  const gid = parseInt(req.params.id);
  const uid = parseInt(req.params.uid);
  try {
    const group = await db.one(`SELECT * FROM groups WHERE id=$1`, [gid]);
    if (!group || group.owner_id !== req.user.id) return res.status(403).json({ error: 'Nur Besitzer kann Admins entfernen' });
    await db.query(`DELETE FROM group_admins WHERE group_id=$1 AND user_id=$2`, [gid, uid]);
    res.json({ success: true });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── Generic Upload (for DMs) ────────────────────────────────────────────────
const uploadStorage = multer.diskStorage({
  destination: (req,file,cb) => cb(null, UPLOADS_DIR),
  filename:    (req,file,cb) => cb(null, `img_${Date.now()}_${require('crypto').randomBytes(4).toString('hex')}${require('path').extname(file.originalname)}`)
});
const uploadMiddleware = multer({ storage: uploadStorage, limits:{ fileSize:8*1024*1024 }, fileFilter:(req,file,cb)=>cb(null,file.mimetype.startsWith('image/')) }).single('image');

app.post('/api/upload', auth, (req, res) => {
  uploadMiddleware(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'Kein Bild' });
    res.json({ url: `/uploads/${req.file.filename}` });
  });
});

// DM with image
app.post('/api/dm/:uid/upload', auth, (req, res) => {
  uploadMiddleware(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'Kein Bild' });
    const toId = parseInt(req.params.uid);
    const caption = req.body.caption || '';
    try {
      const row = await db.one(
        `INSERT INTO direct_messages (from_id, to_id, text, image_url) VALUES ($1,$2,$3,$4) RETURNING id, created_at`,
        [req.user.id, toId, caption, `/uploads/${req.file.filename}`]
      );
      const payload = { type:'dm', id:row.id, fromId:req.user.id, fromUsername:req.user.username, toId, text:caption, image_url:`/uploads/${req.file.filename}`, created_at:row.created_at };
      wsNotify(toId, payload);
      res.json({ url: `/uploads/${req.file.filename}`, ...payload });
    } catch(e) { res.status(500).json({ error:'Serverfehler' }); }
  });
});

// ─── Feature Requests ────────────────────────────────────────────────────────
app.get('/api/features', auth, async (req, res) => {
  try {
    const rows = await db.all(`
      SELECT fr.*, u.username,
        COUNT(fv.user_id)::int                                    AS votes,
        EXISTS(SELECT 1 FROM feature_votes WHERE request_id=fr.id AND user_id=$1)::int AS voted
      FROM feature_requests fr
      JOIN users u ON fr.user_id = u.id
      LEFT JOIN feature_votes fv ON fv.request_id = fr.id
      GROUP BY fr.id, u.username
      ORDER BY votes DESC, fr.created_at DESC
    `, [req.user.id]);
    res.json(rows);
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.post('/api/features', auth, async (req, res) => {
  const { title, description } = req.body;
  if (!title?.trim() || title.trim().length < 5)
    return res.status(400).json({ error: 'Titel zu kurz (min. 5 Zeichen)' });
  if (title.trim().length > 120)
    return res.status(400).json({ error: 'Titel zu lang (max. 120)' });
  try {
    const row = await db.one(
      `INSERT INTO feature_requests (user_id, title, description) VALUES ($1,$2,$3) RETURNING id`,
      [req.user.id, title.trim(), (description||'').trim().slice(0,1000)]
    );
    res.json({ success: true, id: row.id });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.post('/api/features/:id/vote', auth, async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    const existing = await db.one(
      `SELECT 1 FROM feature_votes WHERE request_id=$1 AND user_id=$2`, [id, req.user.id]
    );
    if (existing) {
      await db.query(`DELETE FROM feature_votes WHERE request_id=$1 AND user_id=$2`, [id, req.user.id]);
      res.json({ voted: false });
    } else {
      await db.query(`INSERT INTO feature_votes (request_id, user_id) VALUES ($1,$2)`, [id, req.user.id]);
      res.json({ voted: true });
    }
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// Admin: update status (only nef-bot owner = first user, or just use owner check)
// Helper: check if user is site admin (username = 'obi')
async function isSiteAdmin(userId) {
  const u = await db.one(`SELECT username FROM users WHERE id=$1`, [userId]);
  return u && u.username === 'obi';
}

app.patch('/api/features/:id/status', auth, async (req, res) => {
  const { status } = req.body;
  const valid = ['open','planned','done','rejected'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Ungültiger Status' });
  try {
    const fr = await db.one(`SELECT * FROM feature_requests WHERE id=$1`, [parseInt(req.params.id)]);
    if (!fr) return res.status(404).json({ error: 'Nicht gefunden' });
    if (!await isSiteAdmin(req.user.id)) return res.status(403).json({ error: 'Nur Admin (obi)' });
    await db.query(`UPDATE feature_requests SET status=$1 WHERE id=$2`, [status, fr.id]);
    res.json({ success: true });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.delete('/api/features/:id', auth, async (req, res) => {
  try {
    if (!await isSiteAdmin(req.user.id)) return res.status(403).json({ error: 'Nur Admin (obi) kann löschen' });
    await db.query(`DELETE FROM feature_requests WHERE id=$1`, [parseInt(req.params.id)]);
    res.json({ success: true });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── Group Members & Kick ────────────────────────────────────────────────────
app.get('/api/groups/:id/members', auth, async (req, res) => {
  const gid = parseInt(req.params.id);
  try {
    if (!await db.one(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [gid, req.user.id]))
      return res.status(403).json({ error: 'Kein Mitglied' });
    const rows = await db.all(`
      SELECT u.id, u.username, gm.joined_at,
        (g.owner_id = u.id) AS is_owner,
        EXISTS(SELECT 1 FROM group_admins WHERE group_id=gm.group_id AND user_id=u.id) AS is_admin
      FROM group_members gm
      JOIN users u ON u.id = gm.user_id
      JOIN groups g ON g.id = gm.group_id
      WHERE gm.group_id = $1
      ORDER BY is_owner DESC, is_admin DESC, gm.joined_at ASC
    `, [gid]);
    res.json(rows);
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

app.delete('/api/groups/:id/members/:uid', auth, async (req, res) => {
  const gid = parseInt(req.params.id);
  const uid = parseInt(req.params.uid);
  try {
    const group = await db.one(`SELECT * FROM groups WHERE id=$1`, [gid]);
    if (!group) return res.status(404).json({ error: 'Gruppe nicht gefunden' });
    // Only owner can kick, owner cannot kick themselves
    const isGroupAdmin = await db.one(`SELECT 1 FROM group_admins WHERE group_id=$1 AND user_id=$2`, [gid, req.user.id]);
    if (group.owner_id !== req.user.id && !isGroupAdmin) return res.status(403).json({ error: 'Nur Besitzer/Admin kann kicken' });
    if (uid === req.user.id) return res.status(400).json({ error: 'Du kannst dich nicht selbst kicken' });
    await db.query(`DELETE FROM group_members WHERE group_id=$1 AND user_id=$2`, [gid, uid]);
    // Notify kicked user via WS + Push
    wsNotify(uid, { type: 'kicked', groupId: gid, groupName: group.name });
    await pushToUser(uid, { title: '🥾 Aus Gruppe entfernt', body: `Du wurdest aus "${group.name}" entfernt.`, url: '/' });
    res.json({ success: true });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── Direct Messages ──────────────────────────────────────────────────────────
// List all users (for DM user picker)
app.get('/api/users', auth, async (req, res) => {
  try {
    const rows = await db.all(`
      SELECT u.id, u.username,
        (SELECT COUNT(*) FROM direct_messages
         WHERE to_id=$1 AND from_id=u.id AND read_at IS NULL)::int AS unread
      FROM users u
      WHERE u.id != $1 AND u.username != 'nef-bot'
      ORDER BY unread DESC, u.username ASC
    `, [req.user.id]);
    res.json(rows);
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// Get DM conversation with a user
app.get('/api/dm/:uid', auth, async (req, res) => {
  const uid = parseInt(req.params.uid);
  try {
    const rows = await db.all(`
      SELECT * FROM direct_messages
      WHERE (from_id=$1 AND to_id=$2) OR (from_id=$2 AND to_id=$1)
      ORDER BY created_at DESC LIMIT 100
    `, [req.user.id, uid]);
    // Mark all as read
    await db.query(`
      UPDATE direct_messages SET read_at=NOW()
      WHERE to_id=$1 AND from_id=$2 AND read_at IS NULL
    `, [req.user.id, uid]);
    res.json(rows.reverse());
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// Send DM
app.post('/api/dm/:uid', auth, async (req, res) => {
  const toId = parseInt(req.params.uid);
  const { text, image_url } = req.body;
  if (!image_url && (!text?.trim() || text.trim().length > 2000))
    return res.status(400).json({ error: 'Ungültige Nachricht' });
  if (toId === req.user.id) return res.status(400).json({ error: 'Kannst dir nicht selbst schreiben' });
  try {
    const target = await db.one(`SELECT id, username FROM users WHERE id=$1`, [toId]);
    if (!target) return res.status(404).json({ error: 'Benutzer nicht gefunden' });
    const msgText = text?.trim() || '';
    const row = await db.one(
      `INSERT INTO direct_messages (from_id, to_id, text, image_url) VALUES ($1,$2,$3,$4) RETURNING id, created_at`,
      [req.user.id, toId, msgText, image_url || null]
    );
    const payload = {
      type: 'dm', id: row.id,
      fromId: req.user.id, fromUsername: req.user.username,
      toId, text: msgText, image_url: image_url || null, created_at: row.created_at
    };
    // Deliver to recipient if online
    wsNotify(toId, payload);
    // Push if offline
    const pushBody = image_url ? '🖼️ Bild' : (msgText.length > 80 ? msgText.slice(0,78)+'…' : msgText);
    await pushToUser(toId, { title: `💬 DM von ${req.user.username}`, body: pushBody, url: '/' });
    res.json({ success: true, id: row.id, created_at: row.created_at });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// Unread DM count across all conversations
app.get('/api/dm/unread/count', auth, async (req, res) => {
  try {
    const row = await db.one(
      `SELECT COUNT(*)::int AS total FROM direct_messages WHERE to_id=$1 AND read_at IS NULL`,
      [req.user.id]
    );
    res.json({ total: row.total });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Serverfehler' }); }
});

// ─── AI Chat (Claude + DRA knowledge base) ────────────────────────────────────
async function triggerAiResponse(groupId, askerUserId, askerUsername, question, members, memberSet) {
  // Get bot user id
  const bot = await db.one(`SELECT id FROM users WHERE username = 'nef-bot'`);
  if (!bot) return;

  // Fetch last 8 messages for context
  const history = await db.all(`
    SELECT u.username, m.text FROM messages m
    JOIN users u ON m.user_id = u.id
    WHERE m.group_id = $1 AND m.text != '' AND m.image_url IS NULL
    ORDER BY m.created_at DESC LIMIT 8
  `, [groupId]);
  history.reverse();

  // Build conversation history for Claude
  const messages = history.slice(0,-1).map(m => ({
    role: m.username === 'nef-bot' ? 'assistant' : 'user',
    content: m.username === 'nef-bot' ? m.text : `[${m.username}]: ${m.text}`
  }));
  messages.push({ role: 'user', content: `[${askerUsername}]: ${question}` });

  const systemPrompt = `Du bist ein Armee-Assistent für die Schweizer Armee im Chat-Tool NEF-Chat.
Du hast Kenntnisse über das Dienstreglement der Armee (DRA, Reglement 51.002 d, Stand 01.01.2022).

Antworte immer auf Deutsch, präzise und direkt. Zitiere die relevante Ziffer oder den Artikel wenn möglich.
Wenn eine Frage nicht im DRA beantwortet werden kann, sage das ehrlich.
Halte Antworten kurz (max 3-4 Sätze) ausser bei komplexen Fragen.
Füge am Ende die relevante Ziffer in Klammern hinzu, z.B. (Ziff. 53 DRA).

WARNUNG: Du ersetzt keine offizielle Rechtsauskunft.

=== DIENSTREGLEMENT DER ARMEE (DRA) ===
${DRA_CONTENT}

${BEKLEIDUNG_CONTENT}

${STGW_CONTENT}`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': CLAUDE_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 400,
        system: systemPrompt,
        messages
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('Claude API error:', err);
      return;
    }

    const data = await response.json();
    const aiText = data.content?.[0]?.text?.trim();
    if (!aiText) return;

    // Save AI response as message from bot
    const row = await db.one(
      `INSERT INTO messages (group_id, user_id, text) VALUES ($1,$2,$3) RETURNING id, created_at`,
      [groupId, bot.id, aiText]
    );

    const payload = JSON.stringify({
      type: 'message', id: row.id, groupId,
      userId: bot.id, username: 'nef-bot',
      text: aiText, image_url: null, created_at: row.created_at,
      reply_to: null, reply_preview: null, reactions: []
    });

    wss.clients.forEach(c => {
      if (c.readyState === WebSocket.OPEN && c.userId && memberSet.has(c.userId)) c.send(payload);
    });

    // Push to offline members
    await pushToGroupOfflineMembers(groupId, bot.id, {
      title: '🪖 Armee Assistent',
      body: aiText.length > 80 ? aiText.slice(0,78) + '…' : aiText,
      url: '/'
    });
  } catch(e) {
    console.error('AI response error:', e.message);
  }
}

// REST endpoint to ask AI directly (for future use)
app.post('/api/ai/ask', auth, async (req, res) => {
  if (!CLAUDE_KEY) return res.status(503).json({ error: 'Kein Claude API Key konfiguriert' });
  res.json({ message: 'Bitte im 🪖 Armee Assistent Channel fragen' });
});

// ─── Games (in-memory) ───────────────────────────────────────────────────────
const gameSessions = new Map(); // gameId → { type, players:[{id,username}], state, turn }

function gameNotify(userId, payload) {
  const msg = JSON.stringify(payload);
  wss.clients.forEach(c => { if (c.readyState===WebSocket.OPEN && c.userId===userId) c.send(msg); });
}

app.post('/api/games/invite', auth, async (req, res) => {
  const { toUserId, type } = req.body; // type: 'ttt' | 'hangman'
  if (!['ttt','hangman','jass','ships'].includes(type)) return res.status(400).json({ error: 'Ungültiger Spieltyp' });
  const target = await db.one(`SELECT id, username FROM users WHERE id=$1`, [toUserId]);
  if (!target) return res.status(404).json({ error: 'User nicht gefunden' });
  const gameId = require('crypto').randomBytes(6).toString('hex');
  gameSessions.set(gameId, {
    type, gameId,
    players: [{ id: req.user.id, username: req.user.username }, { id: target.id, username: target.username }],
    state: null, status: 'pending', createdAt: Date.now()
  });
  gameNotify(target.id, { type: 'game_invite', gameId, gameType: type, fromId: req.user.id, fromUsername: req.user.username });
  res.json({ success: true, gameId });
});

app.post('/api/games/:id/respond', auth, async (req, res) => {
  const g = gameSessions.get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Spiel nicht gefunden' });
  const { accept } = req.body;
  if (!accept) {
    gameSessions.delete(req.params.id);
    gameNotify(g.players[0].id, { type: 'game_rejected', gameId: g.gameId, username: req.user.username });
    return res.json({ success: true });
  }
  // Init game state
  if (g.type === 'jass') {
    const { cardIdx } = req.body;
    const st = g.state;
    if (st.currentPlayer !== pIdx) return res.status(400).json({ error: 'Nicht dein Zug' });
    const hand = st.hands[pIdx];
    if (cardIdx < 0 || cardIdx >= hand.length) return res.status(400).json({ error: 'Ungültige Karte' });
    const card = hand[cardIdx];

    // Validate follow-suit
    if (st.trick.played.length > 0) {
      const ledSuit = st.trick.played[0].card.suit;
      const hasSuit = hand.some((c, i) => i !== cardIdx && c.suit === ledSuit);
      if (hasSuit && card.suit !== ledSuit) return res.status(400).json({ error: 'Folgepflicht!' });
    }

    hand.splice(cardIdx, 1);
    st.trick.played.push({ pIdx, card });

    if (st.trick.played.length === 1) {
      // First card played - other player goes
      st.currentPlayer = 1 - pIdx;
      st.ledSuit = card.suit;
    } else {
      // Both played - resolve trick
      const VALS = {'6':0,'7':0,'8':0,'9':0,'10':10,'B':2,'D':3,'K':4,'A':11};
      const TVALS = {'6':0,'7':0,'8':0,'9':14,'10':10,'B':20,'D':3,'K':4,'A':11};
      const cardVal = (c) => (c.suit === st.trumpf ? TVALS : VALS)[c.rank];
      const [first, second] = st.trick.played;
      let winnerPIdx;
      if (first.card.suit === st.trumpf && second.card.suit !== st.trumpf) winnerPIdx = first.pIdx;
      else if (second.card.suit === st.trumpf && first.card.suit !== st.trumpf) winnerPIdx = second.pIdx;
      else if (second.card.suit === st.ledSuit && first.card.suit !== st.ledSuit) winnerPIdx = second.pIdx;
      else if (cardVal(second.card) > cardVal(first.card) && second.card.suit === first.card.suit) winnerPIdx = second.pIdx;
      else winnerPIdx = first.pIdx;

      const pts = cardVal(first.card) + cardVal(second.card) + (st.round === 9 ? 5 : 0);
      st.scores[winnerPIdx] += pts;
      st.lastTrick = { winner: winnerPIdx, points: pts, cards: [...st.trick.played] };
      st.trick = { played: [], ledBy: null };
      st.ledSuit = null;
      st.round++;
      st.currentPlayer = winnerPIdx;

      if (st.round > 9) {
        g.status = 'ended';
        const winner = st.scores[0] > st.scores[1] ? 0 : st.scores[1] > st.scores[0] ? 1 : -1;
        result = { winner, scores: st.scores };
      }
    }
  } else if (g.type === 'ttt') {
    g.state = { board: Array(9).fill(null), turn: 0 };
  } else if (g.type === 'ships') {
    g.state = { grids:[null,null], shots:[Array(10).fill(null).map(()=>Array(10).fill(0)),Array(10).fill(null).map(()=>Array(10).fill(0))], ready:[false,false], currentPlayer:0, phase:'setup' };
  } else if (g.type === 'ships') {
    const st = g.state;
    if (st.phase === 'setup') {
      // Player submits grid
      const { grid } = req.body;
      if (!grid || grid.length !== 10) return res.status(400).json({ error: 'Ungültiges Grid' });
      st.grids[pIdx] = grid;
      st.ready[pIdx] = true;
      if (st.ready[0] && st.ready[1]) {
        st.phase = 'battle';
        st.currentPlayer = 0;
      }
    } else {
      // Shoot
      const { r, c } = req.body;
      if (st.currentPlayer !== pIdx) return res.status(400).json({ error: 'Nicht dein Zug' });
      if (st.shots[pIdx][r][c]) return res.status(400).json({ error: 'Bereits geschossen' });
      const oppGrid = st.grids[1-pIdx];
      const hit = oppGrid[r][c] > 0;
      st.shots[pIdx][r][c] = hit ? 2 : 1;
      // Check win
      const allHit = oppGrid.every((row,ri)=>row.every((cell,ci)=>!cell||st.shots[pIdx][ri][ci]===2));
      if (allHit) { g.status='ended'; result={ winner:pIdx }; }
      else if (!hit) st.currentPlayer = 1-pIdx;
      // else hit = keep turn
    }
  } else if (g.type === 'jass') {
    const SUITS = ['♠','♥','♦','♣'];
    const RANKS = ['6','7','8','9','10','B','D','K','A'];
    const deck = [];
    for (const suit of SUITS) for (const rank of RANKS) deck.push({ suit, rank });
    // Shuffle
    for (let i = deck.length-1; i > 0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [deck[i],deck[j]] = [deck[j],deck[i]];
    }
    const trumpf = SUITS[Math.floor(Math.random()*4)];
    g.state = {
      hands: [deck.slice(0,9), deck.slice(9,18)],  // [player0, player1]
      trumpf,
      trick: { played: [], ledBy: null },
      scores: [0, 0],
      round: 1,
      currentPlayer: 0,  // who plays next
      ledSuit: null,
      lastTrick: null
    };
  } else {
    // Hangman
    g.state = { word: null, guessed: [], wrong: 0, maxWrong: 10, wordSetBy: 0, guesser: 1, phase: 'input' };
  }
  g.status = 'active';
  const payload = { type: 'game_start', gameId: g.gameId, gameType: g.type, players: g.players, state: g.state };
  g.players.forEach(p => gameNotify(p.id, payload));
  res.json({ success: true, gameId: g.gameId, gameType: g.type, players: g.players, state: g.state });
});

app.post('/api/games/:id/move', auth, async (req, res) => {
  const g = gameSessions.get(req.params.id);
  if (!g || g.status !== 'active') return res.status(400).json({ error: 'Kein aktives Spiel' });
  const pIdx = g.players.findIndex(p => p.id === req.user.id);
  if (pIdx === -1) return res.status(403).json({ error: 'Nicht im Spiel' });

  let result = null;
  if (g.type === 'jass') {
    const { cardIdx } = req.body;
    const st = g.state;
    if (st.currentPlayer !== pIdx) return res.status(400).json({ error: 'Nicht dein Zug' });
    const hand = st.hands[pIdx];
    if (cardIdx < 0 || cardIdx >= hand.length) return res.status(400).json({ error: 'Ungültige Karte' });
    const card = hand[cardIdx];

    // Validate follow-suit
    if (st.trick.played.length > 0) {
      const ledSuit = st.trick.played[0].card.suit;
      const hasSuit = hand.some((c, i) => i !== cardIdx && c.suit === ledSuit);
      if (hasSuit && card.suit !== ledSuit) return res.status(400).json({ error: 'Folgepflicht!' });
    }

    hand.splice(cardIdx, 1);
    st.trick.played.push({ pIdx, card });

    if (st.trick.played.length === 1) {
      // First card played - other player goes
      st.currentPlayer = 1 - pIdx;
      st.ledSuit = card.suit;
    } else {
      // Both played - resolve trick
      const VALS = {'6':0,'7':0,'8':0,'9':0,'10':10,'B':2,'D':3,'K':4,'A':11};
      const TVALS = {'6':0,'7':0,'8':0,'9':14,'10':10,'B':20,'D':3,'K':4,'A':11};
      const cardVal = (c) => (c.suit === st.trumpf ? TVALS : VALS)[c.rank];
      const [first, second] = st.trick.played;
      let winnerPIdx;
      if (first.card.suit === st.trumpf && second.card.suit !== st.trumpf) winnerPIdx = first.pIdx;
      else if (second.card.suit === st.trumpf && first.card.suit !== st.trumpf) winnerPIdx = second.pIdx;
      else if (second.card.suit === st.ledSuit && first.card.suit !== st.ledSuit) winnerPIdx = second.pIdx;
      else if (cardVal(second.card) > cardVal(first.card) && second.card.suit === first.card.suit) winnerPIdx = second.pIdx;
      else winnerPIdx = first.pIdx;

      const pts = cardVal(first.card) + cardVal(second.card) + (st.round === 9 ? 5 : 0);
      st.scores[winnerPIdx] += pts;
      st.lastTrick = { winner: winnerPIdx, points: pts, cards: [...st.trick.played] };
      st.trick = { played: [], ledBy: null };
      st.ledSuit = null;
      st.round++;
      st.currentPlayer = winnerPIdx;

      if (st.round > 9) {
        g.status = 'ended';
        const winner = st.scores[0] > st.scores[1] ? 0 : st.scores[1] > st.scores[0] ? 1 : -1;
        result = { winner, scores: st.scores };
      }
    }
  } else if (g.type === 'ttt') {
    const { cell } = req.body;
    if (g.state.turn !== pIdx) return res.status(400).json({ error: 'Nicht dein Zug' });
    if (g.state.board[cell] !== null) return res.status(400).json({ error: 'Feld besetzt' });
    g.state.board[cell] = pIdx;
    // Check win
    const wins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    const won = wins.some(([a,b,c]) => g.state.board[a]===pIdx && g.state.board[b]===pIdx && g.state.board[c]===pIdx);
    const draw = !won && g.state.board.every(c => c !== null);
    if (won) { g.status='ended'; result={ winner: pIdx }; }
    else if (draw) { g.status='ended'; result={ draw: true }; }
    else g.state.turn = 1 - pIdx;
  } else if (g.type === 'ships') {
    const st = g.state;
    if (st.phase === 'setup') {
      const { grid } = req.body;
      if (!grid || grid.length !== 10) return res.status(400).json({ error: 'Ungültiges Grid' });
      st.grids[pIdx] = grid;
      st.ready[pIdx] = true;
      if (st.ready[0] && st.ready[1]) { st.phase = 'battle'; st.currentPlayer = 0; }
    } else {
      const { r, c } = req.body;
      if (st.currentPlayer !== pIdx) return res.status(400).json({ error: 'Nicht dein Zug' });
      if (st.shots[pIdx][r][c]) return res.status(400).json({ error: 'Bereits geschossen' });
      const oppGrid = st.grids[1-pIdx];
      const hit = oppGrid[r][c] > 0;
      st.shots[pIdx][r][c] = hit ? 2 : 1;
      const allHit = oppGrid.every((row,ri)=>row.every((cell,ci)=>!cell||st.shots[pIdx][ri][ci]===2));
      if (allHit) { g.status='ended'; result={ winner:pIdx }; }
      else if (!hit) st.currentPlayer = 1-pIdx;
    }
  } else { // hangman
    const { letter, word } = req.body;
    // Phase: input (player 0 sets word)
    if (g.state.phase === 'input') {
      if (pIdx !== 0) return res.status(400).json({ error: 'Nur Spieler 1 gibt das Wort ein' });
      if (!word || word.length < 3 || !/^[A-ZÄÖÜ]+$/i.test(word))
        return res.status(400).json({ error: 'Ungültiges Wort' });
      g.state.word = word.toUpperCase();
      g.state.phase = 'guess';
    } else {
      // Phase: guess
      if (pIdx !== g.state.guesser) return res.status(400).json({ error: 'Du bist nicht der Rater' });
      const l = letter.toUpperCase();
      if (g.state.guessed.includes(l)) return res.status(400).json({ error: 'Bereits geraten' });
      g.state.guessed.push(l);
      if (!g.state.word.includes(l)) g.state.wrong++;
      const won = g.state.word.split('').every(c => g.state.guessed.includes(c));
      const lost = g.state.wrong >= g.state.maxWrong;
      if (won) { g.status='ended'; result={ winner: pIdx, word: g.state.word }; }
      else if (lost) { g.status='ended'; result={ loser: pIdx, word: g.state.word }; }
    }
  }

  const payload = { type: 'game_update', gameId: g.gameId, gameType: g.type, state: g.state, result, players: g.players };
  g.players.forEach(p => gameNotify(p.id, payload));
  if (g.status === 'ended') {
    // Keep session 30s for rematch
    setTimeout(() => gameSessions.delete(g.gameId), 30000);
  }
  res.json({ success: true });
});

app.post('/api/games/:id/rematch', auth, async (req, res) => {
  const g = gameSessions.get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Session abgelaufen' });
  const pIdx = g.players.findIndex(p => p.id === req.user.id);
  if (pIdx === -1) return res.status(403).json({ error: 'Nicht im Spiel' });
  if (!g.rematchVotes) g.rematchVotes = new Set();
  g.rematchVotes.add(pIdx);
  // Notify other player
  const other = g.players[1 - pIdx];
  gameNotify(other.id, { type: 'game_rematch_request', gameId: g.gameId, gameType: g.type, fromUsername: g.players[pIdx].username });
  if (g.rematchVotes.size === 2) {
    // Both agreed - reset game
    g.rematchVotes = new Set();
    g.status = 'active';
    if (g.type === 'jass') {
    const { cardIdx } = req.body;
    const st = g.state;
    if (st.currentPlayer !== pIdx) return res.status(400).json({ error: 'Nicht dein Zug' });
    const hand = st.hands[pIdx];
    if (cardIdx < 0 || cardIdx >= hand.length) return res.status(400).json({ error: 'Ungültige Karte' });
    const card = hand[cardIdx];

    // Validate follow-suit
    if (st.trick.played.length > 0) {
      const ledSuit = st.trick.played[0].card.suit;
      const hasSuit = hand.some((c, i) => i !== cardIdx && c.suit === ledSuit);
      if (hasSuit && card.suit !== ledSuit) return res.status(400).json({ error: 'Folgepflicht!' });
    }

    hand.splice(cardIdx, 1);
    st.trick.played.push({ pIdx, card });

    if (st.trick.played.length === 1) {
      // First card played - other player goes
      st.currentPlayer = 1 - pIdx;
      st.ledSuit = card.suit;
    } else {
      // Both played - resolve trick
      const VALS = {'6':0,'7':0,'8':0,'9':0,'10':10,'B':2,'D':3,'K':4,'A':11};
      const TVALS = {'6':0,'7':0,'8':0,'9':14,'10':10,'B':20,'D':3,'K':4,'A':11};
      const cardVal = (c) => (c.suit === st.trumpf ? TVALS : VALS)[c.rank];
      const [first, second] = st.trick.played;
      let winnerPIdx;
      if (first.card.suit === st.trumpf && second.card.suit !== st.trumpf) winnerPIdx = first.pIdx;
      else if (second.card.suit === st.trumpf && first.card.suit !== st.trumpf) winnerPIdx = second.pIdx;
      else if (second.card.suit === st.ledSuit && first.card.suit !== st.ledSuit) winnerPIdx = second.pIdx;
      else if (cardVal(second.card) > cardVal(first.card) && second.card.suit === first.card.suit) winnerPIdx = second.pIdx;
      else winnerPIdx = first.pIdx;

      const pts = cardVal(first.card) + cardVal(second.card) + (st.round === 9 ? 5 : 0);
      st.scores[winnerPIdx] += pts;
      st.lastTrick = { winner: winnerPIdx, points: pts, cards: [...st.trick.played] };
      st.trick = { played: [], ledBy: null };
      st.ledSuit = null;
      st.round++;
      st.currentPlayer = winnerPIdx;

      if (st.round > 9) {
        g.status = 'ended';
        const winner = st.scores[0] > st.scores[1] ? 0 : st.scores[1] > st.scores[0] ? 1 : -1;
        result = { winner, scores: st.scores };
      }
    }
  } else if (g.type === 'ttt') {
      // Swap who goes first
      const tmp = g.players[0]; g.players[0] = g.players[1]; g.players[1] = tmp;
      g.state = { board: Array(9).fill(null), turn: 0 };
    } else {
      g.state = { word: null, guessed: [], wrong: 0, maxWrong: 10, wordSetBy: 0, guesser: 1, phase: 'input' };
    }
    const payload = { type: 'game_start', gameId: g.gameId, gameType: g.type, players: g.players, state: g.state };
    g.players.forEach(p => gameNotify(p.id, payload));
  }
  res.json({ success: true });
});

app.get('/api/games/:id', auth, (req, res) => {
  const g = gameSessions.get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Nicht gefunden' });
  res.json(g);
});

// ─── Boot ─────────────────────────────────────────────────────────────────────
async function start() {
  try { await pool.query('SELECT 1'); console.log('  ✔  PostgreSQL verbunden'); }
  catch (e) { console.error(`  ✘  PostgreSQL Fehler: ${e.message}`); process.exit(1); }
  await initSchema();
  initWebPush();
  server.listen(PORT, () => {
    console.log(`
  ╔════════════════════════════════════════════════╗
  ║  💬 NEF-Chat v3.0              ║
  ║  (nef = nicht erfüllt 😄)                     ║
  ║                                                ║
  ║  ➜  http://localhost:${PORT}                    ║
  ╚════════════════════════════════════════════════╝
`);
  });
}
start();
