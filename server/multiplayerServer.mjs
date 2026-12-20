import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { attachMultiplayerWebSocketServer } from './multiplayerCore.mjs';

/**
 * Standalone Online Multiplayer WebSocket + Lightweight Account Save Sync Server.
 * In dev mode (`npm run dev`), Vite embeds `attachMultiplayerWebSocketServer` on port 5173.
 */
const PORT = Number(process.env.PORT || process.env.MP_PORT || 5174);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');

const ADMIN_HASH = crypto
  .createHash('sha256')
  .update('webkick3d::guest::siwoo@1213')
  .digest('hex');

/** @type {Record<string, { displayName: string; passwordHash: string; isAdmin?: boolean; saveData: Record<string, unknown> | null; updatedAt: number }>} */
let accountsDb = {};
try {
  if (fs.existsSync(ACCOUNTS_FILE)) {
    accountsDb = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  }
} catch {
  accountsDb = {};
}
// Ensure built-in admin account (`guest` / `siwoo@1213`) always exists with its exact password hash!
if (!accountsDb.guest) {
  accountsDb.guest = {
    displayName: 'guest',
    passwordHash: ADMIN_HASH,
    isAdmin: true,
    saveData: null,
    updatedAt: Date.now(),
  };
} else {
  accountsDb.guest.passwordHash = ADMIN_HASH;
  accountsDb.guest.isAdmin = true;
}

function persistAccounts() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accountsDb), 'utf8');
  } catch {
    // ignore read-only fs errors; in-memory store still works
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'POST' && urlPath === '/api/auth/login') {
    try {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim().toLowerCase();
      const displayName = String(body.displayName || username).trim();
      const passwordHash = String(body.passwordHash || '');
      if (!username || !passwordHash) {
        sendJson(res, 400, { ok: false, error: '이름과 비밀번호를 입력해 주세요.' });
        return;
      }
      const existing = accountsDb[username];
      if (existing) {
        if (existing.passwordHash !== passwordHash) {
          sendJson(res, 401, { ok: false, error: '비밀번호가 일치하지 않습니다.' });
          return;
        }
        existing.updatedAt = Date.now();
        persistAccounts();
        sendJson(res, 200, { ok: true, isNew: false, saveData: existing.saveData ?? null });
        return;
      }
      accountsDb[username] = {
        displayName,
        passwordHash,
        saveData: null,
        updatedAt: Date.now(),
      };
      persistAccounts();
      sendJson(res, 200, { ok: true, isNew: true, saveData: null });
      return;
    } catch {
      sendJson(res, 400, { ok: false, error: '잘못된 요청입니다.' });
      return;
    }
  }

  if (req.method === 'POST' && urlPath === '/api/auth/save') {
    try {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim().toLowerCase();
      const displayName = String(body.displayName || username).trim();
      const passwordHash = String(body.passwordHash || '');
      const saveData = body.saveData ?? null;
      if (!username || !passwordHash) {
        sendJson(res, 400, { ok: false });
        return;
      }
      const existing = accountsDb[username];
      if (existing && existing.passwordHash !== passwordHash) {
        sendJson(res, 401, { ok: false });
        return;
      }
      accountsDb[username] = {
        displayName,
        passwordHash,
        saveData,
        updatedAt: Date.now(),
      };
      persistAccounts();
      sendJson(res, 200, { ok: true });
      return;
    } catch {
      sendJson(res, 400, { ok: false });
      return;
    }
  }

  sendJson(res, 200, { ok: true, service: 'webkick-3d-multiplayer', ...mp.getStats() });
});

const mp = attachMultiplayerWebSocketServer(server, '/ws-multiplayer');

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[WebKick 3D Multiplayer] WebSocket + Auth server listening on port ${PORT}`);
});
