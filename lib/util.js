'use strict';
const crypto = require('crypto');

class ValidationError extends Error {}
class Redirect {
  constructor(page, params) { this.page = page; this.params = params || {}; }
}

const e = value => String(value ?? '').replace(/[&<>"']/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[ch]));

const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const money = value => new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0) + ' €';

const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoDate(new Date());
const dateDe = value => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '–';
};

const url = (page, params = {}) => '/?' + new URLSearchParams({ page, ...params }).toString();

const statusLabel = status => ({ active: 'In Arbeit', paused: 'Pausiert', done: 'Abgeschlossen' }[status] || status);

function text(body, name, max = 190, required = true) {
  const raw = body[name] ?? '';
  if (typeof raw !== 'string') throw new ValidationError('Ungültige Eingabe: ' + name);
  const value = raw.trim();
  if ((required && value === '') || [...value].length > max) {
    throw new ValidationError(`Bitte das Feld „${name}“ korrekt ausfüllen (max. ${max} Zeichen).`);
  }
  return value;
}

function emailInput(body) {
  const value = text(body, 'email', 190).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new ValidationError('Bitte eine gültige E-Mail-Adresse eingeben.');
  return value;
}

function secret(body, name, required = true, max = 128) {
  const value = body[name] ?? '';
  if (typeof value !== 'string' || (required && value === '') || Buffer.byteLength(value) > max) {
    throw new ValidationError('Bitte das Geheimnisfeld korrekt ausfüllen.');
  }
  return value;
}

function integer(body, name, min = 1, max = 2147483647) {
  const raw = String(body[name] ?? '');
  const value = /^-?\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new ValidationError('Ungültiger Wert: ' + name);
  return value;
}

function decimal(body, name, positive = false, maxWhole = 10) {
  const value = text(body, name, 20).replace(',', '.');
  if (!new RegExp(`^\\d{1,${maxWhole}}(\\.\\d{1,2})?$`).test(value) || (positive && Number(value) <= 0)) {
    throw new ValidationError('Bitte einen gültigen positiven Betrag mit maximal zwei Nachkommastellen eingeben.');
  }
  return round2(value);
}

function dateInput(body, name, required = false) {
  const value = text(body, name, 10, required);
  if (value === '') return null;
  const d = new Date(value + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value || d.getUTCFullYear() < 1000) {
    throw new ValidationError('Bitte ein gültiges Datum eingeben.');
  }
  return value;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const actual = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64);
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

module.exports = {
  ValidationError, Redirect, e, round2, money, today, isoDate, dateDe, url, statusLabel,
  text, emailInput, secret, integer, decimal, dateInput, hashPassword, verifyPassword, safeEqual,
};
