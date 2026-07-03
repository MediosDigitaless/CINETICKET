// ============================================================
// app.js — Capa de interfaz de usuario (frontend)
// Caso 5.3: Ticketera — Reserva de Butacas de Cine
// Depende de: db.js y backend.js
// ============================================================

/* ── Estado global ── */
let estado = {
  id_usuario:  9931,
  id_funcion:  8842,
  seleccionadas: [],   // butacas bloqueadas por este usuario en esta sesión
  timer_interval: null,
  timer_expira_at: null,
  procesando: false,
  comprado: false,
};

const fmtARS = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/* ============================================================
   CARGA INICIAL
   ============================================================ */
async function loadAll() {
  hideError();
  resetInspector();
  renderFuncionTabs();
  renderUsuarioTabs();
  const data = await backendGetMapa(estado.id_funcion);
  renderInfoFuncion(data);
  renderMapa(data);
  renderResumen(data);
}

/* ============================================================
   TABS DE FUNCIÓN Y USUARIO
   ============================================================ */
function renderFuncionTabs() {
  const db = loadDB();
  const el = document.getElementById('funcionTabs');
  el.innerHTML = '';
  db.funciones.forEach(f => {
    const peli = db.peliculas.find(p => p.id_pelicula === f.id_pelicula);
    const sala = db.salas.find(s => s.id_sala === f.id_sala);
    const btn  = document.createElement('button');
    btn.className = 'funcion-tab' + (f.id_funcion === estado.id_funcion ? ' active' : '');
    btn.innerHTML = `<div class="ft-title">${peli ? peli.titulo : f.id_funcion}</div>
                     <div class="ft-meta">${f.fecha} · ${f.hora} · ${sala ? sala.nombre : ''}</div>`;
    btn.addEventListener('click', () => {
      estado.id_funcion    = f.id_funcion;
      estado.seleccionadas = [];
      estado.comprado      = false;
      detenerTimer();
      loadAll();
    });
    el.appendChild(btn);
  });
}

function renderUsuarioTabs() {
  const db = loadDB();
  const el = document.getElementById('usuarioTabs');
  el.innerHTML = '';
  db.usuarios.forEach(u => {
    const btn = document.createElement('button');
    btn.className = 'usuario-tab' + (u.id_usuario === estado.id_usuario ? ' active' : '');
    btn.textContent = u.nombre.split(' ')[0] + ' (#' + u.id_usuario + ')';
    btn.addEventListener('click', () => {
      estado.id_usuario    = u.id_usuario;
      estado.seleccionadas = [];
      estado.comprado      = false;
      detenerTimer();
      loadAll();
    });
    el.appendChild(btn);
  });
}

/* ============================================================
   INFO DE FUNCIÓN
   ============================================================ */
function renderInfoFuncion(data) {
  const { funcion, pelicula, sala } = data;
  const el = document.getElementById('funcionInfo');
  if (!funcion || !pelicula) { el.innerHTML = ''; return; }

  // Cabecera del mapa
  document.getElementById('mapaHeader').textContent = pelicula.titulo;

  el.innerHTML = `
    <div class="fi-row"><span class="fi-label">Fecha</span><span class="fi-val">${funcion.fecha}</span></div>
    <div class="fi-row"><span class="fi-label">Hora</span><span class="fi-val">${funcion.hora}</span></div>
    <div class="fi-row"><span class="fi-label">Sala</span><span class="fi-val">${sala ? sala.nombre : '-'}</span></div>
    <div class="fi-row"><span class="fi-label">Duración</span><span class="fi-val">${pelicula.duracion_min} min</span></div>
    <div class="fi-row"><span class="fi-label">Clasificación</span><span class="fi-val"><span class="badge badge-gray">${pelicula.clasificacion}</span></span></div>
    <div class="fi-row"><span class="fi-label">Precio</span><span class="fi-val">${fmtARS.format(funcion.precio_base)}</span></div>`;
}

/* ============================================================
   MAPA DE BUTACAS
   ============================================================ */
const FILAS = ['A','B','C','D','E','F','G','H','I','J'];

function getEstadoButaca(codigo, reservas_activas) {
  const ahora = Date.now();
  // ¿bloqueada por mí en esta sesión?
  if (estado.seleccionadas.includes(codigo)) return 'mio';
  const r = reservas_activas.find(x => x.codigo_butaca === codigo);
  if (!r) return 'disponible';
  if (r.estado === 'comprado') {
    if (r.id_usuario === estado.id_usuario) return 'comprado-mio';
    return 'ocupado';
  }
  if (r.estado === 'bloqueado_temporal') {
    if (r.expira_at && r.expira_at > ahora) {
      return r.id_usuario === estado.id_usuario ? 'mio' : 'bloqueado';
    }
  }
  return 'disponible'; // expirado → disponible
}

function renderMapa(data) {
  const { butacas, reservas_activas, funcion } = data;
  const grid = document.getElementById('salaGrid');
  grid.innerHTML = '';

  FILAS.forEach(fila => {
    const filaEl = document.createElement('div');
    filaEl.className = 'sala-fila';

    // Etiqueta de fila
    const lbl = document.createElement('span');
    lbl.className = 'fila-label'; lbl.textContent = fila;
    filaEl.appendChild(lbl);

    for (let n = 1; n <= 14; n++) {
      // Pasillo central entre asientos 7 y 8
      if (n === 8) {
        const gap = document.createElement('span');
        gap.className = 'fila-gap';
        filaEl.appendChild(gap);
      }

      const codigo   = `${fila}-${n}`;
      const estButaca = getEstadoButaca(codigo, reservas_activas);
      const btn      = document.createElement('button');
      btn.className  = `butaca ${estButaca}`;
      btn.title      = `${codigo} — ${labelEstado(estButaca)}`;
      btn.dataset.codigo = codigo;

      if (estButaca === 'disponible') {
        btn.addEventListener('click', () => handleSeleccionar(codigo));
      } else if (estButaca === 'mio') {
        btn.addEventListener('click', () => handleDeseleccionar(codigo));
      } else {
        btn.disabled = true;
      }

      filaEl.appendChild(btn);
    }
    grid.appendChild(filaEl);
  });

  // Ocupación
  const total   = FILAS.length * 14;
  const ocupadas = reservas_activas.filter(r => r.id_funcion === estado.id_funcion).length;
  document.getElementById('ocupacionInfo').textContent =
    `${total - ocupadas} disponibles · ${ocupadas} ocupadas · ${total} totales`;
}

function labelEstado(e) {
  return { disponible:'Disponible', mio:'Seleccionada por vos', bloqueado:'Retenida por otro usuario', ocupado:'Comprada', 'comprado-mio':'Tuya (comprada)' }[e] || e;
}

/* ============================================================
   ACCIÓN: seleccionar butaca → llama al backend
   ============================================================ */
async function handleSeleccionar(codigo) {
  if (estado.procesando || estado.comprado) return;
  estado.procesando = true;
  hideError();

  const requestBody = {
    id_usuario:     estado.id_usuario,
    id_funcion:     estado.id_funcion,
    butaca_codigo:  codigo,
  };
  document.getElementById('requestPane').textContent = JSON.stringify(requestBody, null, 2);

  const { httpStatus, body } = await backendBloquearButaca(requestBody);

  document.getElementById('responsePane').textContent = JSON.stringify(body, null, 2);
  await appendLogsTyped(body.logs || []);

  estado.procesando = false;

  if (httpStatus !== 201) {
    showError(body.mensaje);
    // Refrescar mapa para reflejar el estado real
    const data = await backendGetMapa(estado.id_funcion);
    renderMapa(data);
    return;
  }

  // Éxito
  estado.seleccionadas.push(codigo);
  iniciarOActualizarTimer(body.expiracion);

  const data = await backendGetMapa(estado.id_funcion);
  renderMapa(data);
  renderResumen(data);
}

/* ============================================================
   ACCIÓN: deseleccionar butaca (liberar bloqueo propio)
   ============================================================ */
async function handleDeseleccionar(codigo) {
  if (estado.procesando || estado.comprado) return;
  estado.procesando = true;

  await backendLiberarButaca(estado.id_usuario, estado.id_funcion, codigo);

  estado.seleccionadas = estado.seleccionadas.filter(c => c !== codigo);
  if (estado.seleccionadas.length === 0) detenerTimer();

  estado.procesando = false;
  const data = await backendGetMapa(estado.id_funcion);
  renderMapa(data);
  renderResumen(data);
}

/* ============================================================
   ACCIÓN: confirmar compra
   ============================================================ */
async function handlePagar() {
  if (estado.procesando || estado.seleccionadas.length === 0 || estado.comprado) return;
  estado.procesando = true;

  const btn = document.getElementById('btnPagar');
  if (btn) { btn.disabled = true; btn.textContent = 'Procesando pago…'; }

  const { body } = await backendConfirmarCompra(estado.id_usuario, estado.id_funcion);

  estado.comprado      = true;
  estado.seleccionadas = [];
  estado.procesando    = false;
  detenerTimer();

  const data = await backendGetMapa(estado.id_funcion);
  renderMapa(data);
  renderResumen(data);
}

/* ============================================================
   PANEL LATERAL — resumen
   ============================================================ */
function renderResumen(data) {
  const resumenEl = document.getElementById('resumenLista');
  const totalEl   = document.getElementById('resumenTotal');
  const btnArea   = document.getElementById('btnArea');
  const funcion   = data.funcion;

  const precio    = funcion ? funcion.precio_base : 0;
  const total     = precio * estado.seleccionadas.length;

  resumenEl.innerHTML = '';

  if (estado.comprado) {
    // Mostrar butacas compradas del usuario
    const compradas = (data.reservas_activas || [])
      .filter(r => r.id_usuario === estado.id_usuario && r.estado === 'comprado')
      .map(r => r.codigo_butaca);

    if (compradas.length > 0) {
      compradas.forEach(cod => {
        const chip = document.createElement('div');
        chip.className = 'butaca-chip';
        chip.innerHTML = `
          <div><div class="bc-code">${cod}</div><div class="bc-meta">Comprada ✓</div></div>
          <span class="badge badge-blue">Confirmada</span>`;
        resumenEl.appendChild(chip);
      });
    }
    if (totalEl) totalEl.innerHTML = '';
    if (btnArea) btnArea.innerHTML = `<button class="btn-comprado">✓ Compra confirmada</button>`;
    return;
  }

  if (estado.seleccionadas.length === 0) {
    resumenEl.innerHTML = '<p class="resumen-empty">Hacé clic en una butaca verde para seleccionarla.</p>';
    if (totalEl) totalEl.innerHTML = '';
    if (btnArea) btnArea.innerHTML = '<button class="btn-pagar" disabled>Seleccioná una butaca</button>';
    return;
  }

  estado.seleccionadas.forEach(cod => {
    const chip = document.createElement('div');
    chip.className = 'butaca-chip';
    chip.innerHTML = `
      <div>
        <div class="bc-code">${cod}</div>
        <div class="bc-meta">Fila ${cod.split('-')[0]} · Asiento ${cod.split('-')[1]}</div>
      </div>
      <button class="btn-deselect" data-cod="${cod}">✕</button>`;
    chip.querySelector('.btn-deselect').addEventListener('click', () => handleDeseleccionar(cod));
    resumenEl.appendChild(chip);
  });

  if (totalEl) totalEl.innerHTML = `
    <div class="divider"></div>
    <div class="precio-row"><span class="pr-label">Precio por butaca</span><span class="pr-value">${fmtARS.format(precio)}</span></div>
    <div class="precio-row"><span class="pr-label">Cantidad</span><span class="pr-value">× ${estado.seleccionadas.length}</span></div>
    <div class="precio-row" style="margin-top:6px"><span class="pr-label" style="font-weight:700">Total</span><span class="precio-total">${fmtARS.format(total)}</span></div>`;

  if (btnArea) {
    btnArea.innerHTML = '<button class="btn-pagar" id="btnPagar">Confirmar compra →</button>';
    document.getElementById('btnPagar').addEventListener('click', handlePagar);
  }
}

/* ============================================================
   TEMPORIZADOR
   ============================================================ */
function iniciarOActualizarTimer(expiracion_iso) {
  const expira = new Date(expiracion_iso).getTime();
  if (!estado.timer_expira_at || expira > estado.timer_expira_at) {
    estado.timer_expira_at = expira;
  }
  if (estado.timer_interval) return; // ya corre
  const box   = document.getElementById('timerBox');
  const count = document.getElementById('timerCount');
  box.classList.add('visible');

  estado.timer_interval = setInterval(() => {
    const resto = Math.max(0, Math.floor((estado.timer_expira_at - Date.now()) / 1000));
    const mm    = String(Math.floor(resto / 60)).padStart(2, '0');
    const ss    = String(resto % 60).padStart(2, '0');
    count.textContent = `${mm}:${ss}`;

    if (resto <= 60) { box.classList.add('urgent'); }
    else             { box.classList.remove('urgent'); }

    if (resto === 0) {
      detenerTimer();
      estado.seleccionadas = [];
      loadAll();
      showError('El tiempo de reserva expiró. Tus butacas fueron liberadas.');
    }
  }, 500);
}

function detenerTimer() {
  clearInterval(estado.timer_interval);
  estado.timer_interval   = null;
  estado.timer_expira_at  = null;
  const box = document.getElementById('timerBox');
  if (box) { box.classList.remove('visible', 'urgent'); }
  const count = document.getElementById('timerCount');
  if (count) count.textContent = '05:00';
}

/* ============================================================
   ERROR BANNER
   ============================================================ */
function showError(msg) {
  const el = document.getElementById('errorBanner');
  el.textContent = '⚠ ' + msg;
  el.classList.remove('hidden');
}
function hideError() {
  const el = document.getElementById('errorBanner');
  if (el) el.classList.add('hidden');
}

/* ============================================================
   INSPECTOR TÉCNICO
   ============================================================ */
function resetInspector() {
  const cp = document.getElementById('consolePane');
  const rq = document.getElementById('requestPane');
  const rs = document.getElementById('responsePane');
  if (cp) cp.innerHTML =
    '// Los logs de validación, cálculo de timestamp\n' +
    '// y escritura en la base de datos aparecerán aquí\n' +
    '// al hacer clic sobre una butaca disponible.';
  if (rq) rq.textContent = '// JSON enviado por la UI a la capa de backend';
  if (rs) rs.textContent = '// JSON devuelto por la capa de backend';
}

async function appendLogsTyped(logs) {
  const pane = document.getElementById('consolePane');
  pane.innerHTML = '';
  for (const line of logs) {
    const span = document.createElement('span');
    span.className = 'log-line';
    if (line.startsWith('✓'))       span.classList.add('log-ok');
    if (line.startsWith('✗'))       span.classList.add('log-err');
    if (line.trim().startsWith('→') || line.trim().startsWith('T_')) span.classList.add('log-info');
    if (/^\s*(SELECT|INSERT|UPDATE|VALUES|WHERE)/i.test(line)) span.classList.add('log-sql');
    span.textContent = line;
    pane.appendChild(span);
    pane.scrollTop = pane.scrollHeight;
    await sleep(90);
  }
}

// Tabs del inspector
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.pane').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(tab.dataset.tab + 'Pane').classList.add('active');
  });
});

/* ── Botón Reiniciar ── */
document.getElementById('resetBtn').addEventListener('click', async () => {
  detenerTimer();
  estado.seleccionadas = [];
  estado.comprado      = false;
  await backendReset();
  loadAll();
});

/* ── Arranque ── */
loadAll();