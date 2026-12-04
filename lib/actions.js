'use strict';
const store = require('./store');
const u = require('./util');
const { ValidationError, Redirect, text, integer, decimal, dateInput, emailInput, secret } = u;

const flash = (ctx, message, type = 'success') => (ctx.session.flashes ||= []).push({ message, type });
const go = (page, params) => { throw new Redirect(page, params); };

function requireRecord(name, id) {
  const record = store.find(name, id);
  if (!record) throw new ValidationError('Der Eintrag wurde nicht gefunden.');
  return record;
}

function handleAction(ctx, action) {
  const { body, session } = ctx;

  if (action === 'login' || action === 'register') {
    ctx.throttle();
    const email = emailInput(body);
    const password = secret(body, 'password', true, 72);
    const admin = store.read('admin');
    if (action === 'register') {
      const key = store.adminToken();
      if (!u.safeEqual(key, secret(body, 'registration_key', true, 256))) {
        throw new ValidationError('Der Einrichtungsschlüssel (Admin-Token) ist falsch.');
      }
      if (admin) throw new ValidationError('Ein Administrator existiert bereits. Weitere Registrierungen sind deaktiviert.');
      const bytes = Buffer.byteLength(password);
      if (bytes < 12 || bytes > 72) throw new ValidationError('Das Passwort muss 12 bis 72 Bytes lang sein.');
      if (password !== secret(body, 'password_confirm')) throw new ValidationError('Die Passwörter stimmen nicht überein.');
      store.write('admin', { name: text(body, 'name', 120), email, password_hash: u.hashPassword(password) });
      flash(ctx, 'Administrator angelegt. Bitte jetzt anmelden.');
      go('login');
    }
    if (!admin || admin.email !== email || !u.verifyPassword(password, admin.password_hash)) {
      throw new ValidationError('E-Mail-Adresse oder Passwort ist falsch.');
    }
    ctx.regenerateSession();
    ctx.session.admin = true;
    ctx.resetThrottle();
    go('dashboard');
  }

  if (!ctx.authenticated()) throw new ValidationError('Bitte zuerst anmelden.');

  switch (action) {
    case 'logout':
      ctx.destroySession();
      go('login');
      break;
    case 'save_customer': {
      const values = {
        name: text(body, 'name', 160), company: text(body, 'company', 160, false), email: emailInput(body),
        phone: text(body, 'phone', 60, false), address: text(body, 'address', 4000, false), notes: text(body, 'notes', 10000, false),
      };
      let id = integer(body, 'id', 0);
      if (id) {
        requireRecord('customers', id);
        store.update('customers', id, values);
      } else {
        id = store.insert('customers', values).id;
      }
      flash(ctx, 'Kundendaten gespeichert.');
      go('customer', { id });
      break;
    }
    case 'delete_customer': {
      const id = integer(body, 'id');
      requireRecord('customers', id);
      if (store.all('projects').some(p => p.customer_id === id)) {
        throw new ValidationError('Kunden mit Projekten können nicht gelöscht werden. Bitte zuerst die Projekte entfernen.');
      }
      store.remove('customers', row => row.id === id);
      flash(ctx, 'Kunde gelöscht.');
      go('customers');
      break;
    }
    case 'save_project': {
      let id = integer(body, 'id', 0);
      const customer = integer(body, 'customer_id');
      requireRecord('customers', customer);
      const priority = integer(body, 'priority_id', 1, 3);
      const status = text(body, 'status', 20);
      if (!['active', 'paused', 'done'].includes(status)) throw new ValidationError('Ungültiger Projektstatus.');
      const progress = integer(body, 'progress', 0, 100);
      const values = {
        customer_id: customer, priority_id: priority, title: text(body, 'title'), description: text(body, 'description', 10000, false),
        status, progress: status === 'done' ? 100 : progress, total_price: decimal(body, 'total_price'), due_date: dateInput(body, 'due_date'),
      };
      if (id) {
        requireRecord('projects', id);
        store.update('projects', id, values);
      } else {
        id = store.insert('projects', values).id;
      }
      flash(ctx, 'Projekt gespeichert.');
      go('project', { id });
      break;
    }
    case 'delete_project': {
      const id = integer(body, 'id');
      requireRecord('projects', id);
      if (store.all('payments').some(p => p.project_id === id)) {
        throw new ValidationError('Projekte mit Zahlungen sind vor dem Löschen geschützt. Zahlungen zuerst einzeln entfernen.');
      }
      store.remove('project_items', row => row.project_id === id);
      store.write('tasks', store.all('tasks').map(t => (t.project_id === id ? { ...t, project_id: null } : t)));
      store.remove('projects', row => row.id === id);
      flash(ctx, 'Projekt gelöscht; zugehörige Aufgaben bleiben erhalten.');
      go('projects');
      break;
    }
    case 'add_payment': {
      const project = integer(body, 'project_id');
      requireRecord('projects', project);
      store.insert('payments', { project_id: project, amount: decimal(body, 'amount', true), paid_on: dateInput(body, 'paid_on', true), note: text(body, 'note', 255, false) });
      flash(ctx, 'Abschlagszahlung erfasst.');
      go('project', { id: project });
      break;
    }
    case 'delete_payment': {
      const payment = requireRecord('payments', integer(body, 'id'));
      store.remove('payments', row => row.id === payment.id);
      flash(ctx, 'Zahlung entfernt.');
      go('project', { id: payment.project_id });
      break;
    }
    case 'save_product': {
      const id = integer(body, 'id', 0);
      const values = { name: text(body, 'name', 160), category: text(body, 'category', 80, false), description: text(body, 'description', 5000, false), unit: text(body, 'unit', 40), price: decimal(body, 'price') };
      if (id) {
        requireRecord('products', id);
        store.update('products', id, values);
      } else {
        store.insert('products', values);
      }
      flash(ctx, 'Produkt gespeichert. Bereits übernommene Projektpositionen bleiben unverändert.');
      go('products');
      break;
    }
    case 'delete_product': {
      const id = integer(body, 'id');
      store.remove('products', row => row.id === id);
      flash(ctx, 'Produkt gelöscht. Projektpositionen bleiben erhalten.');
      go('products');
      break;
    }
    case 'add_item': {
      const project = integer(body, 'project_id');
      requireRecord('projects', project);
      const product = requireRecord('products', integer(body, 'product_id'));
      store.insert('project_items', { project_id: project, name: product.name, unit: product.unit, quantity: decimal(body, 'quantity', true, 8), unit_price: product.price });
      flash(ctx, 'Produkt als Position übernommen. Der vereinbarte Gesamtpreis bleibt unverändert.');
      go('project', { id: project });
      break;
    }
    case 'delete_item': {
      const item = requireRecord('project_items', integer(body, 'id'));
      store.remove('project_items', row => row.id === item.id);
      flash(ctx, 'Position entfernt. Der Gesamtpreis bleibt unverändert.');
      go('project', { id: item.project_id });
      break;
    }
    case 'save_task': {
      const project = integer(body, 'project_id', 0);
      if (project) requireRecord('projects', project);
      store.insert('tasks', { project_id: project || null, title: text(body, 'title'), due_date: dateInput(body, 'due_date'), done: 0 });
      flash(ctx, 'Aufgabe erstellt.');
      go('tasks');
      break;
    }
    case 'toggle_task': {
      const task = requireRecord('tasks', integer(body, 'id'));
      store.update('tasks', task.id, { done: task.done ? 0 : 1 });
      go('tasks');
      break;
    }
    case 'delete_task': {
      const id = integer(body, 'id');
      store.remove('tasks', row => row.id === id);
      flash(ctx, 'Aufgabe gelöscht.');
      go('tasks');
      break;
    }
    case 'save_expense':
      store.insert('expenses', { title: text(body, 'title'), amount: decimal(body, 'amount', true), spent_on: dateInput(body, 'spent_on', true), category: text(body, 'category', 80, false) });
      flash(ctx, 'Ausgabe erfasst.');
      go('finances');
      break;
    case 'delete_expense': {
      const id = integer(body, 'id');
      store.remove('expenses', row => row.id === id);
      flash(ctx, 'Ausgabe entfernt.');
      go('finances');
      break;
    }
    case 'save_priorities': {
      const names = [1, 2, 3].map(i => text(body, 'priority_' + i, 60));
      if (new Set(names.map(n => n.toLowerCase())).size !== 3) throw new ValidationError('Bitte drei unterschiedliche Prioritätsnamen verwenden.');
      store.write('priorities', store.all('priorities').map(p => ({ ...p, name: names[p.id - 1] })));
      flash(ctx, 'Die drei Prioritäten wurden aktualisiert.');
      go('settings');
      break;
    }
    case 'save_account': {
      ctx.throttle();
      const admin = store.read('admin');
      if (!u.verifyPassword(secret(body, 'current_password', true, 72), admin.password_hash)) throw new ValidationError('Das bisherige Passwort ist falsch.');
      const name = text(body, 'name', 120);
      const email = emailInput(body);
      const newPassword = secret(body, 'new_password', false, 72);
      let hash = admin.password_hash;
      if (newPassword !== '') {
        const bytes = Buffer.byteLength(newPassword);
        if (bytes < 12 || bytes > 72) throw new ValidationError('Das neue Passwort muss 12 bis 72 Bytes lang sein.');
        if (newPassword !== secret(body, 'password_confirm')) throw new ValidationError('Die neuen Passwörter stimmen nicht überein.');
        hash = u.hashPassword(newPassword);
      }
      store.write('admin', { name, email, password_hash: hash });
      ctx.regenerateSession();
      ctx.session.admin = true;
      flash(ctx, 'Admin-Profil gespeichert.');
      go('settings');
      break;
    }
    default:
      throw new ValidationError('Unbekannte Aktion.');
  }
}

module.exports = { handleAction, requireRecord, flash };
