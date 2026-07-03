// ============================================================
// db.js — Capa de persistencia (base de datos simulada con localStorage)
// Caso 5.3: Ticketera — Reserva de Butacas de Cine
// ============================================================

const DB_KEY = 'caso53_ticketera_db_v1';

// Genera la grilla completa de butacas para una sala
// Filas A-J (10 filas), 14 asientos por fila = 140 butacas
function generarButacasSala() {
  const filas   = ['A','B','C','D','E','F','G','H','I','J'];
  const butacas = [];
  filas.forEach(fila => {
    for (let n = 1; n <= 14; n++) {
      butacas.push({ codigo: `${fila}-${n}`, fila, numero: n });
    }
  });
  return butacas;
}

function seedDB() {
  const ahora     = Date.now();
  const en3min    = ahora + 3 * 60 * 1000;   // bloqueo temporal vigente
  const hace10min = ahora - 10 * 60 * 1000;  // bloqueo ya expirado (ignorable)

  return {
    usuarios: [
      { id_usuario: 9931,  nombre: 'Valentina Suárez',  email: 'v.suarez@mail.com'  },
      { id_usuario: 10045, nombre: 'Bruno Iglesias',    email: 'b.iglesias@mail.com' },
      { id_usuario: 10078, nombre: 'Marcos Peña',       email: 'm.pena@mail.com'     },
    ],

    peliculas: [
      { id_pelicula: 12, titulo: 'Interstellar — Edición IMAX', duracion_min: 169, genero: 'Ciencia Ficción', clasificacion: 'ATP' },
      { id_pelicula: 17, titulo: 'Dune: Parte Tres',            duracion_min: 152, genero: 'Ciencia Ficción', clasificacion: '+13' },
    ],

    salas: [
      { id_sala: 3, nombre: 'Sala IMAX',    capacidad: 140, filas: 10, asientos_por_fila: 14 },
      { id_sala: 5, nombre: 'Sala Premium', capacidad: 140, filas: 10, asientos_por_fila: 14 },
    ],

    funciones: [
      { id_funcion: 8842, id_pelicula: 12, id_sala: 3, fecha: '2026-06-26', hora: '21:00', precio_base: 4500 },
      { id_funcion: 8855, id_pelicula: 17, id_sala: 5, fecha: '2026-06-26', hora: '22:30', precio_base: 3800 },
    ],

    butacas_sala: generarButacasSala(),

    // Tabla principal: reservas_butacas
    // estados: 'bloqueado_temporal' | 'comprado'
    reservas_butacas: [
      // Butacas ya compradas (permanentes)
      { id_funcion: 8842, codigo_butaca: 'A-1',  id_usuario: 10045, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'A-2',  id_usuario: 10045, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'B-5',  id_usuario: 10078, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'B-6',  id_usuario: 10078, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'C-7',  id_usuario: 10078, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'D-3',  id_usuario: 10045, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'D-4',  id_usuario: 10045, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'E-8',  id_usuario: 10078, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'E-9',  id_usuario: 10078, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'F-11', id_usuario: 10045, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'G-2',  id_usuario: 10078, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'G-3',  id_usuario: 10078, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8842, codigo_butaca: 'I-6',  id_usuario: 10045, estado: 'comprado',           expira_at: null      },
      // Bloqueo temporal activo (de otro usuario)
      { id_funcion: 8842, codigo_butaca: 'F-7',  id_usuario: 10078, estado: 'bloqueado_temporal', expira_at: en3min    },
      { id_funcion: 8842, codigo_butaca: 'F-8',  id_usuario: 10078, estado: 'bloqueado_temporal', expira_at: en3min    },
      // Bloqueo temporal ya expirado (debe ignorarse)
      { id_funcion: 8842, codigo_butaca: 'C-3',  id_usuario: 10045, estado: 'bloqueado_temporal', expira_at: hace10min },

      // Función 8855 — algunas compradas
      { id_funcion: 8855, codigo_butaca: 'C-5',  id_usuario: 10045, estado: 'comprado',           expira_at: null      },
      { id_funcion: 8855, codigo_butaca: 'C-6',  id_usuario: 10045, estado: 'comprado',           expira_at: null      },
    ],
  };
}

function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      const fresh = seedDB();
      localStorage.setItem(DB_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return JSON.parse(raw);
  } catch (e) {
    const fresh = seedDB();
    localStorage.setItem(DB_KEY, JSON.stringify(fresh));
    return fresh;
  }
}

function saveDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function resetDB() {
  const fresh = seedDB();
  saveDB(fresh);
  return fresh;
}