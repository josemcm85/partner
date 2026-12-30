// Partner para iPhone. Dibuja la foto que calcula el escritorio y guarda los cambios en una cola.
// Sin conexión configurada muestra datos inventados y no envía nada.
import * as calc from './calc.js';
import { ask, merge, outgoing, parseConfig } from './buzon.js';
import demo from './demo.js';

const { balances, money, parseAmount } = calc;
// Con prefijo: la dirección se comparte con otras páginas de la misma cuenta.
const stored = (key, fallback) => JSON.parse(localStorage.getItem(`partner.${key}`)) ?? fallback;
const store = (key, value) => localStorage.setItem(`partner.${key}`, JSON.stringify(value));
const forget = (...keys) => keys.forEach((key) => localStorage.removeItem(`partner.${key}`));
const $ = (id) => document.getElementById(id);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

// Crea un elemento. Los textos entran como texto, nunca como HTML.
function h(tag, props, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.flat().filter((x) => x != null && x !== false));
  return el;
}
function svg(tag, attrs, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}
const icon = (d) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'icono' }, svg('path', { d }));

// ------------------------------------------------------------------ cola
let data = stored('foto', demo);
let ops = stored('ops', []);
function save(next) {
  store('ops', next);   // si falla, la cola en memoria no cambia
  ops = next;
}
// n: orden en que el escritorio aplicará los cambios.
function push(name, arg, title) {
  const n = Math.max(Math.floor(Date.now() / 1000), (ops.at(-1)?.n ?? 0) + 1);
  save([...ops, { id: crypto.randomUUID().replaceAll('-', '').toUpperCase(), n, name, arg, title, demo: data.demo }]);
  sync();
}
function remove(op) {
  if (op.sent && !op.motivo) {   // también hay que retirarlo del buzón
    cancel = { ...cancel, [op.id]: op.title };
    store('borrar', cancel);
  }
  save(ops.filter((x) => x.id !== op.id));
  sync();
}

// Ingreso a medio llenar: se guarda en cada cambio, porque iOS puede cerrar la app mientras consultas el banco.
let plan = stored('plan', null);
function savePlan(next) {
  if (next) store('plan', next);
  else forget('plan');
  plan = next;
}

// ------------------------------------------------------------------ sincronizar
let config = stored('conexion', null), cancel = stored('borrar', {});
let status = '', running = null, again = false;

async function exchange(connection) {
  save(ops.map((op) => (op.motivo || op.demo ? op : { ...op, sent: true })));   // se marca antes: si se corta la respuesta, pudo haber llegado
  const sent = outgoing(ops, cancel), answer = await ask(connection, sent);
  const next = merge(ops, cancel, sent, answer);   // ops y cancel de este momento, no los de antes de esperar
  if (next.foto) {
    if (data.demo) savePlan(null);   // lo de prueba no pasa a los datos reales
    store('foto', next.foto);
    data = next.foto;
  }
  store('borrar', cancel = next.cancel);
  save(next.ops);
  status = next.foto ? '' : 'Conectado. El escritorio aún no ha publicado datos.';
  if (next.late.length) alert(`El escritorio ya había recibido esto que eliminaste:\n\n${next.late.join('\n')}\n\nSi no debe quedar, elimínalo en Asistente2027.`);
}

// Una vuelta a la vez; lo que se registre mientras tanto sale en la siguiente.
function sync() {
  if (!config) return;
  if (running) { again = true; return; }
  status = 'Sincronizando…';
  paintStatus();
  running = exchange(config).catch((e) => { status = `${e.message}. Tus cambios siguen guardados en el iPhone.`; }).finally(() => {
    running = null;
    if (plan && location.hash === '#plan') paintStatus(); else render();   // en el plan se está escribiendo: no se redibuja
    if (again) { again = false; sync(); }
  });
}
function paintStatus() { $('estado').textContent = status; }

// ------------------------------------------------------------------ bloques: { title, cards | rows | chart | text }
const bar = (ratio, label) => ratio != null && h('progress', { value: Math.min(1, Math.max(0, ratio)), ariaLabel: label });
const card = (x) => h('div', { className: 'tarjeta' }, h('p', { className: 'nota' }, x.title),
  h('p', { className: x.value.startsWith('-') ? 'cifra negativo' : 'cifra' }, x.value), bar(x.ratio, x.title), x.note && h('p', { className: 'nota' }, x.note));
const row = (x) => h('li', {}, h('div', { className: 'fila' }, h('span', {}, x.title), h('span', { className: 'valor' }, x.value)),
  bar(x.ratio, x.title), x.note && h('p', { className: 'nota' }, x.note), x.action);

function chart(c, title) {
  const W = 320, H = 140, y = (v) => (c.hi - v) / (c.hi - c.lo) * H;
  const longest = Math.max(2, ...c.series.map((s) => s.points.length));
  const shapes = c.bars
    ? c.series[0].points.map((v, i, all) => { const step = W / all.length; return svg('rect', { x: (i + 0.15) * step, width: step * 0.7, y: y(v), height: H - y(v), rx: 2 }); })
    : c.series.map((s, i) => svg('polyline', { class: `serie${i % 2}`, points: s.points.map((v, k) => `${k / (longest - 1) * W},${y(v)}`).join(' ') }));
  return h('figure', { className: 'tarjeta' },
    h('p', { className: 'nota' }, c.top),
    svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'grafico', role: 'img', 'aria-label': `${title}, de ${c.from} a ${c.to}, entre ${c.bottom} y ${c.top}` }, ...shapes),
    h('p', { className: 'nota extremos' }, h('span', {}, c.from), h('span', {}, c.to)),
    !c.bars && h('figcaption', { className: 'nota' }, c.series.map((s, i) => h('span', { className: `leyenda serie${i % 2}` }, s.name))));
}

const block = (b) => h('section', {}, h('h2', {}, b.title),
  b.cards && h('div', { className: 'tarjetas' }, b.cards.map(card)),
  b.rows && h('ul', { className: 'lista' }, b.rows.map(row)),
  b.chart && chart(b.chart, b.title),
  b.text && b.text.map((t) => h('p', { className: 'tarjeta' }, t)));
const blocksOf = (title) => (data.secciones?.find((s) => s.title === title)?.blocks ?? []).map(block);

// ------------------------------------------------------------------ vistas
const mark = (note, now, before) => (now === before ? note : ['Pendiente', note].filter(Boolean).join(' · '));

function accounts(now) {
  return data.accounts.map((a) => {
    const free = a.funds.reduce((left, f) => left - now.fund[f.id], now.account[a.id]);
    return { title: a.name, value: money(now.account[a.id], a.currency), note: mark(a.funds.length ? `Sin asignar ${money(free, a.currency)}` : '', now.account[a.id], a.balance) };
  });
}
function funds(now, kind) {
  return data.accounts.flatMap((a) => a.funds.filter((f) => f.kind === kind).map((f) => {
    const amount = now.fund[f.id], ratio = f.goal > 0 ? amount / f.goal : undefined;
    return { title: f.name, value: money(amount, a.currency), ratio, note: mark(ratio === undefined ? '' : `${Math.floor(ratio * 100)}% de ${money(f.goal, a.currency)}`, amount, f.balance) };
  }));
}

function inicio() {
  const rejected = ops.filter((op) => op.motivo).length, waiting = ops.length - rejected, count = (n, word) => `${n} ${n === 1 ? `cambio ${word}` : `cambios ${word}s`}`;
  return [
    plan && h('a', { className: 'tarjeta enlace', href: '#plan' }, `${calc.description(plan)}: sin terminar. Continuar.`),
    rejected > 0 && h('a', { className: 'tarjeta enlace negativo', href: '#movimientos' }, `${count(rejected, 'rechazado')} por el escritorio. Revisar.`),
    waiting > 0 && h('a', { className: 'tarjeta enlace', href: '#movimientos' }, `${count(waiting, 'pendiente')}. El resumen se actualizará cuando el escritorio los aplique.`),
    h('div', { className: 'resumen' }, blocksOf('Inicio')),
    block({ title: 'Cuentas', rows: accounts(balances(data, ops)) }),
  ];
}
function dinero() {
  const now = balances(data, ops);
  return [block({ title: 'Cuentas', rows: accounts(now) }), block({ title: 'Sobres de gasto', rows: funds(now, 'sobre') }), block({ title: 'Ahorros y metas', rows: funds(now, 'ahorro') })];
}
function movimientos() {
  const button = ({ id, title }) => h('button', { className: 'peligro', ariaLabel: `Eliminar ${title}`, onclick: () => {
    if (!confirm(`¿Eliminar este cambio?\n\n${title}`)) return;
    const op = ops.find((x) => x.id === id);   // pudo aplicarse o enviarse mientras se confirmaba
    if (op) remove(op);
    render();
  } }, 'Eliminar');
  return [
    ops.length > 0 && block({ title: 'Pendientes', rows: ops.toReversed().map((op) => {
      const parts = op.title.split(' · '), value = parts.pop(), where = parts.pop(), { date } = op.arg;
      const kind = op.name === 'assign' && op.arg.amount < 0 ? 'release' : op.name;
      return { title: `${date.slice(8)}/${date.slice(5, 7)}  ${parts.join(' · ')}`, value: ['expense', 'loanPayment'].includes(kind) ? `-${value}` : value,
        note: [parts[0] !== calc.NAMES[kind] && calc.NAMES[kind], where, op.motivo ? 'rechazado' : op.got ? 'enviado, espera al escritorio' : 'sin enviar'].filter(Boolean).join(' · '),
        action: h('div', {}, op.motivo && h('p', { className: 'negativo' }, op.motivo), op.name === 'postPlan' && data.hubs && h('details', {}, h('summary', {}, 'Pasos en el banco'), steps(op.arg)), button(op)) };
    }) }),
    blocksOf('Movimientos'),
  ];
}
const others = () => (data.secciones ?? []).map((s) => s.title).filter((t) => !['Inicio', 'Movimientos'].includes(t));
const mas = () => {
  const link = (text, href) => h('li', {}, h('a', { className: 'fila', href }, text, h('span', { className: 'flecha', ariaHidden: 'true' }, '›')));
  return [h('ul', { className: 'lista' }, others().map((t) => link(t, `#${encodeURIComponent(t)}`))), h('ul', { className: 'lista aparte' }, link('Conexión', '#conexion'))];
};

function connection() {
  if (config) return [
    h('p', { className: 'tarjeta aparte' }, 'Conectado a tu buzón de Google. Los cambios se envían al registrarlos y al abrir la app.'),
    h('button', { className: 'boton ancho', onclick: sync }, 'Sincronizar ahora'),
    h('button', { className: 'peligro', onclick: () => {
      const left = ops.filter((op) => !op.got && !op.motivo).length;
      if (!confirm(`¿Desconectar?\n\nSe borran de este iPhone la clave y los datos.${left ? ` Se perderían ${left} cambio(s) sin enviar.` : ''}`)) return;
      forget('ops', 'plan', 'foto', 'borrar', 'conexion');
      location.reload();
    } }, 'Desconectar')];
  const code = h('textarea', { rows: 5, ariaLabel: 'Código de conexión', placeholder: 'Pega aquí el código', autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
  const error = h('p', { className: 'negativo', role: 'alert' });
  const go = h('button', { className: 'boton ancho', onclick: async () => {
    error.textContent = '';
    go.disabled = true;
    try {
      const next = parseConfig(code.value);
      await exchange(next);   // se guarda solo si el buzón la acepta
      store('conexion', next);
      config = next;
      location.hash = 'inicio';
    } catch (e) { error.textContent = `${e.message}.`.replace('..', '.'); } finally { go.disabled = false; }
  } }, 'Conectar');
  return [h('p', { className: 'aparte' }, 'Pega el contenido de partner_iphone.json. Contiene tu clave: no lo compartas.'), code, error, go];
}

const TABS = [
  ['inicio', 'Inicio', inicio, 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'],
  ['dinero', 'Dinero', dinero, 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4zM4 7V5h12v2M16 13.5h.01'],
  null,   // el botón de gasto
  ['movimientos', 'Movimientos', movimientos, 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01'],
  ['mas', 'Más', mas, 'M5 12h.01M12 12h.01M19 12h.01'],
];

function render() {
  const route = decodeURIComponent(location.hash.slice(1)), tab = TABS.find((t) => t?.[0] === route), section = others().includes(route);
  const inner = route === 'conexion' ? ['mas', 'Conexión', connection, ['mas', 'Más']] : plan && { plan: ['', calc.description(plan), planView, ['inicio', 'Inicio']], pasos: ['', 'Revisar', stepsView, ['plan', 'Volver al plan']] }[route];
  const [id, title, view, up] = tab ? tab.slice(0, 3) : section ? ['mas', route, () => blocksOf(route), ['mas', 'Más']] : inner || TABS[0].slice(0, 3);
  document.title = `${title} · Partner`;
  $('vista').replaceChildren(
    ...[up && h('a', { className: 'volver', href: `#${up[0]}` }, `‹ ${up[1]}`), h('h1', {}, title), h('p', { className: 'nota origen' }, data.demo ? 'Prueba con datos inventados' : `Datos del ${data.fecha}`), h('p', { id: 'estado', className: 'nota', role: 'status' }, status), view()].flat(3).filter(Boolean));
  $('barra').replaceChildren(...TABS.map((t) => {
    if (!t) return h('button', { className: 'nuevo', ariaLabel: 'Registrar', onclick: openForm }, icon('M12 5v14M5 12h14'));
    const a = h('a', { href: `#${t[0]}` }, icon(t[3]), t[1]);
    if (t[0] === id) a.setAttribute('aria-current', 'page');
    return a;
  }));
}

// ------------------------------------------------------------------ registrar
const ANY = ['sobre', 'ahorro', 'cuenta'], FUNDS = ['sobre', 'ahorro'], ACCOUNTS = ['cuenta'];
// Campos de cada tipo. from y to: qué se puede elegir; con texto propio, [opciones, texto].
const KINDS = {
  expense: { name: 'Gasto', from: [ANY, 'Sale de'], description: true },
  deposit: { name: 'Depósito', to: [ANY, 'Entra a'], description: true },
  transfer: { name: 'Transferir entre cuentas', from: [ANY, 'Sale de'], to: [ACCOUNTS, 'Llega a'], description: true },
  moveFunds: { name: 'Mover entre sobres o ahorros', from: [FUNDS, 'Sale de'], to: [FUNDS, 'Llega a'], description: true },
  assign: { name: 'Asignar a un sobre o ahorro', to: [FUNDS, 'Asignar a'], description: true },
  release: { name: 'Liberar de un sobre o ahorro', from: [FUNDS, 'Liberar de'], description: true },
  reconcile: { name: 'Ajustar saldo de una cuenta', to: [ACCOUNTS, 'Cuenta'], amount: 'Saldo real del banco' },
  loanPayment: { name: 'Pago al préstamo', from: [ANY, 'Sale de'], description: true, off: () => !data.prestamo && 'No hay préstamo registrado.' },
  quincena: { name: 'Quincena', plan: true, period: true, rate: true, amount: 'Monto recibido', off: () => !data.quincena && `No se puede armar la quincena: ${data.quincena_error}` },
  extra: { name: 'Ingreso extra', plan: true, subtype: true, profile: true, currency: true, rate: true, amount: 'Monto recibido',
    off: () => !(data.hubs && data.extra?.profiles.length) && 'Faltan los perfiles de ingreso extra.' },
};
const GROUPS = { sobre: 'Sobres de gasto', ahorro: 'Ahorros', cuenta: 'Cuentas' };
const form = $('hoja').querySelector('form'), field = form.elements;
const choices = { from: [], to: [] };   // lo que ofrece cada selector, en orden

const fill = (el, items) => el.replaceChildren(...items.map(([value, text]) => h('option', { value }, text)));
fill(field.kind, Object.entries(KINDS).map(([k, x]) => [k, x.name]));

function fillPlaces(name, kinds, kind, all) {
  let list = all.filter((x) => kinds.includes(x.kind));
  if (kind === 'loanPayment') list = [...list.filter((x) => x.account_id === data.prestamo?.account_id), { name: 'No descontar de la app', kind: 'cuenta', none: true }];
  choices[name] = list;
  field[name].replaceChildren(h('option', { value: '' }, 'Elegir'), ...kinds.filter((k) => list.some((x) => x.kind === k)).map((k) => h('optgroup', { label: GROUPS[k] },
    list.filter((x) => x.kind === k).map((x) => h('option', { value: list.indexOf(x) }, x.none ? x.name : `${x.name} · ${money(x.balance, x.currency)}`)))));
}

let suggested = null;
function setKind(kind) {
  const k = KINDS[kind], all = calc.places(data, balances(data, ops));
  for (const name of ['from', 'to']) {
    if (!k[name]) { choices[name] = []; field[name].value = ''; continue; }
    fillPlaces(name, k[name][0], kind, all);
    form.querySelector(`[data-campo=${name}] span`).textContent = k[name][1];
  }
  $('monto-texto').textContent = k.amount || 'Monto';
  $('guardar').textContent = k.plan ? 'Continuar' : 'Guardar';
  if (field.amount.value === suggested) field.amount.value = '';   // la cuota sugerida no pasa a otro tipo
  if (kind === 'loanPayment' && data.prestamo && !field.amount.value) field.amount.value = suggested = (Math.min(data.prestamo.installment, data.prestamo.balance) / 100).toFixed(2);
  if (kind === 'extra') setSubtype();
  refresh();
}
function setSubtype() {
  const hint = data.extra?.subtypes.find((x) => x.name === field.subtype.value);
  if (hint?.profile_id) field.profile.value = hint.profile_id;
  if (hint?.currency) field.currency.value = hint.currency;
}

function values() {
  const kind = field.kind.value, from = choices.from[field.from.value], to = choices.to[field.to.value];
  return { kind, from, to, date: field.date.value, amount: parseAmount(field.amount.value), rate: calc.parseRate(field.rate.value), description: field.description.value.trim(),
    pay: data.prestamo?.interest ? field.pay.value : 'ordinario', period: Number(field.period.value), currency: kind === 'quincena' ? 'USD' : field.currency.value };
}

// Muestra solo los campos que aplican, cómo se entendió el monto y cómo quedan los saldos: así se nota un error antes de guardar.
function refresh() {
  const v = values(), k = KINDS[v.kind], { from, to, amount } = v, mixed = from && to && from.currency !== to.currency;
  const shown = { ...k, date: true, rate: k.rate || mixed, pay: v.kind === 'loanPayment' && data.prestamo?.interest };
  for (const el of form.querySelectorAll('[data-campo]')) el.hidden = !shown[el.dataset.campo];
  const currency = k.plan ? v.currency : v.kind === 'loanPayment' ? data.prestamo?.currency : (from || to)?.currency;
  const say = [];
  let left;
  if (k.off?.()) say.push(k.off());
  else if (field.amount.value && amount === null) say.push('No se entiende el monto');
  else if (v.kind === 'reconcile') { if (to) say.push(`En la app: ${money(to.balance, to.currency)}`, amount !== null && `ajuste ${money(amount - to.balance, to.currency)}`); }
  else {
    if (amount && currency) say.push(money(amount, currency));
    if (from?.balance != null) { left = from.balance - (amount ?? 0); say.push(amount ? `quedarán ${money(left, from.currency)}` : `Disponible ${money(from.balance, from.currency)}`); }
    if (to && amount && (!mixed || v.rate)) {
      const received = calc.convert(amount, currency, to.currency, v.rate);
      say.push(`${mixed ? `llegan ${money(received, to.currency)}, ` : ''}${to.name} tendrá ${money(to.balance + received, to.currency)}`);
    }
    const hint = v.kind === 'extra' && !amount && data.extra?.subtypes.find((x) => x.name === field.subtype.value);
    if (hint?.amount) say.push(`Estimado ≈ ${money(hint.amount, hint.currency)}`);
  }
  $('previa').textContent = say.filter(Boolean).join(' · ');
  $('previa').classList.toggle('negativo', left < 0);
}

function openForm() {
  fill(field.subtype, (data.extra?.subtypes ?? []).map((x) => [x.name, x.name]));
  fill(field.profile, (data.extra?.profiles ?? []).map((x) => [x.id, x.name]));
  form.reset();
  field.date.value = today();
  field.rate.value = data.rate ?? '';
  const day = new Date().getDate();
  field.period.value = day > 5 && day <= 21 ? 1 : 2;   // shortcut: supone pagos el 14 y 29, enviar periodFor en la foto si cambian
  $('error').textContent = '';
  setKind('expense');
  $('hoja').showModal();
}

form.addEventListener('input', (e) => {
  $('error').textContent = '';
  if (e.target === field.kind) setKind(field.kind.value);
  else { if (e.target === field.subtype) setSubtype(); refresh(); }
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = values(), k = KINDS[v.kind];
  try {
    if (k.off?.()) throw new Error(k.off());
    if (k.plan) {
      startPlan(v);
      $('hoja').close();
      if (location.hash === '#plan') render(); else location.hash = 'plan';
      return;
    }
    const op = calc.buildOp(v.kind, v, data);
    push(op.name, op.arg, op.title);
  } catch (err) {
    $('error').textContent = err.name === 'QuotaExceededError' ? 'No se pudo guardar en el iPhone. No quedó registrado.' : err.message;
    return;
  }
  $('hoja').close();
  render();
  toast('Guardado');
});
$('cancelar').addEventListener('click', () => $('hoja').close());

// ------------------------------------------------------------------ quincena e ingreso extra
const repeated = (p) => p.kind === 'quincena' && ops.some((op) => op.name === 'postPlan' && calc.description(op.arg) === calc.description(p));

function startPlan(v) {
  if (!v.amount) throw new Error('Escribe el monto recibido.');
  if (!v.rate) throw new Error('Escribe el tipo de cambio.');
  if (!v.date) throw new Error('Elige una fecha.');
  const input = { date: v.date, gross: v.amount, rate: v.rate, period: v.period, currency: v.currency, subtype: field.subtype.value };
  const next = v.kind === 'quincena' ? calc.buildQuincena(data, input) : calc.buildExtra(data.extra.profiles.find((p) => String(p.id) === field.profile.value), input);
  if (repeated(next)) throw new Error('Esa quincena ya está en los cambios pendientes.');
  if (plan && !confirm(`¿Descartar lo que llevas en ${calc.description(plan)}?`)) throw new Error('Tienes un ingreso sin terminar. Lo encuentras en Inicio.');
  savePlan(next);
}

const steps = (p) => h('ol', { className: 'pasos' }, calc.checklist(p, data.hubs, calc.accountNames(data)).map((s) => h('li', {}, s)));

function planView() {
  const rest = h('p', { className: 'cifra' }), label = h('p', { className: 'nota' });
  const update = () => {
    const left = calc.remaining(plan);
    label.textContent = left < 0 ? 'Te pasaste por' : 'Queda sin asignar';
    rest.textContent = money(Math.abs(left), plan.currency);
    rest.classList.toggle('negativo', left < 0);
  };
  const line = (ln) => {
    const plain = () => (ln.amount == null ? '' : money(ln.amount, ln.currency).replace(/[₡$]/, ''));
    const input = h('input', { value: plain(), inputMode: 'decimal', autocomplete: 'off', placeholder: 'Falta', ariaLabel: `Monto de ${ln.label}`, disabled: !ln.include, onfocus: (e) => e.target.select() });
    const check = h('input', { type: 'checkbox', checked: ln.include, ariaLabel: `Incluir ${ln.label}` });
    input.addEventListener('input', () => {   // un monto que no se entiende queda como faltante: no se puede registrar
      ln.amount = parseAmount(input.value);
      input.setAttribute('aria-invalid', input.value !== '' && ln.amount === null);
      savePlan(plan);
      update();
    });
    input.addEventListener('blur', () => { if (ln.amount !== null) input.value = plain(); });
    check.addEventListener('change', () => { ln.include = check.checked; input.disabled = !ln.include; savePlan(plan); update(); });
    return h('li', { className: 'linea' }, h('label', {}, check, ln.label), h('span', { className: 'nota' }, ln.currency === 'USD' ? '$' : '₡'), input);
  };
  update();
  return [
    h('div', { className: 'tarjeta restante' }, h('div', {}, label, rest), h('a', { className: 'boton', href: '#pasos' }, 'Revisar')),
    h('p', { className: 'nota recibido' }, `Recibido ${money(plan.gross, plan.currency)} · tipo de cambio ${plan.rate} · fecha ${plan.date.split('-').reverse().join('/')}`),
    h('ul', { className: 'lista' }, plan.lines.map(line)),
    h('button', { className: 'peligro', onclick: () => {
      if (!confirm('¿Descartar este ingreso?')) return;
      savePlan(null);
      location.hash = 'inicio';
    } }, 'Descartar'),
  ];
}

function stepsView() {
  const errors = [...calc.planErrors(plan), ...(repeated(plan) ? ['Esa quincena ya está en los cambios pendientes.'] : [])], left = calc.remaining(plan);
  if (errors.length) return [h('section', { className: 'tarjeta aviso' }, h('h2', {}, 'Falta corregir'), h('ul', {}, errors.map((t) => h('li', {}, t)))), h('a', { className: 'boton ancho', href: '#plan' }, 'Volver al plan')];
  return [
    left < 0 && h('p', { className: 'tarjeta aviso negativo' }, `Distribuyes más de lo recibido. Faltan ${money(-left, plan.currency)}.`),
    h('section', {}, h('h2', {}, 'Pasos en el banco'), h('div', { className: 'tarjeta' }, steps(plan))),
    h('button', { className: 'boton ancho', onclick: () => {
      if (!plan) return;   // segundo toque
      try { push('postPlan', plan, `${calc.description(plan)} · ${money(plan.gross, plan.currency)}`); }
      catch { return toast('No se pudo guardar en el iPhone'); }
      savePlan(null);
      location.hash = 'movimientos';
      toast('Ingreso guardado');
    } }, 'Registrar'),
  ];
}

let timer;
function toast(text) {
  $('aviso').textContent = text;
  $('aviso').classList.add('visible');
  clearTimeout(timer);
  timer = setTimeout(() => $('aviso').classList.remove('visible'), 2200);
}

addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
render();
navigator.storage?.persist?.();   // pide a iOS no borrar lo guardado
if (location.protocol === 'https:') navigator.serviceWorker?.register('sw.js');
sync();
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
