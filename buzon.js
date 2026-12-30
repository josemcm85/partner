// Habla con el buzón de Google con el rol de teléfono.
const ADDRESS = /^(https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec|http:\/\/127\.0\.0\.1:\d+\/exec)$/;   // 127.0.0.1 solo para las pruebas

// Texto de partner_iphone.json -> { url, token }.
export function parseConfig(text) {
  let c;
  try { c = JSON.parse(text.replace(/[“”]/g, '"').replace(/\u00a0/g, ' ')); } catch { /* se avisa abajo */ }   // las notas y correos cambian comillas y espacios
  if (!ADDRESS.test(c?.url) || typeof c.token !== 'string' || c.token.length < 30) throw new Error('El código de conexión no es válido. Cópialo completo.');
  return { url: c.url, token: c.token };
}

// El cuerpo va como texto simple: con application/json el navegador pide un permiso previo que Google no contesta.
export async function ask({ url, token }, kindle) {
  let res, answer;
  try { res = await fetch(url, { method: 'POST', body: JSON.stringify({ token, kindle }), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(30000) }); }
  catch { throw new Error('Sin conexión con Google'); }
  try { answer = await res.json(); } catch { throw new Error('Google respondió algo inesperado'); }
  if (!answer.ok) throw new Error(String(answer.error));
  return answer;
}

// Lo que se envía. Los rechazados y los de prueba se quedan aquí; reenviar uno ya recibido no lo duplica.
export const outgoing = (ops, cancel) => ({ ops: ops.filter((op) => !op.motivo && !op.demo).map(({ id, n, name, arg, title }) => ({ id, n, name, arg, title })), borrar: Object.keys(cancel) });

// Une la respuesta con lo que hay ahora, que pudo cambiar mientras se esperaba. cancel: { id: título } eliminados tras enviarse.
// Un cambio sale de la cola solo cuando la foto del escritorio dice que ya lo aplicó.
export function merge(ops, cancel, sent, answer) {
  const foto = answer.foto?.accounts ? answer.foto : null;   // la comprobación del buzón deja una sin cuentas
  const done = new Set(foto?.aplicados), rejected = new Map(foto?.rechazados?.map((x) => [x.id, x.motivo])), delivered = new Set(sent.ops.map((op) => op.id));
  const taken = new Set(answer.tomados);
  return {
    foto,
    ops: ops.filter((op) => !done.has(op.id) && !(foto && op.demo)).map((op) => ({ ...op, got: op.got || delivered.has(op.id), motivo: op.motivo ?? rejected.get(op.id) })),
    cancel: Object.fromEntries(Object.entries(cancel).filter(([id]) => !sent.borrar.includes(id))),
    late: sent.borrar.filter((id) => taken.has(id) || done.has(id)).map((id) => cancel[id]),   // se eliminaron cuando el escritorio ya los tenía
  };
}
