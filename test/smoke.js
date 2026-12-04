'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.PANEL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-'));
process.env.PANEL_ADMIN_TOKEN = 'test-token-0123456789abcdef0123456789abcdef';
const { createServer } = require('../server');

function client(base) {
  let cookie = '';
  return async (pathname, { method = 'GET', form, headers = {} } = {}) => {
    const res = await fetch(base + pathname, {
      method, redirect: 'manual', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded', ...headers },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, location: res.headers.get('location'), text: await res.text() };
  };
}

const csrfOf = html => /name="csrf" value="([0-9a-f]+)"/.exec(html)[1];

(async () => {
  const server = createServer();
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const http = client(base);
  const post = async (page, form) => {
    const html = (await http(page)).text;
    return http(page, { method: 'POST', form: { csrf: csrfOf(html), ...form } });
  };

  assert.strictEqual((await http('/')).location, '/?page=login');
  assert.strictEqual((await http('/data/customers.js')).status, 404);
  assert.strictEqual((await http('/assets/../data/token.js')).status, 404);

  let r = await post('/?page=register', { action: 'register', name: 'Test', email: 'a@b.de', password: 'sehr-langes-passwort', password_confirm: 'sehr-langes-passwort', registration_key: 'falsch' });
  assert.match(r.text, /Einrichtungsschlüssel/);
  r = await post('/?page=register', { action: 'register', name: 'Test', email: 'a@b.de', password: 'sehr-langes-passwort', password_confirm: 'sehr-langes-passwort', registration_key: process.env.PANEL_ADMIN_TOKEN });
  assert.strictEqual(r.status, 303);
  r = await post('/?page=login', { action: 'login', email: 'a@b.de', password: 'sehr-langes-passwort' });
  assert.strictEqual(r.location, '/?page=dashboard');
  assert.match((await http('/?page=dashboard')).text, /Dein Business auf einen Blick/);

  r = await post('/?page=customer_edit', { action: 'save_customer', id: '0', name: 'Max', company: '', email: 'max@x.de', phone: '', address: '', notes: '' });
  assert.strictEqual(r.location, '/?page=customer&id=1');
  r = await post('/?page=project_edit', { action: 'save_project', id: '0', customer_id: '1', priority_id: '1', status: 'active', progress: '40', title: 'Website', description: '', total_price: '1000,00', due_date: '' });
  assert.strictEqual(r.location, '/?page=project&id=1');
  await post('/?page=project&id=1', { action: 'add_payment', project_id: '1', amount: '250', paid_on: '2020-01-02', note: 'x' });
  assert.match((await http('/?page=project&id=1')).text, /750,00 €/);
  r = await post('/?page=project&id=1', { action: 'delete_project', id: '1' });
  assert.match(r.text, /Projekte mit Zahlungen sind vor dem Löschen geschützt/);
  assert.match((await http('/?page=export')).text, /2020-01-02;Max;Website;250,00;x/);
  assert.match((await http('/?page=finances')).text, /Einnahmen gesamt/);

  const api = (name, token) => http(`/api/data/${name}`, { headers: { authorization: `Bearer ${token}` } });
  assert.strictEqual((await api('customers', 'nope')).status, 401);
  assert.strictEqual(JSON.parse((await api('customers', process.env.PANEL_ADMIN_TOKEN)).text)[0].name, 'Max');

  const con = client(base);
  const loginHtml = (await con('/admin')).text;
  assert.match(loginHtml, /Admin-Token/);
  r = await con('/admin', { method: 'POST', form: { csrf: csrfOf(loginHtml), action: 'console_login', token: 'falsch' } });
  assert.match(r.text, /Token ungültig/);
  r = await con('/admin', { method: 'POST', form: { csrf: csrfOf(r.text), action: 'console_login', token: process.env.PANEL_ADMIN_TOKEN } });
  assert.strictEqual(r.location, '/admin');
  const edit = (await con('/admin?c=customers&id=1')).text;
  assert.match(edit, /&quot;name&quot;: &quot;Max&quot;/);
  r = await con('/admin', { method: 'POST', form: { csrf: csrfOf(edit), action: 'save_record', collection: 'customers', id: '1', json: JSON.stringify({ name: 'Moritz', email: 'm@x.de' }) } });
  assert.strictEqual(r.location, '/admin?c=customers');
  assert.match((await http('/?page=customers')).text, /Moritz/);

  assert.match(fs.readFileSync(path.join(process.env.PANEL_DATA_DIR, 'customers.js'), 'utf8'), /^'use strict';[\s\S]*module\.exports = \[/);
  server.close();
  fs.rmSync(process.env.PANEL_DATA_DIR, { recursive: true });
  console.log('Smoke-Test OK');
})().catch(error => { console.error(error); process.exit(1); });
