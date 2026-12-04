'use strict';
const store = require('./store');
const u = require('./util');
const { e, money, dateDe, url, statusLabel, today } = u;
const { requireRecord } = require('./actions');

const settings = () => store.read('settings');

function head(title) {
  return `<!doctype html>
<html lang="de" data-bs-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${e(title)} · ${e(settings().name)}</title>
<link rel="stylesheet" href="/assets/vendor/bootstrap.min.css">
<link rel="stylesheet" href="/assets/css/panel.css">
<script src="/assets/vendor/bootstrap.bundle.min.js" defer></script>
<script src="/assets/js/panel.js" defer></script>
</head>
`;
}

const alerts = ctx => {
  const list = ctx.session.flashes || [];
  ctx.session.flashes = [];
  return list.map(f => `<div class="alert alert-${e(f.type)} d-flex justify-content-between gap-3" role="alert"><span>${e(f.message)}</span><button type="button" class="btn-close" data-dismiss-alert aria-label="Meldung schließen"></button></div>`).join('');
};

const formStart = (ctx, action, id = null, confirm = null) =>
  `<form method="post" action=""${confirm ? ` data-confirm="${e(confirm)}"` : ''}><input type="hidden" name="csrf" value="${e(ctx.csrf())}"><input type="hidden" name="action" value="${e(action)}">${id !== null ? `<input type="hidden" name="id" value="${id}">` : ''}`;

const posted = (ctx, name, value) => (ctx.method === 'POST' && typeof ctx.body[name] === 'string' ? ctx.body[name] : value);

function input(ctx, label, name, value = '', type = 'text', required = false, max = 190) {
  if (type !== 'password') value = posted(ctx, name, value);
  const id = 'field-' + name;
  const auto = ['new_password', 'password_confirm'].includes(name) ? 'new-password' : 'current-password';
  return `<div class="form-field"><label class="form-label" for="${e(id)}">${e(label)}${required ? ' *' : ''}</label>
<input class="form-control" id="${e(id)}" name="${e(name)}" type="${e(type)}" value="${type === 'password' ? '' : e(value)}" ${required ? 'required' : ''} ${['text', 'email', 'password'].includes(type) ? `maxlength="${max}"` : ''} ${type === 'number' ? 'min="0" max="9999999999.99" step="0.01"' : ''} ${type === 'password' ? `autocomplete="${auto}"` : ''}></div>`;
}

function textarea(ctx, label, name, value = '', max = 10000) {
  value = posted(ctx, name, value);
  return `<div class="form-field field-full"><label class="form-label" for="field-${e(name)}">${e(label)}</label><textarea class="form-control" id="field-${e(name)}" name="${e(name)}" rows="4" maxlength="${max}">${e(value)}</textarea></div>`;
}

function selectField(ctx, label, name, options, value, required = true) {
  value = posted(ctx, name, value);
  const opts = options.map(([k, t]) => `<option value="${e(k)}" ${String(k) === String(value) ? 'selected' : ''}>${e(t)}</option>`).join('');
  return `<div class="form-field"><label class="form-label" for="field-${e(name)}">${e(label)}${required ? ' *' : ''}</label><select class="form-select" name="${e(name)}" id="field-${e(name)}" ${required ? 'required' : ''}>${opts}</select></div>`;
}

const saveButton = cancel => `<div class="form-actions field-full"><button class="btn btn-primary" type="submit">Änderungen speichern</button> <a class="btn btn-outline-secondary" href="${e(cancel)}">Abbrechen</a></div></div></form>`;

const deleteButton = (ctx, action, id, label = 'Löschen') =>
  `${formStart(ctx, action, id, 'Diesen Eintrag wirklich unwiderruflich löschen?')}<button type="submit" class="btn btn-sm btn-outline-danger">${e(label)}</button></form>`;

const searchToolbar = (placeholder, href, label) =>
  `<div class="toolbar mb-4"><input type="search" class="form-control search-input" data-search placeholder="${e(placeholder)}" aria-label="${e(placeholder)}"><a class="btn btn-primary" href="${e(href)}">＋ ${e(label)}</a></div>`;

const emptyState = (message, href = null, label = 'Jetzt anlegen') =>
  `<div class="empty-state"><div class="stat-icon" aria-hidden="true">◇</div><h3>Noch keine Einträge</h3><p>${e(message)}</p>${href ? `<a class="btn btn-primary" href="${e(href)}">${e(label)}</a>` : ''}</div>`;

function renderAuth(ctx, page) {
  const hasAdmin = Boolean(store.read('admin'));
  const reg = page === 'register';
  return head(reg ? 'Admin einrichten' : 'Willkommen zurück') + `<body class="auth-page"><main class="auth-shell">
<section class="auth-aside"><div class="brand"><span class="brand-mark">IT</span><span><strong class="brand-name">${e(settings().name)}</strong><span class="brand-subtitle">SERVICE CONTROL CENTER</span></span></div>
<span class="badge text-bg-primary mb-4">Dein Business. Dein Überblick.</span><h1>Mehr Zeit für IT.<br>Alles andere im Blick.</h1>
<p>Kunden, Projekte und Finanzen – in deinem persönlichen Service-Dashboard.</p>
<div class="auth-features"><div class="auth-feature">◇ Kunden &amp; Projekte zentral verwalten</div><div class="auth-feature">↗ Fortschritt &amp; Einnahmen verfolgen</div><div class="auth-feature">▣ Daten in JavaScript-Dateien. Nur für dich.</div></div></section>
<section class="auth-card"><div class="auth-logo brand-mark">IT</div><p class="text-muted text-uppercase small">ADMIN WORKSPACE</p>
<h2 class="login-heading">${reg ? 'Dein Admin-Zugang' : 'Willkommen zurück'}</h2>
<p class="text-muted">${reg ? 'Einmalige, geschützte Einrichtung deines Panels.' : 'Melde dich an und bring deine Projekte voran.'}</p>
${alerts(ctx)}${formStart(ctx, page)}<div class="form-grid">
${reg ? input(ctx, 'Dein Name', 'name', '', 'text', true, 120) : ''}
${input(ctx, 'E-Mail-Adresse', 'email', '', 'email', true)}
${input(ctx, 'Passwort' + (reg ? ' (mindestens 12 Zeichen)' : ''), 'password', '', 'password', true, 128)}
<button type="button" class="btn btn-sm btn-outline-secondary" data-password-toggle="field-password">Passwort anzeigen</button>
${reg ? input(ctx, 'Passwort wiederholen', 'password_confirm', '', 'password', true, 128) + input(ctx, 'Einrichtungsschlüssel (Admin-Token)', 'registration_key', '', 'password', true, 256) : ''}
<button class="btn btn-primary btn-lg w-100" type="submit">${reg ? 'Admin-Zugang erstellen' : 'Sicher anmelden →'}</button></div></form>
<div class="auth-footer mt-4">${reg ? `<a href="${e(url('login'))}">← Zur Anmeldung</a>` : !hasAdmin ? `Noch kein Zugang? <a href="${e(url('register'))}">Admin einrichten</a>` : '<span class="text-muted small">Geschützter Bereich · Registrierung geschlossen</span>'}</div>
</section></main></body></html>`;
}

function renderLayout(ctx, page, title, body) {
  const admin = store.read('admin');
  const nav = [['dashboard', '◈', 'Übersicht'], ['customers', '♙', 'Kunden'], ['projects', '▤', 'Projekte'], ['products', '◇', 'Produkte & Leistungen'], ['tasks', '☑', 'Aufgaben'], ['finances', '↗', 'Finanzen'], ['settings', '⚙', 'Einstellungen']];
  const active = page.startsWith('customer') ? 'customers' : page.startsWith('project') ? 'projects' : page.startsWith('product') ? 'products' : page;
  const links = nav.map(([key, icon, label]) => `<a class="nav-link ${active === key ? 'active' : ''}" href="${e(url(key))}" ${active === key ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${icon}</span>${e(label)}</a>`).join('');
  return head(title) + `<body><a class="visually-hidden-focusable position-absolute p-3" href="#main">Zum Inhalt springen</a>
<div class="app-shell"><aside class="sidebar" id="sidebar" aria-label="Seitenleiste">
<a class="brand" href="${e(url('dashboard'))}"><span class="brand-mark">IT</span><span><strong class="brand-name">${e(settings().name)}</strong><span class="brand-subtitle">SERVICE PANEL</span></span></a>
<div class="text-muted small px-3 mb-3 mt-4">WORKSPACE</div><nav aria-label="Hauptnavigation" class="nav flex-column gap-1">${links}</nav>
<div class="sidebar-footer"><div class="d-flex align-items-center gap-3 mb-3"><span class="avatar">${e([...admin.name][0].toUpperCase())}</span><div><strong>${e(admin.name)}</strong><div class="text-muted small">Administrator</div></div></div>
${formStart(ctx, 'logout')}<button type="submit" class="btn btn-outline-secondary w-100">Abmelden ↗</button></form></div></aside>
<div class="main-content"><header class="topbar"><div class="d-flex gap-3 align-items-center">
<button type="button" class="btn btn-outline-secondary sidebar-toggle" id="sidebar-toggle" aria-controls="sidebar" aria-expanded="false" aria-label="Menü öffnen">☰</button>
<div class="page-heading"><div class="text-muted small">Workspace / ${e(title)}</div><h1 class="page-title">${e(title)}</h1></div></div>
<div class="topbar-actions"><span class="text-muted small d-none d-md-inline">${e(dateDe(today()))}</span><span class="badge status-active">● Admin</span></div></header>
<main id="main" class="content">${alerts(ctx)}${body}</main>
<footer class="page-footer">${e(settings().name)} · Dein Service. Dein Überblick. <span class="text-muted">Node.js · Daten in JavaScript-Dateien</span></footer></div></div></body></html>`;
}

const getId = ctx => {
  const id = Number(ctx.query.id);
  if (!Number.isInteger(id) || id < 1) throw new u.ValidationError('Ungültige Eintragsnummer.');
  return id;
};

const byDueNullLast = (a, b) => (a.due_date === null) - (b.due_date === null) || String(a.due_date).localeCompare(String(b.due_date));

function projectRows(filter = () => true, sort = (a, b) => b.id - a.id, limit = Infinity) {
  const t = today();
  const priorities = store.all('priorities');
  const customers = store.all('customers');
  return store.all('projects').filter(filter).map(p => {
    const r = priorities.find(x => x.id === p.priority_id);
    return {
      ...p, customer_name: (customers.find(c => c.id === p.customer_id) || {}).name || '',
      priority_name: r.name, priority_color: r.color, sort_order: r.sort_order,
      paid: store.all('payments').filter(x => x.project_id === p.id && x.paid_on <= t).reduce((s, x) => s + x.amount, 0),
    };
  }).sort(sort).slice(0, limit);
}

function projectTable(projects) {
  if (!projects.length) return emptyState('Lege deinen ersten Kundenauftrag an.', url('project_edit'), 'Projekt anlegen');
  const t = today();
  return `<div class="table-responsive"><table class="table align-middle"><thead><tr><th>Projekt / Kunde</th><th>Priorität</th><th>Fortschritt</th><th>Budget / Offen</th><th>Termin</th></tr></thead><tbody>${projects.map(p => `<tr data-search-row>
<td><a class="customer-name" href="${e(url('project', { id: p.id }))}">${e(p.title)}</a><div class="text-muted small">${e(p.customer_name)}</div></td>
<td><span class="badge priority-${e(p.priority_color)}">${e(p.priority_name)}</span></td>
<td><div class="progress-meta"><span class="small">${e(statusLabel(p.status))}</span><span>${p.progress}%</span></div><div class="progress" role="progressbar" aria-label="${e('Fortschritt ' + p.title)}" aria-valuenow="${p.progress}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" style="width:${p.progress}%"></div></div></td>
<td>${e(money(p.total_price))}<div class="text-muted small">Offen: ${e(money(Math.max(0, p.total_price - p.paid)))}</div></td>
<td class="${p.due_date && p.due_date < t && p.status !== 'done' ? 'text-danger' : 'text-muted'}">${e(dateDe(p.due_date))}</td></tr>`).join('')}</tbody></table></div>`;
}

const statCard = (label, value, icon, note, currency = false) =>
  `<div class="stat-card reveal"><div class="d-flex justify-content-between align-items-center"><span class="stat-label">${e(label)}</span><span class="stat-icon" aria-hidden="true">${e(icon)}</span></div><div class="stat-value" data-count="${e(value)}" data-format="${currency ? 'currency' : 'number'}">${e(currency ? money(value) : value)}</div><div class="stat-change text-muted">${e(note)}</div></div>`;

function financeTotals() {
  const t = today();
  const monthStart = t.slice(0, 8) + '01';
  const pays = store.all('payments').filter(p => p.paid_on <= t);
  const income = pays.reduce((s, p) => s + p.amount, 0);
  const month = pays.filter(p => p.paid_on >= monthStart).reduce((s, p) => s + p.amount, 0);
  const expense = store.all('expenses').filter(x => x.spent_on <= t).reduce((s, x) => s + x.amount, 0);
  const outstanding = store.all('projects').reduce((s, p) => s + Math.max(0, p.total_price - pays.filter(x => x.project_id === p.id).reduce((a, x) => a + x.amount, 0)), 0);
  return { income, month, expense, balance: income - expense, outstanding };
}

function revenueChart() {
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 11 + i, 1));
  const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const t = today();
  const amounts = {};
  store.all('payments').filter(p => p.paid_on <= t).forEach(p => { amounts[p.paid_on.slice(0, 7)] = (amounts[p.paid_on.slice(0, 7)] || 0) + p.amount; });
  const max = Math.max(1, ...months.map(d => amounts[key(d)] || 0));
  const names = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  const label = d => `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  return `<div class="chart" role="img" aria-label="Monatliche Einnahmen der letzten zwölf Monate; Einzelwerte stehen in der folgenden Tabelle.">${months.map(d => {
    const a = amounts[key(d)] || 0;
    return `<div class="chart-column"><span class="chart-value">${e(money(a))}</span><div class="chart-bar" style="--bar-height:${Math.round(a / max * 100)}%" title="${e(label(d) + ': ' + money(a))}"></div><span class="chart-label">${names[d.getMonth()]}</span></div>`;
  }).join('')}</div>
<details class="mt-3"><summary class="text-muted small">Monatswerte als Tabelle anzeigen</summary><div class="table-responsive"><table class="table table-sm"><caption>Eingegangene Zahlungen je Monat</caption><thead><tr><th>Monat</th><th>Einnahmen</th></tr></thead><tbody>${months.map(d => `<tr><td>${e(label(d))}</td><td>${e(money(amounts[key(d)] || 0))}</td></tr>`).join('')}</tbody></table></div></details>`;
}

function renderDashboard(ctx) {
  const totals = financeTotals();
  const t = today();
  const tasks = store.all('tasks').filter(x => !x.done).sort((a, b) => byDueNullLast(a, b) || b.id - a.id).slice(0, 5);
  const focus = projectRows(p => p.status !== 'done', (a, b) => a.sort_order - b.sort_order || byDueNullLast(a, b) || b.id - a.id, 6);
  return `<div class="section-heading mb-4 d-flex justify-content-between align-items-start gap-3 flex-wrap"><div><h2>Dein Business auf einen Blick <span aria-hidden="true">✦</span></h2><p class="page-subtitle">Was heute zählt: deine Kunden, deine Projekte und dein Erfolg.</p></div><a class="btn btn-primary" href="${e(url('project_edit'))}">＋ Neues Projekt</a></div>
<div class="stat-grid">${statCard('Einnahmen diesen Monat', totals.month, '↗', 'Tatsächlich eingegangene Zahlungen', true)}${statCard('Aktive Projekte', store.all('projects').filter(p => p.status === 'active').length, '▤', 'Aufträge mit Status „In Arbeit“')}${statCard('Deine Kunden', store.all('customers').length, '♙', 'Kontakte in deinem Workspace')}${statCard('Offene Beträge', totals.outstanding, '◷', 'Projektpreise abzüglich Zahlungen', true)}</div>
<div class="dashboard-grid"><section class="panel-card reveal"><div class="card-header"><div><h2 class="card-title">Einnahmenentwicklung</h2><p class="card-subtitle">Die letzten 12 Monate · in EUR</p></div><a class="btn btn-sm btn-outline-secondary" href="${e(url('finances'))}">Finanzen →</a></div>${revenueChart()}</section>
<section class="panel-card reveal"><div class="card-header"><div><h2 class="card-title">Deine nächsten Schritte</h2><p class="card-subtitle">Offene Aufgaben &amp; Termine</p></div></div>${tasks.length ? '' : emptyState('Freie Bahn! Lege deine nächste Aufgabe an.', url('tasks'), 'Zu den Aufgaben')}
<div class="activity-list">${tasks.map(x => `<div class="activity-item"><span class="activity-dot"></span><div class="activity-body"><a href="${e(url('tasks'))}">${e(x.title)}</a><p class="text-muted small mb-1">${e(((store.find('projects', x.project_id)) || {}).title || 'Allgemeine Aufgabe')}</p><span class="activity-time ${x.due_date && x.due_date < t ? 'text-danger' : ''}">${e(dateDe(x.due_date))}</span></div></div>`).join('')}</div></section></div>
<section class="panel-card mt-4 reveal"><div class="card-header"><div><h2 class="card-title">Projekte im Fokus</h2><p class="card-subtitle">Offene Aufträge nach Priorität und Termin</p></div><a href="${e(url('projects'))}" class="btn btn-sm btn-outline-secondary">Alle Projekte →</a></div>${projectTable(focus)}</section>`;
}

function renderCustomers(ctx) {
  const customers = [...store.all('customers')].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const rows = customers.map(c => {
    const n = store.all('projects').filter(p => p.customer_id === c.id).length;
    return `<tr data-search-row><td><a class="customer-name" href="${e(url('customer', { id: c.id }))}">${e(c.name)}</a><div class="text-muted small">${e(c.company)}</div></td><td>${e(c.email)}<div class="text-muted small">${e(c.phone)}</div></td><td><span class="badge text-bg-secondary">${n}</span></td><td class="text-muted">${e(dateDe(c.created_at))}</td><td><a class="btn btn-sm btn-outline-secondary" href="${e(url('customer', { id: c.id }))}">Öffnen →</a></td></tr>`;
  }).join('');
  return searchToolbar('Kunden durchsuchen …', url('customer_edit'), 'Kunde anlegen') +
    `<section class="panel-card"><div class="card-header"><div><h2 class="card-title">Dein Kundenstamm</h2><p class="card-subtitle">${customers.length} Kontakte · persönliche Betreuung beginnt hier</p></div></div>${!customers.length ? emptyState('Speichere deinen ersten Kunden.', url('customer_edit')) : `<div class="table-responsive"><table class="table align-middle"><thead><tr><th>Name / Firma</th><th>Kontakt</th><th>Projekte</th><th>Seit</th><th>Details</th></tr></thead><tbody>${rows}</tbody></table></div>`}</section>`;
}

function renderCustomerEdit(ctx) {
  const c = ctx.query.id ? requireRecord('customers', getId(ctx)) : { id: 0, name: '', company: '', email: '', phone: '', address: '', notes: '' };
  return `<section class="panel-card"><div class="card-header"><div><h2 class="card-title">${c.id ? 'Kundendaten bearbeiten' : 'Neuen Kunden anlegen'}</h2><p class="card-subtitle">Mit * markierte Felder sind Pflichtfelder.</p></div></div>${formStart(ctx, 'save_customer', c.id)}<div class="form-grid">
${input(ctx, 'Name', 'name', c.name, 'text', true, 160)}${input(ctx, 'Firma', 'company', c.company, 'text', false, 160)}${input(ctx, 'E-Mail', 'email', c.email, 'email', true)}${input(ctx, 'Telefon', 'phone', c.phone, 'text', false, 60)}${textarea(ctx, 'Adresse', 'address', c.address, 4000)}${textarea(ctx, 'Interne Notizen', 'notes', c.notes)}${saveButton(url('customers'))}</section>`;
}

function renderCustomer(ctx) {
  const c = requireRecord('customers', getId(ctx));
  const projects = projectRows(p => p.customer_id === c.id);
  return `<div class="toolbar mb-4"><a class="btn btn-outline-secondary" href="${e(url('customers'))}">← Alle Kunden</a><div class="d-flex gap-2"><a class="btn btn-outline-secondary" href="${e(url('customer_edit', { id: c.id }))}">Bearbeiten</a><a class="btn btn-primary" href="${e(url('project_edit', { customer_id: c.id }))}">＋ Projekt anlegen</a></div></div>
<div class="detail-grid"><section class="panel-card"><div class="card-header"><h2 class="card-title">${e(c.name)}</h2><span class="badge text-bg-secondary">Kunde #${c.id}</span></div><dl><dt>Firma</dt><dd>${e(c.company || '–')}</dd><dt>E-Mail</dt><dd>${e(c.email)}</dd><dt>Telefon</dt><dd>${e(c.phone || '–')}</dd><dt>Adresse</dt><dd class="note-text">${e(c.address || '–')}</dd></dl></section>
<section class="panel-card"><div class="card-header"><h2 class="card-title">Interne Notizen</h2></div><p class="note-text">${e(c.notes || 'Noch keine Notizen hinterlegt.')}</p><p class="text-muted small">Kunde seit ${e(dateDe(c.created_at))}</p></section></div>
<section class="panel-card mt-4"><div class="card-header"><h2 class="card-title">Projekte von ${e(c.name)}</h2></div>${projectTable(projects)}</section>
<div class="mt-4">${deleteButton(ctx, 'delete_customer', c.id, 'Kunde löschen')}<p class="text-muted small mt-2">Nur möglich, wenn keine Projekte mehr zugeordnet sind.</p></div>`;
}

function renderProjects() {
  const order = { active: 0, done: 2, paused: 1 };
  const list = projectRows(() => true, (a, b) => String(a.status).localeCompare(b.status) || a.sort_order - b.sort_order || byDueNullLast(a, b) || b.id - a.id);
  return searchToolbar('Projekt, Kunde oder Status suchen …', url('project_edit'), 'Projekt anlegen') +
    `<section class="panel-card"><div class="card-header"><div><h2 class="card-title">Deine Projekte</h2><p class="card-subtitle">Vom ersten Auftrag bis zum erfolgreichen Abschluss</p></div></div>${projectTable(list)}</section>`;
}

function renderProjectEdit(ctx) {
  const customers = [...store.all('customers')].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  if (!customers.length) return emptyState('Bitte zuerst einen Kunden anlegen, bevor du ein Projekt erstellst.', url('customer_edit'), 'Kunde anlegen');
  const customerId = Number(ctx.query.customer_id) || customers[0].id;
  const p = ctx.query.id ? requireRecord('projects', getId(ctx)) : { id: 0, title: '', customer_id: customerId, priority_id: 2, description: '', status: 'active', progress: 0, total_price: 0, due_date: '' };
  const progress = Math.max(0, Math.min(100, parseInt(posted(ctx, 'progress', p.progress), 10) || 0));
  return `<section class="panel-card"><div class="card-header"><div><h2 class="card-title">${p.id ? 'Projekt bearbeiten' : 'Neues Projekt'}</h2><p class="card-subtitle">Definiere Auftrag, Priorität, Fortschritt und vereinbartes Budget.</p></div></div>${formStart(ctx, 'save_project', p.id)}<div class="form-grid">
${input(ctx, 'Projekttitel / geforderter Auftrag', 'title', p.title, 'text', true)}
${selectField(ctx, 'Kunde', 'customer_id', customers.map(c => [c.id, c.name]), p.customer_id)}
${selectField(ctx, 'Priorität', 'priority_id', [...store.all('priorities')].sort((a, b) => a.sort_order - b.sort_order).map(r => [r.id, r.name]), p.priority_id)}
${selectField(ctx, 'Status', 'status', [['active', 'In Arbeit'], ['paused', 'Pausiert'], ['done', 'Abgeschlossen']], p.status)}
${input(ctx, 'Vereinbarter Gesamtpreis (EUR)', 'total_price', Number(p.total_price).toFixed(2), 'number', true)}
${input(ctx, 'Fertigstellung bis', 'due_date', p.due_date || '', 'date')}
<div class="form-field field-full"><label class="form-label" for="field-progress">Fortschritt: <output id="progress-value" for="field-progress" data-progress-output>${progress} %</output></label><input class="form-range" type="range" name="progress" id="field-progress" min="0" max="100" value="${progress}" data-progress-input aria-describedby="progress-help"><p id="progress-help" class="text-muted small">Abgeschlossene Projekte werden automatisch auf 100 % gesetzt.</p></div>
${textarea(ctx, 'Auftragsbeschreibung', 'description', p.description)}${saveButton(url('projects'))}</section>`;
}

function renderProject(ctx) {
  const id = getId(ctx);
  const p = projectRows(x => x.id === id)[0];
  if (!p) throw new u.ValidationError('Projekt nicht gefunden.');
  const t = today();
  const payments = store.all('payments').filter(x => x.project_id === p.id).sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id - a.id);
  const items = store.all('project_items').filter(x => x.project_id === p.id).map(i => ({ ...i, subtotal: u.round2(i.quantity * i.unit_price) }));
  const products = [...store.all('products')].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return `<div class="toolbar mb-4"><a class="btn btn-outline-secondary" href="${e(url('projects'))}">← Alle Projekte</a><a class="btn btn-primary" href="${e(url('project_edit', { id: p.id }))}">Projekt bearbeiten</a></div>
<div class="stat-grid">${statCard('Vereinbarter Preis', p.total_price, '◇', 'Manuell festgelegter Gesamtpreis', true)}${statCard('Eingezahlt', p.paid, '↗', 'Zahlungen bis einschließlich heute', true)}${statCard('Noch offen', Math.max(0, p.total_price - p.paid), '◷', 'Unbezahlter Restbetrag', true)}${statCard('Guthaben / Überzahlung', Math.max(0, p.paid - p.total_price), '＋', 'Über den Gesamtpreis hinaus bezahlt', true)}</div>
<div class="detail-grid"><section class="panel-card"><div class="card-header"><h2 class="card-title">${e(p.title)}</h2><span class="badge priority-${e(p.priority_color)}">${e(p.priority_name)}</span></div>
<a href="${e(url('customer', { id: p.customer_id }))}" class="customer-name">${e(p.customer_name)}</a><p class="note-text mt-3">${e(p.description || 'Noch keine Auftragsbeschreibung.')}</p>
<div class="progress-meta"><span class="badge status-${e(p.status)}">${e(statusLabel(p.status))}</span><strong>${p.progress} %</strong></div>
<div class="progress mt-2" role="progressbar" aria-label="Projektfortschritt" aria-valuenow="${p.progress}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" style="width:${p.progress}%"></div></div>
<p class="text-muted small mt-3">Termin: ${e(dateDe(p.due_date))} · Aktualisiert: ${e(dateDe(p.updated_at || p.created_at))}</p></section>
<section class="panel-card"><div class="card-header"><div><h2 class="card-title">Abschlag erfassen</h2><p class="card-subtitle">Teilzahlungen und Schlusszahlungen dokumentieren</p></div></div>${formStart(ctx, 'add_payment')}<input type="hidden" name="project_id" value="${p.id}"><div class="form-grid">${input(ctx, 'Betrag (EUR)', 'amount', '', 'number', true)}${input(ctx, 'Zahlungsdatum', 'paid_on', t, 'date', true)}${input(ctx, 'Verwendungszweck / Notiz', 'note', '', 'text', false, 255)}<div class="form-actions field-full"><button type="submit" class="btn btn-primary">Zahlung speichern</button></div></div></form></section></div>
<section class="panel-card mt-4"><div class="card-header"><h2 class="card-title">Zahlungshistorie</h2><span class="text-muted small">${payments.length} Zahlungen</span></div>${!payments.length ? emptyState('Für dieses Projekt wurden noch keine Zahlungen erfasst.') : `<div class="table-responsive"><table class="table align-middle"><thead><tr><th>Datum</th><th>Verwendungszweck</th><th>Betrag</th><th>Aktion</th></tr></thead><tbody>${payments.map(x => `<tr><td>${e(dateDe(x.paid_on))}${x.paid_on > t ? ' · zukünftig' : ''}</td><td>${e(x.note || 'Abschlagszahlung')}</td><td class="amount-positive">${e(money(x.amount))}</td><td>${deleteButton(ctx, 'delete_payment', x.id)}</td></tr>`).join('')}</tbody></table></div>`}</section>
<section class="panel-card mt-4"><div class="card-header"><div><h2 class="card-title">Leistungen &amp; Kalkulation</h2><p class="card-subtitle">Preis-Snapshots · ändern den vereinbarten Gesamtpreis nicht automatisch</p></div></div>
${items.length ? `<div class="table-responsive"><table class="table align-middle"><thead><tr><th>Leistung</th><th>Menge</th><th>Einzelpreis</th><th>Summe</th><th>Aktion</th></tr></thead><tbody>${items.map(i => `<tr><td>${e(i.name)}</td><td>${e(i.quantity + ' ' + i.unit)}</td><td>${e(money(i.unit_price))}</td><td>${e(money(i.subtotal))}</td><td>${deleteButton(ctx, 'delete_item', i.id)}</td></tr>`).join('')}</tbody><tfoot><tr><th colspan="3">Kalkulationssumme</th><td colspan="2">${e(money(items.reduce((s, i) => s + i.subtotal, 0)))}</td></tr></tfoot></table></div>` : ''}
${products.length ? `${formStart(ctx, 'add_item')}<input type="hidden" name="project_id" value="${p.id}"><div class="form-grid">${selectField(ctx, 'Produkt / Dienstleistung', 'product_id', products.map(x => [x.id, `${x.name} · ${money(x.price)} / ${x.unit}`]), '')}${input(ctx, 'Menge (max. 99.999.999,99)', 'quantity', '1', 'number', true)}<div class="form-actions field-full"><button type="submit" class="btn btn-outline-secondary">＋ Position übernehmen</button></div></div></form>` : `<p class="text-muted">Noch keine Produkte vorhanden. <a href="${e(url('product_edit'))}">Produkt anlegen →</a></p>`}</section>
<div class="mt-4">${deleteButton(ctx, 'delete_project', p.id, 'Projekt löschen')}<p class="text-muted small mt-2">Projekte mit Zahlungen sind vor dem Löschen geschützt.</p></div>`;
}

function renderProducts(ctx) {
  const products = [...store.all('products')].sort((a, b) => a.category.localeCompare(b.category, 'de') || a.name.localeCompare(b.name, 'de'));
  const head1 = searchToolbar('Produkte und Leistungen suchen …', url('product_edit'), 'Produkt anlegen');
  if (!products.length) return head1 + emptyState('Erstelle deinen persönlichen Produkt- und Leistungskatalog.', url('product_edit'));
  return head1 + `<div class="product-grid">${products.map(p => `<article class="panel-card product-card reveal" data-search-row><div class="d-flex justify-content-between align-items-center mb-3"><span class="stat-icon" aria-hidden="true">◇</span><span class="badge text-bg-secondary">${e(p.category || 'Allgemein')}</span></div><h2 class="card-title">${e(p.name)}</h2><p class="text-muted note-text mt-2">${e(p.description || 'Keine Beschreibung hinterlegt.')}</p><div class="price">${e(money(p.price))} <span class="text-muted small">/ ${e(p.unit)}</span></div><div class="d-flex gap-2 mt-4"><a class="btn btn-outline-secondary btn-sm" href="${e(url('product_edit', { id: p.id }))}">Bearbeiten</a>${deleteButton(ctx, 'delete_product', p.id)}</div></article>`).join('')}</div>`;
}

function renderProductEdit(ctx) {
  const p = ctx.query.id ? requireRecord('products', getId(ctx)) : { id: 0, name: '', category: '', description: '', unit: 'Stück', price: 0 };
  return `<section class="panel-card"><div class="card-header"><div><h2 class="card-title">${p.id ? 'Produkt bearbeiten' : 'Produkt / Dienstleistung anlegen'}</h2><p class="card-subtitle">Dein Katalog für Hardware, Support und individuelle IT-Leistungen.</p></div></div>${formStart(ctx, 'save_product', p.id)}<div class="form-grid">
${input(ctx, 'Bezeichnung', 'name', p.name, 'text', true, 160)}${input(ctx, 'Kategorie', 'category', p.category, 'text', false, 80)}${input(ctx, 'Einheit (z.B. Stunde, Stück, Pauschale)', 'unit', p.unit, 'text', true, 40)}${input(ctx, 'Preis pro Einheit (EUR)', 'price', Number(p.price).toFixed(2), 'number', true)}${textarea(ctx, 'Beschreibung', 'description', p.description, 5000)}${saveButton(url('products'))}</section>`;
}

function renderTasks(ctx) {
  const t = today();
  const tasks = [...store.all('tasks')].sort((a, b) => a.done - b.done || byDueNullLast(a, b) || b.id - a.id);
  const projects = [...store.all('projects')].sort((a, b) => a.title.localeCompare(b.title, 'de'));
  return `<div class="detail-grid"><section class="panel-card"><div class="card-header"><div><h2 class="card-title">Deine Aufgaben</h2><p class="card-subtitle">Kleine Schritte. Große Fortschritte.</p></div></div>
<input class="form-control mb-3" data-search type="search" placeholder="Aufgaben suchen …" aria-label="Aufgaben suchen">${tasks.length ? '' : emptyState('Lege deine erste Aufgabe an.')}
${tasks.map(x => `<div class="list-item d-flex gap-3 justify-content-between align-items-start" data-search-row><div class="d-flex gap-3 align-items-start">${formStart(ctx, 'toggle_task', x.id)}<button type="submit" class="btn btn-sm ${x.done ? 'btn-primary' : 'btn-outline-secondary'}" aria-label="${e((x.done ? 'Wieder öffnen: ' : 'Erledigen: ') + x.title)}">${x.done ? '✓' : '○'}</button></form><div><strong class="${x.done ? 'text-decoration-line-through text-muted' : ''}">${e(x.title)}</strong><div class="text-muted small">${e((store.find('projects', x.project_id) || {}).title || 'Allgemein')}</div><span class="small ${!x.done && x.due_date && x.due_date < t ? 'text-danger' : 'text-muted'}">${e(dateDe(x.due_date))}</span></div></div>${deleteButton(ctx, 'delete_task', x.id, '×')}</div>`).join('')}</section>
<section class="panel-card"><div class="card-header"><h2 class="card-title">Neue Aufgabe</h2></div>${formStart(ctx, 'save_task')}<div class="form-grid">${input(ctx, 'Was steht an?', 'title', '', 'text', true)}${input(ctx, 'Fällig am', 'due_date', '', 'date')}${selectField(ctx, 'Projekt (optional)', 'project_id', [[0, 'Allgemeine Aufgabe'], ...projects.map(p => [p.id, p.title])], 0, false)}<div class="form-actions field-full"><button type="submit" class="btn btn-primary">＋ Aufgabe anlegen</button></div></div></form></section></div>`;
}

function renderFinances(ctx) {
  const totals = financeTotals();
  const t = today();
  const payments = store.all('payments').map(p => {
    const pr = store.find('projects', p.project_id) || {};
    return { ...p, title: pr.title, name: (store.find('customers', pr.customer_id) || {}).name };
  }).sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id - a.id).slice(0, 20);
  const expenses = [...store.all('expenses')].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id);
  return `<div class="toolbar mb-4"><p class="text-muted mb-0">Ist-Zahlungen bis heute · alle Beträge in EUR</p><a class="btn btn-outline-secondary" href="${e(url('export'))}">↓ Zahlungen als CSV</a></div>
<div class="stat-grid">${statCard('Einnahmen gesamt', totals.income, '↗', 'Alle eingegangenen Zahlungen', true)}${statCard('Ausgaben gesamt', totals.expense, '↙', 'Alle erfassten Betriebsausgaben', true)}${statCard('Saldo', totals.balance, '◇', 'Einnahmen minus Ausgaben, kein Steuergewinn', true)}${statCard('Offene Beträge', totals.outstanding, '◷', 'Ausstehende Projektzahlungen', true)}</div>
<section class="panel-card mb-4"><div class="card-header"><div><h2 class="card-title">Einnahmenentwicklung</h2><p class="card-subtitle">Zahlungseingänge der letzten zwölf Monate</p></div></div>${revenueChart()}</section>
<div class="detail-grid"><section class="panel-card"><div class="card-header"><h2 class="card-title">Letzte Zahlungseingänge</h2></div>${payments.length ? '' : emptyState('Erfasse Zahlungen direkt beim jeweiligen Projekt.')}
${payments.map(p => `<div class="list-item d-flex justify-content-between gap-3"><div><a href="${e(url('project', { id: p.project_id }))}">${e(p.title)}</a><div class="text-muted small">${e(p.name)} · ${e(dateDe(p.paid_on))}${p.paid_on > t ? ' · zukünftig' : ''}</div></div><strong class="amount-positive">${e(money(p.amount))}</strong></div>`).join('')}</section>
<section class="panel-card"><div class="card-header"><h2 class="card-title">Ausgabe erfassen</h2></div>${formStart(ctx, 'save_expense')}<div class="form-grid">${input(ctx, 'Bezeichnung', 'title', '', 'text', true)}${input(ctx, 'Kategorie', 'category', '', 'text', false, 80)}${input(ctx, 'Betrag (EUR)', 'amount', '', 'number', true)}${input(ctx, 'Datum', 'spent_on', t, 'date', true)}<div class="form-actions field-full"><button type="submit" class="btn btn-primary">Ausgabe speichern</button></div></div></form></section></div>
<section class="panel-card mt-4"><div class="card-header"><h2 class="card-title">Ausgabenjournal</h2></div>${!expenses.length ? emptyState('Noch keine Betriebsausgaben erfasst.') : `<div class="table-responsive"><table class="table align-middle"><thead><tr><th>Datum</th><th>Bezeichnung</th><th>Kategorie</th><th>Betrag</th><th>Aktion</th></tr></thead><tbody>${expenses.map(x => `<tr><td>${e(dateDe(x.spent_on))}${x.spent_on > t ? ' · zukünftig' : ''}</td><td>${e(x.title)}</td><td>${e(x.category)}</td><td class="amount-negative">${e(money(x.amount))}</td><td>${deleteButton(ctx, 'delete_expense', x.id)}</td></tr>`).join('')}</tbody></table></div>`}</section>
<p class="text-muted small mt-4">Manuelle Übersicht, keine Buchhaltungs- oder Rechnungslösung. Keine automatische Umsatzsteuerberechnung. Zukünftige Buchungen zählen erst ab ihrem Datum zu den Ist-Werten.</p>`;
}

function renderSettings(ctx) {
  const priorities = [...store.all('priorities')].sort((a, b) => a.sort_order - b.sort_order);
  const admin = store.read('admin');
  const labels = ['Höchste Priorität', 'Mittlere Priorität', 'Niedrigste Priorität'];
  return `<div class="detail-grid"><section class="panel-card"><div class="card-header"><div><h2 class="card-title">Deine drei Prioritäten</h2><p class="card-subtitle">Bezeichnungen frei festlegen – die Reihenfolge bleibt hoch → niedrig.</p></div></div>${formStart(ctx, 'save_priorities')}<div class="form-grid">${priorities.map((p, i) => input(ctx, labels[i], 'priority_' + p.id, p.name, 'text', true, 60)).join('')}<div class="form-actions field-full"><button type="submit" class="btn btn-primary">Prioritäten speichern</button></div></div></form></section>
<section class="panel-card"><div class="card-header"><div><h2 class="card-title">Admin-Profil &amp; Sicherheit</h2><p class="card-subtitle">Änderungen mit dem aktuellen Passwort bestätigen.</p></div></div>${formStart(ctx, 'save_account')}<div class="form-grid">${input(ctx, 'Name', 'name', admin.name, 'text', true, 120)}${input(ctx, 'E-Mail', 'email', admin.email, 'email', true)}${input(ctx, 'Aktuelles Passwort', 'current_password', '', 'password', true, 128)}${input(ctx, 'Neues Passwort (optional, mindestens 12 Zeichen)', 'new_password', '', 'password', false, 128)}${input(ctx, 'Neues Passwort wiederholen', 'password_confirm', '', 'password', false, 128)}<div class="form-actions field-full"><button type="submit" class="btn btn-primary">Profil speichern</button></div></div></form></section></div>
<section class="panel-card mt-4"><div class="card-header"><h2 class="card-title">Daten &amp; Admin-Konsole</h2></div><p class="text-muted">Alle Daten liegen in JavaScript-Dateien im nicht öffentlichen Ordner <code>data/</code>. Rohdaten lassen sich in der <a href="/admin">Admin-Konsole</a> nur mit dem Admin-Token ansehen und ändern.</p></section>`;
}

function exportPayments() {
  const cell = v => {
    let s = String(v ?? '');
    if (/^[\s]*[=+@\-\t\r\n]/u.test(s)) s = "'" + s;
    return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [['Datum', 'Kunde', 'Projekt', 'Betrag EUR', 'Verwendungszweck']];
  [...store.all('payments')].sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id - a.id).forEach(p => {
    const pr = store.find('projects', p.project_id) || {};
    lines.push([p.paid_on, (store.find('customers', pr.customer_id) || {}).name, pr.title, p.amount.toFixed(2).replace('.', ','), p.note]);
  });
  return '\uFEFF' + lines.map(l => l.map(cell).join(';')).join('\r\n') + '\r\n';
}

const PAGES = {
  dashboard: ['Übersicht', renderDashboard], customers: ['Kunden', renderCustomers], customer: ['Kundendetails', renderCustomer],
  customer_edit: ['Kunde bearbeiten', renderCustomerEdit], projects: ['Projekte', renderProjects], project: ['Projektdetails', renderProject],
  project_edit: ['Projekt bearbeiten', renderProjectEdit], products: ['Produkte & Leistungen', renderProducts],
  product_edit: ['Produkt bearbeiten', renderProductEdit], tasks: ['Aufgaben', renderTasks], finances: ['Finanzen', renderFinances],
  settings: ['Einstellungen', renderSettings], login: ['Anmelden'], register: ['Admin einrichten'], export: ['Zahlungsexport'],
};

module.exports = { PAGES, renderAuth, renderLayout, exportPayments, head, formStart };
