'use strict';
process.env.TZ = process.env.TZ || 'Europe/Berlin';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./lib/store');
const u = require('./lib/util');
const { handleAction } = require('./lib/actions');
const views = require('./lib/views');
const admin = require('./lib/admin');

const ROOT = __dirname;
const IDLE_MS = 30 * 60 * 1000;
const MAX_BODY = 5 * 1024 * 1024;
const MIME = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

const sessions = new Map();
const throttles = new Map();

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map(c => c.trim().split(/=(.*)/s).slice(0, 2)).filter(([k]) => k));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { reject(new u.ValidationError('Anfrage zu groß.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString('utf8')))));
    req.on('error', reject);
  });
}

function clientIp(req) {
  if (process.env.PANEL_TRUST_PROXY) {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (fwd) return fwd;
  }
  return req.socket.remoteAddress || 'unknown';
}

function securityHeaders(res, https) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  if (https) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

function makeContext(req, res, query, body) {
  const https = req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket.encrypted);
  const cookies = parseCookies(req.headers.cookie);
  let sid = cookies.it_panel_session;
  let session = sid && sessions.get(sid);
  if (!session) {
    sid = crypto.randomBytes(32).toString('hex');
    session = { flashes: [], lastActivity: Date.now() };
    sessions.set(sid, session);
  }
  const setCookie = () => res.setHeader('Set-Cookie', `it_panel_session=${sid}; Path=/; HttpOnly; SameSite=Strict${https ? '; Secure' : ''}`);
  setCookie();
  const ctx = {
    req, res, query, body, method: req.method, session, https,
    csrf() { return (session.csrf ||= crypto.randomBytes(32).toString('hex')); },
    verifyCsrf() {
      if (typeof body.csrf !== 'string' || !session.csrf || !u.safeEqual(session.csrf, body.csrf)) {
        throw new u.ValidationError('Die Sitzung ist abgelaufen. Bitte die Seite neu laden.');
      }
    },
    authenticated() {
      if (!session.admin) return false;
      if (Date.now() - session.lastActivity > IDLE_MS) { session.admin = false; return false; }
      session.lastActivity = Date.now();
      return true;
    },
    consoleAuthenticated() {
      if (!session.console) return false;
      if (Date.now() - session.lastActivity > IDLE_MS) { session.console = false; return false; }
      session.lastActivity = Date.now();
      return true;
    },
    regenerateSession() {
      const old = { flashes: session.flashes };
      sessions.delete(sid);
      sid = crypto.randomBytes(32).toString('hex');
      Object.keys(session).forEach(k => delete session[k]);
      Object.assign(session, old, { lastActivity: Date.now(), csrf: crypto.randomBytes(32).toString('hex') });
      sessions.set(sid, session);
      setCookie();
    },
    destroySession() { ctx.regenerateSession(); session.flashes = []; },
    throttle() {
      const key = clientIp(req);
      const now = Date.now();
      let t = throttles.get(key);
      if (!t || now - t.start > 15 * 60 * 1000) t = { attempts: 0, start: now };
      if (t.attempts >= 10) throw new u.ValidationError('Zu viele Anmeldeversuche. Bitte nach 15 Minuten erneut versuchen.');
      t.attempts += 1;
      throttles.set(key, t);
    },
    resetThrottle() { throttles.delete(clientIp(req)); },
  };
  return ctx;
}

function send(res, status, type, payload, extra = {}) {
  res.writeHead(status, { 'Content-Type': type, ...extra });
  res.end(payload);
}

const redirectTo = (res, location) => { res.writeHead(303, { Location: location }); res.end(); };

function serveStatic(res, pathname) {
  const file = path.normalize(path.join(ROOT, pathname));
  if (!file.startsWith(path.join(ROOT, 'assets') + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(res, 404, 'text/plain; charset=utf-8', 'Nicht gefunden');
  }
  const type = MIME[path.extname(file)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=300' });
  fs.createReadStream(file).pipe(res);
}

function handleApi(req, res, pathname) {
  const m = /^\/api\/data\/([a-z_]+)$/.exec(pathname);
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!m || !u.safeEqual(store.adminToken(), token)) {
    return send(res, m ? 401 : 404, 'application/json', JSON.stringify({ error: m ? 'Token ungültig' : 'Nicht gefunden' }));
  }
  const name = admin.validCollection(m[1]);
  if (req.method === 'GET') return send(res, 200, 'application/json', JSON.stringify(store.all(name)));
  if (req.method === 'PUT') {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > MAX_BODY) req.destroy(); });
    req.on('end', () => {
      try {
        store.write(name, admin.validRecords(admin.parseJson(raw, true)));
        send(res, 200, 'application/json', JSON.stringify({ ok: true }));
      } catch (error) {
        send(res, 400, 'application/json', JSON.stringify({ error: error.message }));
      }
    });
    return undefined;
  }
  return send(res, 405, 'application/json', JSON.stringify({ error: 'Methode nicht erlaubt' }));
}

async function handle(req, res) {
  const parsed = new URL(req.url, 'http://localhost');
  const pathname = parsed.pathname;
  const https = req.headers['x-forwarded-proto'] === 'https';
  securityHeaders(res, https);

  if (pathname.startsWith('/assets/')) return serveStatic(res, pathname);
  if (pathname.startsWith('/api/')) return handleApi(req, res, pathname);
  if (pathname !== '/' && pathname !== '/admin') return send(res, 404, 'text/plain; charset=utf-8', 'Nicht gefunden');

  const query = Object.fromEntries(parsed.searchParams);
  let body = {};
  if (req.method === 'POST') body = await readBody(req);
  const ctx = makeContext(req, res, query, body);

  try {
    if (pathname === '/admin') return await handleAdmin(ctx);
    return await handlePanel(ctx);
  } catch (error) {
    console.error('IT-Panel:', error);
    return send(res, 500, 'text/plain; charset=utf-8', 'Interner Fehler');
  }
}

async function handleAdmin(ctx) {
  const { res, session } = ctx;
  if (ctx.method === 'POST') {
    try {
      ctx.verifyCsrf();
      const target = admin.handleConsoleAction(ctx, String(ctx.body.action || ''));
      return redirectTo(res, target);
    } catch (error) {
      if (!(error instanceof u.ValidationError)) throw error;
      (session.flashes ||= []).push({ message: error.message, type: 'danger' });
    }
  }
  try {
    return send(res, 200, 'text/html; charset=utf-8', admin.renderConsole(ctx));
  } catch (error) {
    if (!(error instanceof u.ValidationError)) throw error;
    (session.flashes ||= []).push({ message: error.message, type: 'danger' });
    return redirectTo(res, '/admin');
  }
}

async function handlePanel(ctx) {
  const { res, session, query } = ctx;
  const requested = typeof query.page === 'string' ? query.page : 'dashboard';
  const page = views.PAGES[requested] ? requested : 'dashboard';
  const go = (p, params) => redirectTo(res, u.url(p, params));
  let loggedIn = ctx.authenticated();
  if (!loggedIn && !['login', 'register'].includes(page)) return go('login');

  try {
    if (ctx.method === 'POST') {
      try {
        ctx.verifyCsrf();
        handleAction(ctx, u.text(ctx.body, 'action', 40));
      } catch (error) {
        if (error instanceof u.Redirect) return go(error.page, error.params);
        if (error instanceof u.ValidationError) (session.flashes ||= []).push({ message: error.message, type: 'danger' });
        else {
          console.error('IT-Panel action:', error);
          (session.flashes ||= []).push({ message: 'Die Änderung konnte nicht gespeichert werden. Bitte Eingaben prüfen und erneut versuchen.', type: 'danger' });
        }
      }
    }
    loggedIn = ctx.authenticated();
    if (loggedIn && ['login', 'register'].includes(page)) return go('dashboard');
    if (!loggedIn && !['login', 'register'].includes(page)) return go('login');
    if (page === 'register' && store.read('admin')) {
      session.flashes.push({ message: 'Die Registrierung ist geschlossen. Bitte mit dem Admin-Konto anmelden.', type: 'info' });
      return go('login');
    }
    if (page === 'export') {
      return send(res, 200, 'text/csv; charset=UTF-8', views.exportPayments(), { 'Content-Disposition': `attachment; filename="zahlungen-${u.today()}.csv"` });
    }
    if (['login', 'register'].includes(page)) return send(res, 200, 'text/html; charset=utf-8', views.renderAuth(ctx, page));
    const [title, render] = views.PAGES[page];
    let content;
    let status = 200;
    try {
      content = render(ctx);
    } catch (error) {
      if (!(error instanceof u.ValidationError)) throw error;
      status = 404;
      content = `<div class="empty-state"><h2>Eintrag nicht gefunden</h2><p>${u.e(error.message)}</p><a href="${u.e(u.url('dashboard'))}">Zur Übersicht</a></div>`;
    }
    return send(res, status, 'text/html; charset=utf-8', views.renderLayout(ctx, page, title, content));
  } catch (error) {
    if (error instanceof u.Redirect) return go(error.page, error.params);
    throw error;
  }
}

setInterval(() => {
  const cutoff = Date.now() - IDLE_MS * 2;
  for (const [id, s] of sessions) if (s.lastActivity < cutoff) sessions.delete(id);
}, 10 * 60 * 1000).unref();

function createServer() {
  return http.createServer((req, res) => {
    handle(req, res).catch(error => {
      console.error('IT-Panel:', error);
      if (!res.headersSent) send(res, error instanceof u.ValidationError ? 400 : 500, 'text/plain; charset=utf-8', error instanceof u.ValidationError ? error.message : 'Interner Fehler');
    });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8000;
  const host = process.env.HOST || '0.0.0.0';
  const token = store.adminToken();
  createServer().listen(port, host, () => {
    console.log(`IT-Deutschland Panel läuft auf http://${host}:${port}`);
    console.log(`Daten: ${store.DATA_DIR} (JavaScript-Dateien, kein MySQL)`);
    if (!store.tokenFromEnv()) console.log(`Admin-Token (Einrichtung + /admin): ${token}`);
  });
}

module.exports = { createServer };
