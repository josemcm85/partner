// Cálculos de dinero sin interfaz. Montos en céntimos enteros. Copian a src/db.js de Asistente2027; test/cruce.test.mjs comprueba que den lo mismo.
const SYM = { CRC: '₡', USD: '$' };
const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (minor, currency) => (minor < 0 ? '-' : '') + SYM[currency] + nf.format(Math.abs(minor) / 100);

// El teclado del iPhone escribe coma o punto según la región: tres dígitos tras el separador son miles; uno o dos, decimales.
// Devuelve céntimos, o null si no es un monto o es ambiguo.
export function parseAmount(text) {
  const clean = String(text ?? '').replace(/[₡$\s]/g, '');
  const m = clean.match(/^(\d+)(?:[.,](\d{1,2}))?$/) || clean.match(/^(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/) || clean.match(/^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/);
  if (!m) return null;
  const minor = Number(m[1].replace(/[.,]/g, '')) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(minor) ? minor : null;
}

// "505,25" o "505.25" -> 505.25; null si no es un tipo de cambio.
export function parseRate(text) {
  const clean = String(text ?? '').trim();
  return /^\d{1,6}([.,]\d{1,4})?$/.test(clean) && Number(clean.replace(',', '.')) > 0 ? Number(clean.replace(',', '.')) : null;
}

export function convert(minor, src, dst, rate) {
  if (src === dst) return minor;
  const r4 = Math.round(rate * 10000);
  return Math.round(src === 'USD' ? minor * r4 / 10000 : minor * 10000 / r4);
}

// ------------------------------------------------------------------ movimientos
export const NAMES = { expense: 'Gasto', deposit: 'Depósito', transfer: 'Transferencia', moveFunds: 'Traslado', assign: 'Asignación', release: 'Liberación',
  reconcile: 'Ajuste de saldo', loanPayment: 'Pago al préstamo', postPlan: 'Ingreso' };

// De dónde sale o a dónde va el dinero: { name, kind, account_id, fund_id?, currency, balance }.
export function places(data, now) {
  return data.accounts.flatMap((a) => [...a.funds.map((f) => ({ name: f.name, kind: f.kind, account_id: a.id, fund_id: f.id, currency: a.currency, balance: now.fund[f.id] })),
    { name: a.name, kind: 'cuenta', account_id: a.id, currency: a.currency, balance: now.account[a.id] }]);
}

// Datos que espera cada acción de src/partner.js. v = { date, amount, description, from, to, rate, pay }.
const ARGS = {
  expense: ({ from }) => (from.fund_id ? { fund_id: from.fund_id } : { account_id: from.account_id }),
  deposit: ({ to }) => ({ account_id: to.account_id, fund_id: to.fund_id }),
  transfer: ({ from, to, rate }) => ({ from_id: from.account_id, to_id: to.account_id, fund_id: from.fund_id, rate }),
  moveFunds: ({ from, to, rate }) => ({ from_fund: from.fund_id, to_fund: to.fund_id, rate }),
  assign: ({ to }) => ({ fund_id: to.fund_id }),
  release: ({ from, amount }) => ({ fund_id: from.fund_id, amount: -amount }),
  reconcile: ({ to, amount }) => ({ account_id: to.account_id, real_balance: amount, seen: to.balance }),
  loanPayment: ({ from, pay }) => ({ kind: pay, source: from.none ? 'none' : 'account', fund_id: from.fund_id }),
};
const needsFrom = new Set(['expense', 'transfer', 'moveFunds', 'release', 'loanPayment']);
const needsTo = new Set(['deposit', 'transfer', 'moveFunds', 'assign', 'reconcile']);

// Valida y arma el cambio: { name, arg, title }. Lanza el motivo si algo falta.
export function buildOp(kind, v, data) {
  const { date, amount, description, from, to } = v, fail = (text) => { throw new Error(text); };
  if (amount == null || amount < 0 || (amount === 0 && kind !== 'reconcile')) fail(kind === 'reconcile' ? 'Escribe el saldo real.' : 'Escribe un monto mayor que cero.');
  if (needsFrom.has(kind) && !from) fail('Elige de dónde sale el dinero.');
  if (needsTo.has(kind) && !to) fail(kind === 'reconcile' ? 'Elige la cuenta.' : 'Elige a dónde va el dinero.');
  if (kind === 'transfer' && from.account_id === to.account_id) fail('Elige una cuenta de destino distinta a la de origen.');
  if (kind === 'moveFunds' && from.fund_id === to.fund_id) fail('Elige un destino distinto al origen.');
  if (from && to && from.currency !== to.currency && !v.rate) fail('Escribe el tipo de cambio.');
  if (!date) fail('Elige una fecha.');
  if (kind === 'loanPayment' && date < data.prestamo.since) fail(`La deuda empieza el ${data.prestamo.since}: usa esa fecha o una posterior.`);
  if (kind === 'reconcile' && amount === to.balance) fail('El saldo ya coincide.');
  const arg = { date, amount, description: description || undefined, ...ARGS[kind](v) };
  if (kind === 'reconcile') { delete arg.amount; delete arg.description; }   // la descripción la pone el escritorio
  const where = from && to ? `${from.name} → ${to.name}` : (from || to).name;
  const currency = kind === 'loanPayment' ? data.prestamo.currency : (from || to).currency;
  return { name: kind === 'release' ? 'assign' : kind, arg: JSON.parse(JSON.stringify(arg)),   // quita lo indefinido
    title: [arg.description || NAMES[kind], where, money(amount, currency)].join(' · ') };
}

// ------------------------------------------------------------------ quincena e ingreso extra
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const OTHER = { USD: 'CRC', CRC: 'USD' };
const USES_FUND = new Set(['sobre', 'ahorro']);
export const accountNames = (data) => Object.fromEntries(data.accounts.map((a) => [a.id, a.name]));

// Pago ordinario del préstamo: sale solo la cuota; el sobrante queda en la cuenta.
const paid = (ln) => (ln.loan_kind === 'ordinario' && ln.loan_installment ? Math.min(ln.amount, ln.loan_installment) : ln.amount);
const active = (plan) => plan.lines.filter((ln) => ln.include && ln.amount > 0);
const total = (plan, currency) => active(plan).reduce((sum, ln) => sum + (ln.currency === currency ? ln.amount : 0), 0);

export const buildQuincena = (data, { date, gross, rate, period }) =>
  ({ kind: 'quincena', date, gross, currency: 'USD', rate, period, subtype: '', lines: structuredClone(data.quincena[period - 1]) });

// pct100: porcentaje por 100, como lo publica el escritorio.
export const buildExtra = (profile, { date, gross, currency, rate, subtype }) => ({ kind: 'extra', date, gross, currency, rate, period: null, subtype,
  lines: profile.lines.map(({ pct100, ...ln }) => ({ ...ln, amount: convert(Math.round(gross * pct100 / 10000), currency, ln.currency, rate) })) });

export function description(plan) {
  const month = `${MONTHS[Number(plan.date.slice(5, 7)) - 1]} ${plan.date.slice(0, 4)}`;
  return plan.kind === 'quincena' ? `Quincena ${plan.period} · ${month}` : `Ingreso extra (${plan.subtype}) · ${month}`;
}

export function remaining(plan) {
  const other = OTHER[plan.currency];
  return plan.gross - total(plan, plan.currency) - convert(total(plan, other), other, plan.currency, plan.rate);
}

export function planErrors(plan) {
  return plan.lines.filter((ln) => ln.include).flatMap((ln) => (ln.amount == null ? [`'${ln.label}': falta definir el monto.`]
    : ln.behavior === 'prestamo' && ln.amount === 0 ? [`'${ln.label}': el pago al préstamo no puede ser cero (exclúyalo).`] : []));
}

// Movimientos de cuentas que produce el plan: [cuenta, monto].
export function cashEffects(plan, hub) {
  const out = [[hub[plan.currency], plan.gross]], other = OTHER[plan.currency], otherTotal = total(plan, other);
  if (otherTotal > 0) out.push([hub[plan.currency], -convert(otherTotal, other, plan.currency, plan.rate)], [hub[other], otherTotal]);
  for (const ln of active(plan)) {
    if (ln.account_id !== hub[ln.currency]) out.push([hub[ln.currency], -ln.amount], [ln.account_id, ln.amount]);
    if (!USES_FUND.has(ln.behavior)) out.push([ln.account_id, -paid(ln)]);
  }
  return out;
}

// Pasos que hay que hacer en los bancos.
export function checklist(plan, hub, names) {
  const src = hub[plan.currency], other = OTHER[plan.currency], otherTotal = total(plan, other);
  const steps = [`Mover ${money(plan.gross, plan.currency)} recibidos a ${names[src]}.`];
  if (otherTotal > 0) steps.push(`Convertir ${money(convert(otherTotal, other, plan.currency, plan.rate), plan.currency)} → ${money(otherTotal, other)} hacia ${names[hub[other]]} (TC ${plan.rate}).`);
  for (const ln of active(plan)) {
    const amount = money(ln.amount, ln.currency), dest = names[ln.account_id];
    if (ln.account_id !== hub[ln.currency]) steps.push(`Transferir ${amount} de ${names[hub[ln.currency]]} a ${dest} (${ln.label}).`);
    if (ln.behavior === 'pago') steps.push(`Pagar/transferir ${amount} desde ${dest}: ${ln.label}.`);
    else if (ln.behavior === 'tarjeta') steps.push(`Pagar tarjeta ${amount} desde ${dest}.`);
    else if (ln.behavior === 'prestamo') {
      steps.push(`Realizar pago ${ln.loan_kind || 'ordinario'} de ${money(paid(ln), ln.currency)} al préstamo desde ${dest}.`);
      if (paid(ln) < ln.amount) steps.push(`Dejar ${money(ln.amount - paid(ln), ln.currency)} en ${dest} (disponible para un abono extraordinario).`);
    }
  }
  const rest = remaining(plan);
  if (rest > 0) steps.push(`Quedan ${money(rest, plan.currency)} sin asignar en ${names[src]}.`);
  return steps;
}

// ------------------------------------------------------------------ saldos
// Saldos de la foto con los cambios pendientes encima: account[id] y fund[id].
export function balances(data, ops) {
  const account = {}, fund = {}, accountOf = {}, currencyOf = {};
  for (const a of data.accounts) {
    account[a.id] = a.balance;
    currencyOf[a.id] = a.currency;
    for (const f of a.funds) { fund[f.id] = f.balance; accountOf[f.id] = a.id; }
  }
  // Un cambio puede apuntar a un sobre que el escritorio ya eliminó: se ignora.
  const add = (where, id, amount) => { if (id in where) where[id] += amount; };
  const both = (accountId, fundId, amount) => { add(account, accountId, amount); add(fund, fundId, amount); };
  const received = (arg, from, to) => (currencyOf[from] && currencyOf[to] ? convert(arg.amount, currencyOf[from], currencyOf[to], arg.rate) : 0);
  const apply = {
    expense: (a) => both(a.fund_id ? accountOf[a.fund_id] : a.account_id, a.fund_id, -a.amount),
    deposit: (a) => both(a.account_id, a.fund_id, a.amount),
    transfer: (a) => { both(a.from_id, a.fund_id, -a.amount); add(account, a.to_id, received(a, a.from_id, a.to_id)); },
    moveFunds: (a) => {
      const from = accountOf[a.from_fund], to = accountOf[a.to_fund], amount = received(a, from, to);
      add(fund, a.from_fund, -a.amount);
      add(fund, a.to_fund, amount);
      if (from !== to) { add(account, from, -a.amount); add(account, to, amount); }
    },
    assign: (a) => add(fund, a.fund_id, a.amount),
    reconcile: (a) => { if (a.account_id in account) account[a.account_id] = a.real_balance; },
    loanPayment: (a) => { if (a.source !== 'none' && data.prestamo) both(data.prestamo.account_id, a.fund_id, -a.amount); },
    postPlan: (plan) => {
      if (!data.hubs) return;
      for (const [id, amount] of cashEffects(plan, data.hubs)) add(account, id, amount);
      for (const ln of active(plan)) if (USES_FUND.has(ln.behavior)) add(fund, ln.fund_id, ln.amount);
    },
  };
  for (const op of ops) if (!op.motivo) apply[op.name](op.arg);   // con motivo: rechazado por el escritorio
  return { account, fund };
}
