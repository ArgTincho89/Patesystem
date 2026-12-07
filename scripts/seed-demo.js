#!/usr/bin/env node
/**
 * Seed a demo account with ~6 months of realistic Argentine personal finance data.
 *
 * The script talks to a RUNNING PateSystem server over HTTP, so every record goes
 * through the same validation and business rules as the real UI.
 *
 * Usage (from the repository root, Node 18+):
 *
 *   1. Start a server against a separate, disposable data directory:
 *        DATA_DIR=./data-demo PORT=3100 npm start
 *      (PowerShell: $env:DATA_DIR='./data-demo'; $env:PORT='3100'; npm start)
 *
 *   2. In another terminal, seed it. BASE_URL is required and must be a local server:
 *        BASE_URL=http://localhost:3100 node scripts/seed-demo.js
 *      (PowerShell: $env:BASE_URL='http://localhost:3100'; node scripts/seed-demo.js)
 *
 *   3. Sign in with:
 *        username: demo            (the login form asks for the user name)
 *        email:    demo@patesystem.local
 *        password: Demo1234!
 *
 * The script is meant for an empty data directory. If the demo user already
 * exists it stops without touching anything; delete ./data-demo to reseed.
 */

// Safety: only ever seed a local server, never a deployed one.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function resolveBaseUrl(raw) {
  if (!raw) {
    console.error('BASE_URL is required, e.g. BASE_URL=http://localhost:3100 node scripts/seed-demo.js');
    process.exit(1);
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    console.error(`BASE_URL is not a valid URL: ${raw}`);
    process.exit(1);
  }
  if (!['http:', 'https:'].includes(url.protocol) || !LOCAL_HOSTS.has(url.hostname)) {
    console.error(`Refusing to seed ${url.origin}: BASE_URL must point to localhost.`);
    process.exit(1);
  }
  return url.origin;
}

const BASE_URL = resolveBaseUrl(process.env.BASE_URL);
const DEMO_USER = { nombre: 'demo', email: 'demo@patesystem.local', password: 'Demo1234!' };
const TIMEZONE = 'America/Argentina/Buenos_Aires';
const MONTHS_OF_HISTORY = 6;

let sessionCookie = '';

async function api(method, path, body) {
  const response = await fetch(`${BASE_URL}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(sessionCookie ? { Cookie: sessionCookie } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const setCookies = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie')].filter(Boolean);
  const sid = setCookies.map(cookie => cookie.split(';')[0]).find(cookie => cookie.startsWith('connect.sid='));
  if (sid) sessionCookie = sid;

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(`${method} ${path} -> ${response.status}: ${data?.error || text}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

// Deterministic pseudo-random generator so every seed produces the same data set.
let randomState = 20261207;
function random() {
  randomState = (randomState * 1664525 + 1013904223) % 4294967296;
  return randomState / 4294967296;
}
const between = (min, max) => min + random() * (max - min);
const pick = list => list[Math.floor(random() * list.length)];
const roundTo = (value, step) => Math.round(value / step) * step;

function todayInTimezone() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return parts; // YYYY-MM-DD
}

function monthList(today, count) {
  const [year, month] = today.split('-').map(Number);
  const months = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const date = new Date(Date.UTC(year, month - 1 - offset, 1));
    months.push(date.toISOString().slice(0, 7));
  }
  return months;
}

const dateIn = (month, day) => `${month}-${String(day).padStart(2, '0')}`;
const daysInMonth = month => {
  const [year, m] = month.split('-').map(Number);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
};

async function main() {
  console.log(`Seeding demo data at ${BASE_URL}`);
  try {
    await api('POST', '/auth/register', DEMO_USER);
  } catch (error) {
    if (error.status === 409) {
      console.log('The demo user already exists. Delete the data directory (e.g. ./data-demo) to reseed.');
      return;
    }
    if (error.cause?.code === 'ECONNREFUSED' || /fetch failed/.test(error.message)) {
      throw new Error(`Cannot reach ${BASE_URL}. Start the server first (see the usage notes at the top of this file).`);
    }
    throw error;
  }

  await api('PATCH', '/accounts/settings', { appCurrency: 'ARS', locale: 'es-AR', timezone: TIMEZONE });

  const today = todayInTimezone();
  const months = monthList(today, MONTHS_OF_HISTORY);
  const isPast = date => date <= today;
  const openingDate = `${months[0]}-01` > today ? today : addDays(`${months[0]}-01`, -1);

  // Accounts -------------------------------------------------------------
  const [primary] = await api('GET', '/accounts');
  const bank = await api('PUT', `/accounts/${primary.id}`, { nombre: 'Banco Galicia', currency: 'ARS' });
  const wallet = await api('POST', '/accounts', { nombre: 'Mercado Pago', currency: 'ARS' });
  const cash = await api('POST', '/accounts', { nombre: 'Efectivo', currency: 'ARS', presentation: 'compact' });
  const dollars = await api('POST', '/accounts', { nombre: 'Ahorro en dólares', currency: 'USD', presentation: 'color' });

  // Categories -----------------------------------------------------------
  const categoryTree = [
    { nombre: 'Vivienda', color: '#85C1E9', children: ['Alquiler', 'Expensas'] },
    { nombre: 'Servicios', color: '#AA96DA', children: ['Luz', 'Gas', 'Internet', 'Celular'] },
    { nombre: 'Supermercado', color: '#4ECDC4', children: ['Almacén', 'Verdulería'] },
    { nombre: 'Transporte', color: '#FFA07A', children: ['SUBE', 'Combustible', 'Apps de viaje'] },
    { nombre: 'Salidas', color: '#FF6B6B', children: ['Restaurantes', 'Delivery', 'Café'] },
    { nombre: 'Suscripciones', color: '#DDA0DD', children: [] },
    { nombre: 'Salud', color: '#98D8C8', children: ['Prepaga', 'Farmacia'] },
    { nombre: 'Ropa', color: '#F7DC6F', children: [] },
    { nombre: 'Educación', color: '#A8D8EA', children: [] },
    { nombre: 'Comisiones', color: '#F38181', children: [] }
  ];
  const cat = {};
  for (const node of categoryTree) {
    const parent = await api('POST', '/categories', { nombre: node.nombre, color: node.color });
    cat[node.nombre] = parent.id;
    for (const child of node.children) {
      const created = await api('POST', '/categories', { nombre: child, color: node.color, parentId: parent.id });
      cat[child] = created.id;
    }
  }

  // Recurring items (templates start in the first month) -----------------
  const firstMonth = months[0];
  const recurring = [
    { tipo: 'income', titulo: 'Sueldo', monto: 2450000, day: 1, accountId: bank.id, clasificacion: 'A' },
    { tipo: 'expense', titulo: 'Alquiler departamento', monto: 650000, day: 5, accountId: bank.id, categoryId: cat.Alquiler, clasificacion: 'fijo' },
    { tipo: 'expense', titulo: 'Expensas', monto: 98000, day: 10, accountId: bank.id, categoryId: cat.Expensas, clasificacion: 'fijo' },
    { tipo: 'expense', titulo: 'OSDE 210', monto: 148000, day: 3, accountId: bank.id, categoryId: cat.Prepaga, clasificacion: 'fijo' },
    { tipo: 'expense', titulo: 'Fibra óptica', monto: 32500, day: 12, accountId: bank.id, categoryId: cat.Internet, clasificacion: 'fijo' },
    { tipo: 'expense', titulo: 'Plan celular', monto: 18900, day: 15, accountId: wallet.id, categoryId: cat.Celular, clasificacion: 'fijo' },
    { tipo: 'expense', titulo: 'Netflix', monto: 11999, day: 8, accountId: wallet.id, categoryId: cat.Suscripciones, clasificacion: 'fijo' },
    { tipo: 'expense', titulo: 'Spotify', monto: 4599, day: 8, accountId: wallet.id, categoryId: cat.Suscripciones, clasificacion: 'fijo' },
    { tipo: 'expense', titulo: 'Gimnasio', monto: 42000, day: 2, accountId: bank.id, categoryId: cat.Salud, clasificacion: 'fijo' }
  ];
  const templates = [];
  for (const item of recurring) {
    const { day, ...payload } = item;
    templates.push(await api('POST', '/transactions', {
      ...payload,
      fecha: dateIn(firstMonth, day),
      recurrente: true,
      frecuencia: 'monthly'
    }));
  }
  // Quarterly professional course.
  templates.push(await api('POST', '/transactions', {
    tipo: 'expense', titulo: 'Curso de inglés', monto: 120000, accountId: bank.id, categoryId: cat['Educación'],
    clasificacion: 'fijo', fecha: dateIn(firstMonth, 20), recurrente: true, frecuencia: 'quarterly'
  }));

  // One-off movements per month ------------------------------------------
  const created = { transactions: templates.length, transfers: 0, refunds: 0, occurrences: 0 };
  const expense = async (fecha, titulo, monto, categoryId, accountId, clasificacion = 'variable', extra = {}) => {
    if (!isPast(fecha)) return null;
    created.transactions += 1;
    return api('POST', '/transactions', { tipo: 'expense', fecha, titulo, monto, categoryId, accountId, clasificacion, ...extra });
  };
  const income = async (fecha, titulo, monto, accountId, extra = {}) => {
    if (!isPast(fecha)) return null;
    created.transactions += 1;
    return api('POST', '/transactions', { tipo: 'income', fecha, titulo, monto, accountId, ...extra });
  };
  const transfer = async (fecha, fromAccountId, toAccountId, sentAmount, receivedAmount, reference) => {
    if (!isPast(fecha)) return null;
    created.transfers += 1;
    return api('POST', '/transfers', { fecha, fromAccountId, toAccountId, sentAmount, receivedAmount, reference, status: 'posted' });
  };

  const groceryStores = ['Coto', 'Carrefour', 'Día', 'Jumbo', 'Changomás'];
  const restaurants = ['Parrilla La Cabrera', 'Pizzería Güerrín', 'Sushi Club', 'Bodegón Don Carlos', 'Cervecería Antares'];
  const deliveries = ['PedidosYa', 'Rappi'];

  for (const [index, month] of months.entries()) {
    const lastDay = daysInMonth(month);
    const inflation = 1 + index * 0.025; // prices drift up month by month

    // Utilities with variable amounts.
    await expense(dateIn(month, 7), 'Edenor', roundTo(between(28000, 46000) * inflation, 10), cat.Luz, bank.id, 'fijo');
    await expense(dateIn(month, 9), 'Metrogas', roundTo(between(14000, 32000) * inflation, 10), cat.Gas, bank.id, 'fijo');

    // Groceries: 6-8 trips spread over the month.
    const trips = 6 + Math.floor(random() * 3);
    for (let trip = 0; trip < trips; trip++) {
      const day = Math.min(lastDay, 2 + Math.floor((trip / trips) * (lastDay - 2)) + Math.floor(random() * 3));
      const store = pick(groceryStores);
      const category = random() < 0.75 ? cat['Almacén'] : cat['Verdulería'];
      const title = category === cat['Verdulería'] ? 'Verdulería del barrio' : store;
      const amount = roundTo(between(category === cat['Verdulería'] ? 9000 : 28000, category === cat['Verdulería'] ? 22000 : 92000) * inflation, 10);
      await expense(dateIn(month, day), title, amount, category, random() < 0.5 ? wallet.id : bank.id);
    }

    // Transport.
    for (let i = 0; i < 3; i++) {
      await expense(dateIn(month, 3 + i * 9), 'Carga SUBE', roundTo(between(10000, 15000) * inflation, 500), cat.SUBE, wallet.id);
    }
    await expense(dateIn(month, 14), 'YPF', roundTo(between(45000, 62000) * inflation, 10), cat.Combustible, bank.id);
    for (let i = 0; i < 3; i++) {
      const day = 4 + Math.floor(random() * (lastDay - 4));
      await expense(dateIn(month, day), random() < 0.5 ? 'Uber' : 'Cabify', roundTo(between(5500, 14000) * inflation, 10), cat['Apps de viaje'], wallet.id);
    }

    // Eating out, delivery and coffee.
    const dinners = 3 + Math.floor(random() * 3);
    for (let i = 0; i < dinners; i++) {
      const day = 2 + Math.floor(random() * (lastDay - 2));
      await expense(dateIn(month, day), pick(restaurants), roundTo(between(26000, 68000) * inflation, 100), cat.Restaurantes, random() < 0.6 ? bank.id : cash.id);
    }
    for (let i = 0; i < 4; i++) {
      const day = 1 + Math.floor(random() * lastDay);
      await expense(dateIn(month, day), pick(deliveries), roundTo(between(14000, 29000) * inflation, 10), cat.Delivery, wallet.id);
    }
    for (let i = 0; i < 5; i++) {
      const day = 1 + Math.floor(random() * lastDay);
      await expense(dateIn(month, day), 'Café de especialidad', roundTo(between(4200, 7800) * inflation, 100), cat['Café'], cash.id);
    }

    // Pharmacy, sometimes clothes.
    await expense(dateIn(month, 11 + Math.floor(random() * 10)), 'Farmacity', roundTo(between(9000, 26000) * inflation, 10), cat.Farmacia, wallet.id);
    if (index % 2 === 1) {
      await expense(dateIn(month, 18), pick(['Zara', 'Nike Unicenter', 'Kosiuko']), roundTo(between(70000, 160000) * inflation, 100), cat.Ropa, bank.id);
    }
    // October gets a bigger one-off: a weekend getaway.
    if (month.endsWith('-10')) {
      await expense(dateIn(month, 22), 'Escapada a Mar del Plata', 420000, cat.Salidas, bank.id, 'variable', { comments: 'Hotel y nafta para el fin de semana largo' });
    }

    // Side income in dollars every other month.
    if (index % 2 === 0) {
      await income(dateIn(month, 24), 'Proyecto freelance', roundTo(between(450, 900), 10), dollars.id, { clasificacion: 'B' });
    }
    // Year-end bonus (aguinaldo) in December and June-like months.
    if (month.endsWith('-12')) {
      await income(dateIn(month, 5), 'Aguinaldo', 1225000, bank.id, { clasificacion: 'A' });
    }

    // Transfers between own accounts.
    await transfer(dateIn(month, 2), bank.id, wallet.id, roundTo(430000 * inflation, 1000), undefined, 'Carga Mercado Pago');
    await transfer(dateIn(month, 6), bank.id, cash.id, roundTo(120000 * inflation, 1000), undefined, 'Extracción cajero');
    if (index > 0) {
      await transfer(dateIn(month, 26), bank.id, dollars.id, 435000, 300, 'Compra de dólares');
    }
  }

  // Refunds, each linked to a real expense category.
  const refunds = [
    { month: months[1], day: 16, titulo: 'Reintegro Mercado Pago', monto: 8500, categoryId: cat['Almacén'], accountId: wallet.id },
    { month: months[3], day: 21, titulo: 'Devolución de compra', monto: 64000, categoryId: cat.Ropa, accountId: bank.id },
    { month: months[5], day: 4, titulo: 'Reintegro prepaga', monto: 22000, categoryId: cat.Farmacia, accountId: bank.id }
  ];
  for (const refund of refunds) {
    const fecha = dateIn(refund.month, refund.day);
    if (!isPast(fecha)) continue;
    await api('POST', '/transactions', { tipo: 'refund', fecha, titulo: refund.titulo, monto: refund.monto, categoryId: refund.categoryId, accountId: refund.accountId });
    created.refunds += 1;
  }

  // Post every recurring occurrence that is already due.
  for (const month of months) {
    const movements = await api('GET', `/transactions?month=${month}`);
    for (const movement of movements) {
      if (!movement.isRecurringInstance || movement.occurrenceStatus === 'posted' || movement.occurrenceStatus === 'skipped') continue;
      if (!isPast(movement.fecha)) continue;
      await api('POST', `/transactions/${movement.originalId}/occurrences/${movement.fecha}/post`);
      created.occurrences += 1;
    }
  }

  // Monthly goals for every seeded month.
  await api('POST', '/goals', { tipo: 'ahorro_mensual', modo: 'monto_fijo', montoFijo: 400000, meses: months });
  await api('POST', '/goals', { tipo: 'gasto_categoria', modo: 'monto_fijo', montoFijo: 260000, categoryId: cat.Salidas, categoryName: 'Salidas', meses: months });
  await api('POST', '/goals', { tipo: 'gasto_general', modo: 'porcentaje_ingresos_dinamico', porcentaje: 85, meses: months });

  // Opening balances so every account shows a verified balance.
  const openings = [
    [bank, 1850000],
    [wallet, 95000],
    [cash, 40000],
    [dollars, 2400]
  ];
  for (const [account, openingBalance] of openings) {
    await api('POST', `/accounts/${account.id}/reconcile`, { openingBalance, openingDate, includedMovementIds: [] });
  }

  const balances = await api('GET', '/accounts');
  console.log(`Created ${created.transactions} transactions (${templates.length} recurring), ${created.refunds} refunds, ${created.transfers} transfers, posted ${created.occurrences} recurring occurrences, 3 goals.`);
  balances.forEach(account => console.log(`  ${account.nombre.padEnd(18)} ${account.currency} ${account.balance}`));
  console.log(`Done. Sign in at ${BASE_URL} with user "${DEMO_USER.nombre}" and password "${DEMO_USER.password}".`);
}

function addDays(date, days) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
