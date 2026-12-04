'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.PANEL_DATA_DIR || path.join(__dirname, '..', 'data');
const HEADER = "'use strict';\n// Von IT-Panel verwaltet. Nicht öffentlich ausgeliefert; Zugriff nur über Panel oder Admin-Token.\nmodule.exports = ";

const DEFAULTS = {
  customers: [], projects: [], payments: [], products: [], project_items: [], tasks: [], expenses: [],
  priorities: [
    { id: 1, name: 'Hoch', color: 'high', sort_order: 1 },
    { id: 2, name: 'Normal', color: 'medium', sort_order: 2 },
    { id: 3, name: 'Niedrig', color: 'low', sort_order: 3 },
  ],
  settings: { name: 'IT-Deutschland', currency: 'EUR' },
  admin: null,
  token: null,
};
const RECORD_COLLECTIONS = ['customers', 'projects', 'payments', 'products', 'project_items', 'tasks', 'expenses', 'priorities'];

const cache = new Map();

function file(name) {
  if (!(name in DEFAULTS)) throw new Error('Unbekannte Sammlung: ' + name);
  return path.join(DATA_DIR, name + '.js');
}

function read(name) {
  if (cache.has(name)) return cache.get(name);
  let value;
  try {
    const raw = fs.readFileSync(file(name), 'utf8');
    value = JSON.parse(raw.slice(HEADER.length).replace(/;\s*$/, ''));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    value = structuredClone(DEFAULTS[name]);
    write(name, value);
  }
  cache.set(name, value);
  return value;
}

function write(name, value) {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const target = file(name);
  const tmp = target + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, HEADER + JSON.stringify(value, null, 2) + ';\n', { mode: 0o600 });
  fs.renameSync(tmp, target);
  cache.set(name, value);
}

const all = name => read(name);
const find = (name, id) => read(name).find(row => row.id === id) || null;

function insert(name, values) {
  const list = read(name);
  const id = list.reduce((max, row) => Math.max(max, row.id), 0) + 1;
  const row = { id, ...values, created_at: new Date().toISOString() };
  write(name, [...list, row]);
  return row;
}

function update(name, id, values) {
  write(name, read(name).map(row => (row.id === id ? { ...row, ...values, updated_at: new Date().toISOString() } : row)));
}

function remove(name, predicate) {
  write(name, read(name).filter(row => !predicate(row)));
}

function info() {
  return RECORD_COLLECTIONS.map(name => {
    const stat = fs.existsSync(file(name)) ? fs.statSync(file(name)) : null;
    return { name, count: read(name).length, bytes: stat ? stat.size : 0, modified: stat ? stat.mtime : null };
  });
}

function adminToken() {
  if (process.env.PANEL_ADMIN_TOKEN) return process.env.PANEL_ADMIN_TOKEN;
  let token = read('token');
  if (!token) {
    token = crypto.randomBytes(24).toString('hex');
    write('token', token);
  }
  return token;
}

module.exports = {
  DATA_DIR, RECORD_COLLECTIONS, all, find, insert, update, remove, read, write, info, adminToken,
  tokenFromEnv: () => Boolean(process.env.PANEL_ADMIN_TOKEN),
};
