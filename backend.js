// ============================================================
// backend.js — Capa de lógica y validación (backend simulado)
// Caso 5.3: Ticketera — Reserva de Butacas de Cine
// Simula los endpoints REST que en producción correrían en servidor.
// ============================================================

const TIEMPO_BLOQUEO_SEG  = 300; // 5 minutos
const LIMITE_BUTACAS_USER = 6;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/**
 * Devuelve las reservas activas (vigentes) de una función.
 * Las de estado 'bloqueado_temporal' con expira_at pasado se ignoran.
 */
function getReservasActivas(db, id_funcion) {
  const ahora = Date.now();
  return db.reservas_butacas.filter(r => {
    if (r.id_funcion !== id_funcion) return false;
    if (r.estado === 'comprado') return true;
    if (r.estado === 'bloqueado_temporal') return r.expira_at && r.expira_at > ahora;
    return false;
  });
}

/**
 * POST /api/reservas/bloquear-butaca
 *
 * Validación 1: la butaca no debe estar reservada/comprada activamente.
 *   → 409 Conflict "La butaca ya no se encuentra disponible"
 *
 * Validación 2: el usuario no debe superar 6 butacas retenidas.
 *   → 400 Bad Request "Límite de reserva excedido"
 *
 * Procesamiento:
 *   T_expiracion = T_actual + 300 segundos
 *
 * @param {{ id_usuario: number, id_funcion: number, butaca_codigo: string }} body
 */
async function backendBloquearButaca(body) {
  await sleep(500);
  const db = loadDB();
  const logs = [];
  const { id_usuario, id_funcion, butaca_codigo } = body;

  logs.push(`→ POST /reservas/bloquear-butaca`);
  logs.push(`  Payload: id_usuario=${id_usuario}, id_funcion=${id_funcion}, butaca='${butaca_codigo}'`);

  // ── Validación 1: disponibilidad de la butaca ────────────
  logs.push(`SELECT estado FROM reservas_butacas`);
  logs.push(`  WHERE id_funcion = ${id_funcion} AND codigo_butaca = '${butaca_codigo}';`);

  const activas = getReservasActivas(db, id_funcion);
  const conflicto = activas.find(r => r.codigo_butaca === butaca_codigo);

  if (conflicto) {
    logs.push(`✗ Validación 1 fallida → butaca '${butaca_codigo}' en estado '${conflicto.estado}'.`);
    return {
      httpStatus: 409,
      body: { status: 'error', mensaje: 'La butaca ya no se encuentra disponible', logs },
    };
  }
  logs.push(`✓ Validación 1 OK → butaca '${butaca_codigo}' disponible.`);

  // ── Validación 2: límite de butacas por usuario ──────────
  logs.push(`SELECT COUNT(*) FROM reservas_butacas`);
  logs.push(`  WHERE id_usuario = ${id_usuario} AND id_funcion = ${id_funcion}`);
  logs.push(`  AND estado = 'bloqueado_temporal' AND expira_at > NOW();`);

  const retenidas = activas.filter(r => r.id_usuario === id_usuario && r.estado === 'bloqueado_temporal').length;
  logs.push(`  Butacas retenidas actualmente por el usuario: ${retenidas} / ${LIMITE_BUTACAS_USER}`);

  if (retenidas >= LIMITE_BUTACAS_USER) {
    logs.push(`✗ Validación 2 fallida → límite de ${LIMITE_BUTACAS_USER} butacas alcanzado.`);
    return {
      httpStatus: 400,
      body: { status: 'error', mensaje: 'Límite de reserva excedido', logs },
    };
  }
  logs.push(`✓ Validación 2 OK → usuario dentro del límite permitido.`);

  // ── Cálculo de timestamp de expiración ───────────────────
  const t_actual    = Date.now();
  const expira_at   = t_actual + TIEMPO_BLOQUEO_SEG * 1000;
  const expira_iso  = new Date(expira_at).toISOString();
  logs.push(`T_expiracion = T_actual + ${TIEMPO_BLOQUEO_SEG}s`);
  logs.push(`  = ${new Date(t_actual).toISOString()} + 300s = ${expira_iso}`);

  // ── Escritura en base de datos ───────────────────────────
  logs.push(`INSERT INTO reservas_butacas`);
  logs.push(`  (id_funcion, codigo_butaca, id_usuario, estado, expira_at)`);
  logs.push(`  VALUES (${id_funcion}, '${butaca_codigo}', ${id_usuario}, 'bloqueado_temporal', '${expira_iso}');`);

  db.reservas_butacas.push({
    id_funcion,
    codigo_butaca: butaca_codigo,
    id_usuario,
    estado: 'bloqueado_temporal',
    expira_at,
  });
  saveDB(db);
  logs.push(`✓ Bloqueo temporal insertado. Expira en ${TIEMPO_BLOQUEO_SEG}s.`);

  return {
    httpStatus: 201,
    body: {
      status:                 'reserved',
      butaca:                 butaca_codigo,
      tiempo_limite_segundos: TIEMPO_BLOQUEO_SEG,
      expiracion:             expira_iso,
      logs,
    },
  };
}

/**
 * POST /api/reservas/liberar-butaca
 * Permite que el usuario cancele su selección antes de pagar.
 */
async function backendLiberarButaca(id_usuario, id_funcion, butaca_codigo) {
  await sleep(200);
  const db = loadDB();
  const ahora = Date.now();
  const idx = db.reservas_butacas.findIndex(
    r => r.id_funcion === id_funcion &&
         r.codigo_butaca === butaca_codigo &&
         r.id_usuario === id_usuario &&
         r.estado === 'bloqueado_temporal' &&
         r.expira_at > ahora
  );
  if (idx !== -1) {
    db.reservas_butacas.splice(idx, 1);
    saveDB(db);
  }
  return { httpStatus: 200, body: { status: 'released', butaca: butaca_codigo } };
}

/**
 * POST /api/reservas/confirmar-compra
 * Convierte todos los bloqueos temporales del usuario en 'comprado'.
 */
async function backendConfirmarCompra(id_usuario, id_funcion) {
  await sleep(700);
  const db  = loadDB();
  const ahora = Date.now();
  let count = 0;
  db.reservas_butacas.forEach(r => {
    if (r.id_funcion === id_funcion && r.id_usuario === id_usuario &&
        r.estado === 'bloqueado_temporal' && r.expira_at > ahora) {
      r.estado    = 'comprado';
      r.expira_at = null;
      count++;
    }
  });
  saveDB(db);
  return { httpStatus: 200, body: { status: 'purchased', butacas_compradas: count } };
}

/**
 * GET /api/funciones/:id/mapa
 * Devuelve el estado actual del mapa de butacas para una función.
 */
async function backendGetMapa(id_funcion) {
  await sleep(150);
  const db     = loadDB();
  const activas = getReservasActivas(db, id_funcion);
  const funcion = db.funciones.find(f => f.id_funcion === id_funcion);
  const pelicula = funcion ? db.peliculas.find(p => p.id_pelicula === funcion.id_pelicula) : null;
  const sala    = funcion  ? db.salas.find(s => s.id_sala === funcion.id_sala) : null;
  return { funcion, pelicula, sala, butacas: db.butacas_sala, reservas_activas: activas };
}

async function backendReset() {
  await sleep(150);
  resetDB();
  return { httpStatus: 200, body: { status: 'success' } };
}