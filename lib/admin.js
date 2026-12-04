'use strict';
const store = require('./store');
const u = require('./util');
const { e, safeEqual, ValidationError } = u;
const { head } = require('./views');

const NAMES = store.RECORD_COLLECTIONS;
const adminUrl = (params = {}) => '/admin' + (Object.keys(params).length ? '?' + new URLSearchParams(params) : '');

function hidden(ctx, action) {
  return `<input type="hidden" name="csrf" value="${e(ctx.csrf())}"><input type="hidden" name="action" value="${e(action)}">`;
}

function layout(ctx, title, body) {
  const flashes = (ctx.session.flashes || []).map(f => `<div class="alert alert-${e(f.type)}" role="alert">${e(f.message)}</div>`).join('');
  ctx.session.flashes = [];
  const nav = NAMES.map(n => `<a class="nav-link ${ctx.query.c === n ? 'active' : ''}" href="${e(adminUrl({ c: n }))}">${e(n)}</a>`).join('');
  return head(title + ' · Admin-Konsole') + `<body><div class="container-fluid"><div class="row">
<nav class="col-md-3 col-lg-2 border-end min-vh-100 py-4 px-3"><a class="d-block fs-5 fw-bold mb-3 text-decoration-none" href="/admin">⚙ Admin-Konsole</a>
<div class="nav flex-column mb-4"><a class="nav-link ${!ctx.query.c ? 'active' : ''}" href="/admin">Übersicht</a>${nav}</div>
<a class="btn btn-sm btn-outline-secondary w-100 mb-2" href="/">Zum Panel</a>
<form method="post" action="/admin">${hidden(ctx, 'console_logout')}<button class="btn btn-sm btn-outline-danger w-100">Abmelden</button></form></nav>
<main class="col-md-9 col-lg-10 py-4 px-4"><h1 class="h3 mb-4">${e(title)}</h1>${flashes}${body}</main></div></div></body></html>`;
}

function loginPage(ctx) {
  const flashes = (ctx.session.flashes || []).map(f => `<div class="alert alert-${e(f.type)}">${e(f.message)}</div>`).join('');
  ctx.session.flashes = [];
  return head('Admin-Konsole') + `<body><main class="container py-5" style="max-width:480px"><h1 class="h3 mb-3">⚙ Admin-Konsole</h1>
<p class="text-muted">Zugriff auf die JavaScript-Datendateien nur mit Admin-Token.</p>${flashes}
<form method="post" action="/admin">${hidden(ctx, 'console_login')}<label class="form-label" for="token">Admin-Token</label>
<input class="form-control mb-3" id="token" name="token" type="password" autocomplete="current-password" required maxlength="256">
<button class="btn btn-primary w-100" type="submit">Anmelden</button></form></main></body></html>`;
}

function overview(ctx) {
  const s = store.read('settings');
  const cards = store.info().map(i => `<div class="col-sm-6 col-xl-3"><a class="card h-100 text-decoration-none" href="${e(adminUrl({ c: i.name }))}"><div class="card-body"><div class="text-muted small">data/${e(i.name)}.js</div><div class="display-6">${i.count}</div><div class="fw-semibold">${e(i.name)}</div><div class="text-muted small">${(i.bytes / 1024).toFixed(1)} KB</div></div></a></div>`).join('');
  return layout(ctx, 'Übersicht', `<div class="row g-3 mb-4">${cards}</div>
<div class="row g-4"><div class="col-lg-6"><div class="card"><div class="card-body"><h2 class="h5">Panel-Einstellungen</h2>
<form method="post" action="/admin">${hidden(ctx, 'save_settings')}<label class="form-label">Name</label><input class="form-control mb-3" name="name" value="${e(s.name)}" maxlength="80" required>
<label class="form-label">Währung</label><input class="form-control mb-3" name="currency" value="${e(s.currency)}" maxlength="3" required><button class="btn btn-primary">Speichern</button></form></div></div></div>
<div class="col-lg-6"><div class="card"><div class="card-body"><h2 class="h5">Zugang</h2>
<form method="post" action="/admin" class="mb-3">${hidden(ctx, 'change_token')}<label class="form-label">Neues Admin-Token (mind. 32 Zeichen)</label><input class="form-control mb-2" name="new_token" type="password" minlength="32" maxlength="256" autocomplete="new-password" ${store.tokenFromEnv() ? 'disabled' : 'required'}>
${store.tokenFromEnv() ? '<div class="text-muted small mb-2">Token wird über PANEL_ADMIN_TOKEN gesetzt und kann hier nicht geändert werden.</div>' : ''}<button class="btn btn-outline-primary" ${store.tokenFromEnv() ? 'disabled' : ''}>Token ändern</button></form>
<form method="post" action="/admin" data-confirm="Panel-Admin-Zugang wirklich zurücksetzen? Danach muss er mit dem Token neu eingerichtet werden.">${hidden(ctx, 'reset_admin')}<button class="btn btn-outline-danger">Panel-Admin zurücksetzen</button></form></div></div></div></div>`);
}

const cellText = v => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function collectionPage(ctx, name) {
  const list = store.all(name);
  const keys = [...new Set(list.flatMap(r => Object.keys(r)))];
  const rows = list.map(r => `<tr>${keys.map(k => `<td class="text-break">${e(cellText(r[k]).slice(0, 80))}</td>`).join('')}<td class="text-nowrap"><a class="btn btn-sm btn-outline-secondary" href="${e(adminUrl({ c: name, id: r.id }))}">Bearbeiten</a>
<form class="d-inline" method="post" action="/admin" data-confirm="Eintrag wirklich löschen?">${hidden(ctx, 'delete_record')}<input type="hidden" name="collection" value="${e(name)}"><input type="hidden" name="id" value="${r.id}"><button class="btn btn-sm btn-outline-danger">×</button></form></td></tr>`).join('');
  return layout(ctx, name, `<div class="table-responsive mb-4">${list.length ? `<table class="table table-sm align-middle"><thead><tr>${keys.map(k => `<th>${e(k)}</th>`).join('')}<th></th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="text-muted">Keine Einträge.</p>'}</div>
<div class="row g-4"><div class="col-lg-5"><div class="card"><div class="card-body"><h2 class="h6">Neuer Eintrag (JSON)</h2><form method="post" action="/admin">${hidden(ctx, 'new_record')}<input type="hidden" name="collection" value="${e(name)}">
<textarea class="form-control font-monospace mb-3" name="json" rows="8" required>{}</textarea><button class="btn btn-primary">Anlegen</button></form></div></div></div>
<div class="col-lg-7"><div class="card"><div class="card-body"><h2 class="h6">Gesamte Datei data/${e(name)}.js bearbeiten (JSON-Array)</h2><form method="post" action="/admin" data-confirm="Gesamte Sammlung überschreiben?">${hidden(ctx, 'save_collection')}<input type="hidden" name="collection" value="${e(name)}">
<textarea class="form-control font-monospace mb-3" name="json" rows="14" spellcheck="false">${e(JSON.stringify(list, null, 2))}</textarea><button class="btn btn-warning">Überschreiben</button></form></div></div></div></div>`);
}

function recordPage(ctx, name, id) {
  const record = store.find(name, id);
  if (!record) throw new ValidationError('Eintrag nicht gefunden.');
  const json = ctx.method === 'POST' && typeof ctx.body.json === 'string' ? ctx.body.json : JSON.stringify(record, null, 2);
  return layout(ctx, `${name} #${id}`, `<form method="post" action="/admin">${hidden(ctx, 'save_record')}<input type="hidden" name="collection" value="${e(name)}"><input type="hidden" name="id" value="${id}">
<textarea class="form-control font-monospace mb-3" name="json" rows="18" spellcheck="false">${e(json)}</textarea><button class="btn btn-primary">Speichern</button> <a class="btn btn-outline-secondary" href="${e(adminUrl({ c: name }))}">Abbrechen</a></form>`);
}

function parseJson(raw, expectArray) {
  let value;
  try { value = JSON.parse(raw); } catch { throw new ValidationError('Ungültiges JSON.'); }
  const ok = expectArray ? Array.isArray(value) : value && typeof value === 'object' && !Array.isArray(value);
  if (!ok) throw new ValidationError(expectArray ? 'Erwartet wird ein JSON-Array.' : 'Erwartet wird ein JSON-Objekt.');
  return value;
}

function validCollection(name) {
  if (!NAMES.includes(name)) throw new ValidationError('Unbekannte Sammlung.');
  return name;
}

function validRecords(list) {
  const ids = new Set();
  for (const r of list) {
    if (!r || typeof r !== 'object' || !Number.isInteger(r.id) || r.id < 1 || ids.has(r.id)) {
      throw new ValidationError('Jeder Eintrag braucht eine eindeutige ganzzahlige id ≥ 1.');
    }
    ids.add(r.id);
  }
  return list;
}

function handleConsoleAction(ctx, action) {
  const { body, session } = ctx;
  const flash = (m, t = 'success') => (session.flashes ||= []).push({ message: m, type: t });
  if (action === 'console_login') {
    ctx.throttle();
    if (!safeEqual(store.adminToken(), String(body.token || ''))) throw new ValidationError('Token ungültig.');
    ctx.regenerateSession();
    ctx.session.console = true;
    ctx.session.lastActivity = Date.now();
    ctx.resetThrottle();
    return adminUrl();
  }
  if (!ctx.consoleAuthenticated()) throw new ValidationError('Bitte zuerst mit dem Admin-Token anmelden.');
  const name = () => validCollection(String(body.collection || ''));
  const id = () => Number(body.id);
  switch (action) {
    case 'console_logout':
      ctx.destroySession();
      return adminUrl();
    case 'save_settings': {
      const currency = u.text(body, 'currency', 3).toUpperCase();
      store.write('settings', { ...store.read('settings'), name: u.text(body, 'name', 80), currency });
      flash('Einstellungen gespeichert.');
      return adminUrl();
    }
    case 'change_token': {
      if (store.tokenFromEnv()) throw new ValidationError('Token wird über PANEL_ADMIN_TOKEN gesetzt.');
      const token = u.secret(body, 'new_token', true, 256);
      if (token.length < 32) throw new ValidationError('Das Token muss mindestens 32 Zeichen lang sein.');
      store.write('token', token);
      flash('Token geändert.');
      return adminUrl();
    }
    case 'reset_admin':
      store.write('admin', null);
      flash('Panel-Admin zurückgesetzt. Neu einrichten unter „Admin einrichten“ mit dem Admin-Token.');
      return adminUrl();
    case 'new_record': {
      const n = name();
      const value = parseJson(String(body.json || ''), false);
      delete value.id;
      store.insert(n, value);
      flash('Eintrag angelegt.');
      return adminUrl({ c: n });
    }
    case 'save_record': {
      const n = name();
      if (!store.find(n, id())) throw new ValidationError('Eintrag nicht gefunden.');
      const value = parseJson(String(body.json || ''), false);
      store.write(n, store.all(n).map(r => (r.id === id() ? { ...value, id: id() } : r)));
      flash('Eintrag gespeichert.');
      return adminUrl({ c: n });
    }
    case 'delete_record': {
      const n = name();
      store.remove(n, r => r.id === id());
      flash('Eintrag gelöscht.');
      return adminUrl({ c: n });
    }
    case 'save_collection': {
      const n = name();
      store.write(n, validRecords(parseJson(String(body.json || ''), true)));
      flash('Datei überschrieben.');
      return adminUrl({ c: n });
    }
    default:
      throw new ValidationError('Unbekannte Aktion.');
  }
}

function renderConsole(ctx) {
  if (!ctx.consoleAuthenticated()) return loginPage(ctx);
  const c = ctx.query.c;
  if (!c) return overview(ctx);
  const name = validCollection(c);
  return ctx.query.id ? recordPage(ctx, name, Number(ctx.query.id)) : collectionPage(ctx, name);
}

module.exports = { handleConsoleAction, renderConsole, parseJson, validRecords, validCollection };
