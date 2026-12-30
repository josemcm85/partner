// DATOS INVENTADOS. Tienen la forma de la foto que publica el escritorio (src/partner.js). Montos en céntimos.
const c = (title, value, note, ratio) => ({ title, value, note, ratio });

const line = (label, currency, amount, behavior, account_id, extra) => ({ label, currency, amount, behavior, account_id, include: true, ...extra });
const quincena = (loan_kind) => [
  line('Comida', 'CRC', 12000000, 'sobre', 2, { fund_id: 1 }),
  line('Gasolina', 'CRC', 4000000, 'sobre', 2, { fund_id: 2 }),
  line('Salidas', 'CRC', 3500000, 'sobre', 2, { fund_id: 3 }),
  line('Farmacia', 'CRC', 1500000, 'sobre', 2, { fund_id: 4 }),
  line('Regalos', 'CRC', 1000000, 'sobre', 2, { fund_id: 5 }),
  line('Electricidad', 'CRC', null, 'pago', 3),
  line('Agua', 'CRC', null, 'pago', 3),
  line('Internet', 'CRC', 2550000, 'pago', 3),
  line('Teléfono', 'CRC', 1290000, 'pago', 3),
  line('Gimnasio', 'CRC', 2200000, 'pago', 2),
  line('Seguro', 'CRC', 3175050, 'pago', 3),
  line('Tarjeta colones', 'CRC', null, 'tarjeta', 2),
  line('Tarjeta dólares', 'USD', 4500, 'tarjeta', 1),
  line('Emergencias', 'USD', 10000, 'ahorro', 4, { fund_id: 6 }),
  line('Vacaciones', 'USD', 7500, 'ahorro', 4, { fund_id: 7 }),
  line('Marchamo', 'CRC', 2500000, 'ahorro', 3, { fund_id: 8 }),
  line('Educación', 'USD', 5000, 'ahorro', 4, { fund_id: 9 }),
  line('Préstamo', 'USD', 20000, 'prestamo', 1, { loan_id: 1, loan_kind, loan_installment: 15000 }),
];

export default {
  demo: true,
  rate: 500,
  hubs: { USD: 1, CRC: 2 },
  quincena: [quincena('extraordinario'), quincena('ordinario')],
  prestamo: { name: 'Préstamo', account_id: 1, currency: 'USD', installment: 15000, balance: 200000, since: '2026-07-01', interest: false },
  extra: {
    subtypes: [{ name: 'Bono', profile_id: 1, currency: 'USD', amount: 100000 }, { name: 'Otro', profile_id: 1 }],
    profiles: [{ id: 1, name: 'Mitad y mitad', lines: [line('Emergencias', 'USD', undefined, 'ahorro', 4, { fund_id: 6, pct100: 5000 }), line('Marchamo', 'CRC', undefined, 'ahorro', 3, { fund_id: 8, pct100: 5000 })] },
      { id: 2, name: 'Todo a vacaciones', lines: [line('Vacaciones', 'USD', undefined, 'ahorro', 4, { fund_id: 7, pct100: 10000 })] }],
  },
  accounts: [
    { id: 1, name: 'Banco Uno dólares', currency: 'USD', balance: 32050, funds: [] },
    { id: 2, name: 'Banco Uno colones', currency: 'CRC', balance: 18540000, funds: [
      { id: 1, name: 'Comida', kind: 'sobre', balance: 8325000 },
      { id: 2, name: 'Gasolina', kind: 'sobre', balance: 2150000 },
      { id: 3, name: 'Salidas', kind: 'sobre', balance: 1800000 },
      { id: 4, name: 'Farmacia', kind: 'sobre', balance: 950000 },
      { id: 5, name: 'Regalos', kind: 'sobre', balance: 2000000 }] },
    { id: 3, name: 'Banco Dos colones', currency: 'CRC', balance: 9600000, funds: [
      { id: 8, name: 'Marchamo', kind: 'ahorro', balance: 7500000, goal: 15000000 }] },
    { id: 4, name: 'Banco Dos ahorro', currency: 'USD', balance: 245000, funds: [
      { id: 6, name: 'Emergencias', kind: 'ahorro', balance: 150000, goal: 500000 },
      { id: 7, name: 'Vacaciones', kind: 'ahorro', balance: 60000, goal: 75000 },
      { id: 9, name: 'Educación', kind: 'ahorro', balance: 35000 }] },
  ],
  secciones: [
    { title: 'Inicio', blocks: [{ title: 'Próxima quincena el 13/01, en 14 día(s)', cards: [
      c('Para gastar por día', '₡10,875', '₡152,250 hasta el 13/01'),
      c('Tarjeta este mes', '₡100,000', '-8% vs. lo usual a esta fecha'),
      c('Ahorrado', '₡1,300,000', '₡75,000 + $2,450.00'),
      c('Patrimonio neto', '₡666,650', '+₡85,000 vs. Nov 2026')] }] },
    { title: 'Movimientos', blocks: [{ title: 'Últimos 100', rows: [
      c('29/12  Supermercado', '-₡18,450.00', 'Gasto · Banco Uno colones · Comida'),
      c('28/12  Gasolina', '-₡15,000.00', 'Gasto · Banco Uno colones · Gasolina'),
      c('27/12  Cine con amigos y cena en el centro', '-₡12,300.00', 'Gasto · Banco Uno colones · Salidas'),
      c('26/12  Farmacia', '-₡6,800.00', 'Gasto · Banco Uno colones · Farmacia'),
      c('22/12  Cambio a colones', '-$200.00', 'Transferencia · Banco Uno dólares · Banco Uno colones ₡100,000.00'),
      c('15/12  Quincena 1 · Dic 2026', '$1,000.00', 'Quincena · Banco Uno dólares')] }] },
    { title: 'Tarjeta', blocks: [
      { title: 'Dic 2026', cards: [c('Compras del mes', '₡100,000.00', '+ $25.99'), c('Consumos', '9')] },
      { title: 'Por categoría, Dic 2026', rows: [c('Comida', '₡60,000.00', undefined, 0.6), c('Salud', '₡25,000.00', undefined, 0.25), c('Suscripciones', '₡15,000.00 · $25.99', undefined, 0.15)] }] },
    { title: 'Préstamo', blocks: [
      { title: 'Préstamo', cards: [c('Te falta pagar', '$2,000.00', 'De $9,000.00'), c('Ya pagaste', '$7,000.00', undefined, 7 / 9),
        c('Este mes', '$150.00', 'Cuota $150.00 por mes'), c('Terminas en', 'Feb 2028', '14 meses solo con la cuota')] },
      { title: 'Saldo mes a mes', chart: { lo: 0, hi: 900000, from: 'Jul 2026', to: 'Dic 2026', top: '$9,000.00', bottom: '$0.00', series: [
        { name: 'Con lo que has pagado', points: [900000, 700000, 600000, 400000, 300000, 200000] },
        { name: 'Sin ningún abono', points: [900000, 850000, 800000, 750000, 700000, 650000] }] } },
      { title: 'Pagos realizados', rows: [c('15/12/2026  ordinario', '$150.00', 'Saldo después $2,000.00'), c('30/11/2026  extraordinario', '$850.00', 'Saldo después $2,150.00')] }] },
    { title: 'Ingresos', blocks: [
      { title: 'Programados', rows: [c('Bono anual', '≈ $1,000.00', 'Bono · anual · próximo 15/03/2027')] },
      { title: 'Últimos ingresos', rows: [c('15/12  Quincena 1 · Dic 2026', '$1,000.00', 'Tipo de cambio 500')] }] },
    { title: 'Plantilla', blocks: [
      { title: 'Totales', cards: [c('1ra quincena', '₡337,150.50', '+ $470.00 · 3 variable(s)'), c('2da quincena', '₡337,150.50', '+ $470.00 · 3 variable(s)')] },
      { title: 'Ítems de la quincena', rows: [c('Comida', '₡120,000.00', 'Sobre de gasto · Comida · ambas quincenas'), c('Electricidad', 'Variable', 'Pago / transferencia · Banco Dos colones · solo 1ra'),
        c('Emergencias', '$100.00', 'Ahorro · Emergencias · ambas quincenas')] },
      { title: 'Perfil: Mitad y mitad', rows: [c('Emergencias', '50%', undefined, 0.5), c('Marchamo', '50%', undefined, 0.5)] }] },
    { title: 'Running', blocks: [
      { title: '64 carreras', cards: [c('Esta semana', '18.4 km', 'Anterior 24.1 km (-6% vs. prom.)'), c('Últimas 4 semanas', '88.2 km', '14 salidas · más larga 14.0 km'),
        c('Eficiencia aeróbica', '1.21 m/lat.', '+3% vs. 2 meses previos'), c('Próxima carrera', '46 días', 'Carrera inventada · 10 km · meta 50:00')] },
      { title: 'Volumen semanal, 16 semanas', chart: { bars: true, lo: 0, hi: 26, from: '14/09', to: '28/12', top: '26.0 km', bottom: '0.0 km', series: [
        { name: 'Km por semana', points: [12, 14, 16, 9, 18, 20, 21, 12, 19, 22, 24, 14, 22, 26, 24.1, 18.4] }] } },
      { title: 'Mejores marcas', rows: [c('5 km', '25:10', '5:02/km · 08/11/2026 · Parque'), c('10 km', '53:40', '5:22/km · 22/11/2026 · Parque')] }] },
  ],
};
