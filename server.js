// Cargar variables de entorno del archivo .env
require("dotenv").config();

const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const bcrypt = require("bcrypt");
const session = require("express-session");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET_KEY =
  process.env.SESSION_SECRET || "clave_secreta_de_fallback_por_favor_cambiar";

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Configuración de sesiones
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    secret: SECRET_KEY,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 3600000,
      secure: false,
    },
  })
);

// Función auxiliar para parsear JSON de forma segura
function safeParseJSON(jsonString) {
    if (!jsonString || typeof jsonString !== 'string') {
        return null;
    }
    try {
        return JSON.parse(jsonString);
    } catch (e) {
        console.error("Error al parsear JSON:", e.message, "Valor original:", jsonString);
        return null; // o un valor por defecto como {}
    }
}

// ----------------------------------------------------
// 1. CONFIGURACIÓN DE BASE DE DATOS (SQLite)
// ----------------------------------------------------
const DB_FILE = process.env.DB_FILE || "universidad.db";
const DB_PATH = path.resolve(__dirname, DB_FILE);
const DB_DIR = path.dirname(DB_PATH);

if (!fs.existsSync(DB_DIR)) {
  try {
    fs.mkdirSync(DB_DIR, { recursive: true });
    console.log(`Directorio de base de datos creado: ${DB_DIR}`);
  } catch (e) {
    console.error(`Error al crear el directorio ${DB_DIR}:`, e.message);
    process.exit(1);
  }
}

const db = new sqlite3.Database(
  DB_PATH,
  sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE,
  (err) => {
    if (err) {
      console.error(
        `Error crítico al conectar con la base de datos: ${path.basename(
          DB_PATH
        )}.`,
        err.message
      );
    } else {
      console.log(`Conectado a la base de datos SQLite en: ${DB_FILE}`);

      db.serialize(() => {
        db.run("PRAGMA foreign_keys = ON;");

        db.run(`CREATE TABLE IF NOT EXISTS Usuarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                nombre_usuario TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                rol TEXT CHECK(rol IN ('administrador', 'docente', 'estudiante')) NOT NULL
            )`);

        db.run(`CREATE TABLE IF NOT EXISTS Cursos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                nombre TEXT NOT NULL,
                codigo TEXT UNIQUE NOT NULL,
                docente_id INTEGER,
                FOREIGN KEY (docente_id) REFERENCES Usuarios(id) ON DELETE SET NULL
            )`);

        db.run(`CREATE TABLE IF NOT EXISTS Matriculas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                estudiante_id INTEGER NOT NULL,
                curso_id INTEGER NOT NULL,
                UNIQUE(estudiante_id, curso_id),
                FOREIGN KEY (estudiante_id) REFERENCES Usuarios(id) ON DELETE CASCADE,
                FOREIGN KEY (curso_id) REFERENCES Cursos(id) ON DELETE CASCADE
            )`);

        db.run(`CREATE TABLE IF NOT EXISTS Calificaciones (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                matricula_id INTEGER NOT NULL,
                periodo TEXT NOT NULL,
                nota REAL NOT NULL,
                UNIQUE(matricula_id, periodo), 
                FOREIGN KEY (matricula_id) REFERENCES Matriculas(id) ON DELETE CASCADE
            )`);

        db.run(`CREATE TABLE IF NOT EXISTS Evaluaciones (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                curso_id INTEGER NOT NULL,
                tipo TEXT NOT NULL,
                unidad TEXT NOT NULL,
                tiempo_minutos INTEGER NOT NULL,
                limite_preguntas INTEGER NOT NULL,
                fecha_apertura TEXT NOT NULL,
                hora_apertura TEXT NOT NULL,
                fecha_cierre TEXT NOT NULL,
                hora_cierre TEXT NOT NULL,
                fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(curso_id, tipo),
                FOREIGN KEY (curso_id) REFERENCES Cursos(id) ON DELETE CASCADE
            )`);

        db.run(`CREATE TABLE IF NOT EXISTS Preguntas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evaluacion_id INTEGER NOT NULL,
                texto TEXT NOT NULL,
                tipo TEXT CHECK(tipo IN ('abierta', 'multiple_choice')) NOT NULL,
                opciones_json TEXT,  
                respuesta_correcta TEXT,
                calificacion_maxima REAL DEFAULT 1.0, 
                FOREIGN KEY (evaluacion_id) REFERENCES Evaluaciones(id) ON DELETE CASCADE
            )`);

        db.run(`CREATE TABLE IF NOT EXISTS Entregas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                matricula_id INTEGER NOT NULL,
                evaluacion_id INTEGER NOT NULL,
                fecha_entrega DATETIME DEFAULT CURRENT_TIMESTAMP,
                nota_final REAL DEFAULT 0.0,
                estado TEXT DEFAULT 'PENDIENTE',
                UNIQUE(matricula_id, evaluacion_id),
                FOREIGN KEY (matricula_id) REFERENCES Matriculas(id) ON DELETE CASCADE,
                FOREIGN KEY (evaluacion_id) REFERENCES Evaluaciones(id) ON DELETE CASCADE
            )`);

        db.run(`CREATE TABLE IF NOT EXISTS Respuestas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                entrega_id INTEGER NOT NULL,
                pregunta_id INTEGER NOT NULL,
                respuesta_texto TEXT,
                calificacion_docente REAL DEFAULT 0.0,
                UNIQUE(entrega_id, pregunta_id),
                FOREIGN KEY (entrega_id) REFERENCES Entregas(id) ON DELETE CASCADE,
                FOREIGN KEY (pregunta_id) REFERENCES Preguntas(id) ON DELETE CASCADE
            )`);

        // 2. CREACIÓN DE USUARIO ADMINISTRADOR DE PRUEBA
        const adminUser = "admin";
        const adminPass = "12345";
        const saltRounds = 10;

        db.get(
          "SELECT * FROM Usuarios WHERE nombre_usuario = ?",
          [adminUser],
          (err, row) => {
            if (err) {
              console.error("Error al buscar admin:", err.message);
              return;
            }
            if (!row) {
              bcrypt.hash(adminPass, saltRounds, (err, hash) => {
                if (err)
                  return console.error(
                    "Error al hashear password:",
                    err.message
                  );

                db.run(
                  "INSERT INTO Usuarios (nombre_usuario, password, rol) VALUES (?, ?, ?)",
                  [adminUser, hash, "administrador"],
                  function (err) {
                    if (err) {
                      return console.error(
                        "Error al crear admin:",
                        err.message
                      );
                    }
                    console.log(
                      `Usuario 'admin' creado con ID: ${this.lastID}`
                    );
                  }
                );
              });
            } else {
              console.log(`Usuario 'admin' ya existe.`);
            }
          }
        );
      });
    }
  }
);

// EN server.js

// ----------------------------------------------------\
// 3. MIDDLEWARE DE AUTENTICACIÓN Y ROLES (CORREGIDO Y DEFINIDO)
// ----------------------------------------------------

/**
 * Middleware genérico para verificar rol y asignar userId.
 * Soluciona el problema del Docente (parseInt)
 */
const verificarRol = (rolRequerido) => (req, res, next) => {
  // 1. Verificar si NO hay sesión activa (Usa headers como fallback)
  if (!req.session.user) {
    const clientRole = req.headers["x-user-role"];
    const clientUserId = req.headers["x-user-id"];

    // LÓGICA DE FALLBACK
    if (clientRole === rolRequerido && clientUserId) {
      // CRÍTICO: Convertir el ID de STRING a NUMBER (Soluciona la carga de cursos del docente)
      const parsedId = parseInt(clientUserId, 10);
      
      if (isNaN(parsedId) || parsedId <= 0) {
        return res
          .status(401)
          .json({ success: false, message: "ID de usuario inválido." });
      }
      
      req.userId = parsedId; // Usar el ID NUMÉRICO
      return next();
    }

    return res
      .status(401)
      .json({ success: false, message: "No autenticado. Inicie sesión." });
  }

  // 2. Si SÍ hay sesión, verificar el rol
  if (req.session.user.rol !== rolRequerido) {
    return res
      .status(403)
      .json({ success: false, message: "Acceso denegado. Rol insuficiente." });
  }

  // 3. Autenticación exitosa por sesión
  req.userId = req.session.user.id;
  next();
};

/**
 * Middleware específico para Docentes.
 */
const verificarDocente = verificarRol("docente");

/**
 * Middleware específico para Estudiantes.
 */
const verificarEstudiante = verificarRol("estudiante");

/**
 * Middleware específico para Administradores. (Soluciona el ReferenceError)
 */
const verificarAdmin = verificarRol("administrador");

// ----------------------------------------------------
// 4. RUTA DE LOGIN Y LOGOUT
// ----------------------------------------------------

/**
 * POST /api/logout
 * Cierra la sesión activa del usuario (elimina la cookie de sesión).
 */
app.post("/api/logout", (req, res) => {
  // Destruye la sesión de express
  req.session.destroy((err) => {
    if (err) {
      console.error("Error al destruir la sesión:", err);
      // Responder con un error, pero el cliente limpiará su local storage de todas formas
      return res
        .status(500)
        .json({ success: false, message: "Error al cerrar sesión en el servidor." });
    }
    
    // Opcional: Limpiar la cookie de sesión del lado del cliente
    res.clearCookie("connect.sid"); 
    
    // Notificación de éxito
    res.json({ success: true, message: "Sesión cerrada correctamente." });
  });
});

app.post("/api/login", (req, res) => {
  const { nombre_usuario, password } = req.body;

  if (!nombre_usuario || !password) {
    return res
      .status(400)
      .json({ success: false, message: "Faltan credenciales." });
  }

  db.get(
    "SELECT id, password, rol FROM Usuarios WHERE nombre_usuario = ?",
    [nombre_usuario],
    async (err, user) => {
      if (err) {
        return res
          .status(500)
          .json({ success: false, message: "Error interno del servidor." });
      }
      if (!user) {
        return res
          .status(401)
          .json({
            success: false,
            message: "Usuario o contraseña incorrectos.",
          });
      }

      const match = await bcrypt.compare(password, user.password);

      if (match) {
        req.session.user = {
          id: user.id,
          rol: user.rol,
          nombre_usuario: nombre_usuario,
        };

        res.json({
          success: true,
          message: "Login exitoso",
          rol: user.rol,
          userId: user.id,
        });
      } else {
        res
          .status(401)
          .json({
            success: false,
            message: "Usuario o contraseña incorrectos.",
          });
      }
    }
  );
});

app.post("/api/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res
        .status(500)
        .json({ success: false, message: "Error al cerrar sesión." });
    }
    res.clearCookie("connect.sid");
    res.json({ success: true, message: "Sesión cerrada correctamente." });
  });
});

// ----------------------------------------------------
// 5. RUTAS CRUD ADMINISTRADOR (USUARIOS)
// ----------------------------------------------------
app.get("/api/admin/usuarios", verificarAdmin, (req, res) => {
  db.all(
    "SELECT id, nombre_usuario, rol FROM Usuarios ORDER BY rol, nombre_usuario",
    [],
    (err, rows) => {
      if (err) {
        return res
          .status(500)
          .json({
            success: false,
            message: "Error al obtener usuarios: " + err.message,
          });
      }
      res.json({ success: true, usuarios: rows });
    }
  );
});

app.post("/api/admin/usuarios", verificarAdmin, async (req, res) => {
  const { nombre_usuario, password, rol } = req.body;

  if (!["docente", "estudiante"].includes(rol)) {
    return res
      .status(400)
      .json({ success: false, message: "Rol de usuario inválido." });
  }

  try {
    const hash = await bcrypt.hash(password, 10);

    db.run(
      "INSERT INTO Usuarios (nombre_usuario, password, rol) VALUES (?, ?, ?)",
      [nombre_usuario, hash, rol],
      function (err) {
        if (err) {
          if (err.message.includes("UNIQUE constraint failed")) {
            return res
              .status(409)
              .json({
                success: false,
                message: "El nombre de usuario ya existe.",
              });
          }
          return res
            .status(500)
            .json({
              success: false,
              message: "Error al crear usuario: " + err.message,
            });
        }
        res.json({
          success: true,
          message: `Usuario ${rol} creado con ID: ${this.lastID}`,
        });
      }
    );
  } catch (e) {
    res
      .status(500)
      .json({ success: false, message: "Error interno de hashing." });
  }
});

app.delete("/api/admin/usuarios/:id", verificarAdmin, (req, res) => {
  const userId = req.params.id;

  db.run("DELETE FROM Usuarios WHERE id = ?", [userId], function (err) {
    if (err) {
      return res
        .status(500)
        .json({
          success: false,
          message: "Error al eliminar usuario: " + err.message,
        });
    }
    if (this.changes > 0) {
      res.json({ success: true, message: "Usuario eliminado correctamente." });
    } else {
      res
        .status(404)
        .json({ success: false, message: "Usuario no encontrado." });
    }
  });
});

app.put("/api/admin/usuarios/:id", verificarAdmin, (req, res) => {
  const userId = req.params.id;
  const { nombre_usuario, rol } = req.body;

  if (!nombre_usuario || !rol) {
    return res
      .status(400)
      .json({ success: false, message: "Faltan nombre de usuario o rol." });
  }

  if (!["administrador", "docente", "estudiante"].includes(rol)) {
    return res
      .status(400)
      .json({ success: false, message: "Rol de usuario inválido." });
  }

  db.get(
    "SELECT id FROM Usuarios WHERE nombre_usuario = ? AND id != ?",
    [nombre_usuario, userId],
    (err, row) => {
      if (err) {
        return res
          .status(500)
          .json({
            success: false,
            message: "Error interno de verificación: " + err.message,
          });
      }

      if (row) {
        return res
          .status(409)
          .json({
            success: false,
            message: "El nombre de usuario ya existe para otro usuario.",
          });
      }

      db.run(
        "UPDATE Usuarios SET nombre_usuario = ?, rol = ? WHERE id = ?",
        [nombre_usuario, rol, userId],
        function (err) {
          if (err) {
            return res
              .status(500)
              .json({
                success: false,
                message: "Error al actualizar usuario: " + err.message,
              });
          }

          if (this.changes > 0) {
            res.json({
              success: true,
              message: "Usuario actualizado correctamente.",
            });
          } else {
            res
              .status(404)
              .json({
                success: false,
                message: "Usuario no encontrado o no se hicieron cambios.",
              });
          }
        }
      );
    }
  );
});

// ----------------------------------------------------
// 6. RUTAS DE GESTIÓN DE CURSOS (ADMIN)
// ----------------------------------------------------
app.get("/api/admin/docentes", verificarAdmin, (req, res) => {
  db.all(
    "SELECT id, nombre_usuario FROM Usuarios WHERE rol = 'docente' ORDER BY nombre_usuario",
    [],
    (err, rows) => {
      if (err) {
        return res
          .status(500)
          .json({
            success: false,
            message: "Error al obtener docentes: " + err.message,
          });
      }
      res.json({ success: true, docentes: rows });
    }
  );
});

app.get("/api/admin/cursos", verificarAdmin, (req, res) => {
  const sql = `
        SELECT C.id, C.nombre, C.codigo, C.docente_id, U.nombre_usuario AS docente_nombre
        FROM Cursos C
        LEFT JOIN Usuarios U ON C.docente_id = U.id
        ORDER BY C.codigo
    `;
  db.all(sql, [], (err, rows) => {
    if (err) {
      return res
        .status(500)
        .json({
          success: false,
          message: "Error al obtener cursos: " + err.message,
        });
    }
    res.json({ success: true, cursos: rows });
  });
});

app.post("/api/admin/cursos", verificarAdmin, (req, res) => {
  const { nombre, codigo, docente_id } = req.body;

  if (!nombre || !codigo) {
    return res
      .status(400)
      .json({
        success: false,
        message: "Faltan campos obligatorios (nombre, codigo).",
      });
  }

  db.run(
    "INSERT INTO Cursos (nombre, codigo, docente_id) VALUES (?, ?, ?)",
    [nombre, codigo, docente_id || null],
    function (err) {
      if (err) {
        if (err.message.includes("UNIQUE constraint failed")) {
          return res
            .status(409)
            .json({
              success: false,
              message: "Ya existe un curso con ese código.",
            });
        }
        if (err.message.includes("FOREIGN KEY constraint failed")) {
          return res
            .status(400)
            .json({
              success: false,
              message: "El ID de docente proporcionado no es válido.",
            });
        }
        return res
          .status(500)
          .json({
            success: false,
            message: "Error al crear curso: " + err.message,
          });
      }
      res.json({
        success: true,
        message: `Curso "${nombre}" creado con ID: ${this.lastID}`,
      });
    }
  );
});

app.delete("/api/admin/cursos/:id", verificarAdmin, (req, res) => {
  const cursoId = req.params.id;

  db.run("DELETE FROM Cursos WHERE id = ?", [cursoId], function (err) {
    if (err) {
      return res
        .status(500)
        .json({
          success: false,
          message: "Error al eliminar curso: " + err.message,
        });
    }
    if (this.changes > 0) {
      res.json({ success: true, message: "Curso eliminado correctamente." });
    } else {
      res.status(404).json({ success: false, message: "Curso no encontrado." });
    }
  });
});

app.put("/api/admin/cursos/:id", verificarAdmin, (req, res) => {
  const cursoId = req.params.id;
  const { nombre, codigo, docente_id } = req.body;

  if (!nombre || !codigo) {
    return res
      .status(400)
      .json({
        success: false,
        message: "Faltan campos obligatorios (nombre, codigo).",
      });
  }

  db.run(
    "UPDATE Cursos SET nombre = ?, codigo = ?, docente_id = ? WHERE id = ?",
    [nombre, codigo, docente_id || null, cursoId],
    function (err) {
      if (err) {
        if (err.message.includes("UNIQUE constraint failed")) {
          return res
            .status(409)
            .json({
              success: false,
              message: "Ya existe un curso con ese código.",
            });
        }
        if (err.message.includes("FOREIGN KEY constraint failed")) {
          return res
            .status(400)
            .json({
              success: false,
              message: "El ID de docente proporcionado no es válido.",
            });
        }
        return res
          .status(500)
          .json({
            success: false,
            message: "Error al actualizar curso: " + err.message,
          });
      }
      if (this.changes > 0) {
        res.json({
          success: true,
          message: "Curso actualizado correctamente.",
        });
      } else {
        res
          .status(404)
          .json({
            success: false,
            message: "Curso no encontrado o no se hicieron cambios.",
          });
      }
    }
  );
});

// EN server.js

// ----------------------------------------------------
// 7. RUTAS PROTEGIDAS Y GESTIÓN DEL DOCENTE
// ----------------------------------------------------

// 7.1 Obtener mis cursos (MIS-CURSOS) - Usada para la lista principal
// Filtra por C.docente_id, NO por matricula.
app.get("/api/docente/mis-cursos", verificarDocente, (req, res) => {
    const docenteId = req.userId;
    const sql = `
        SELECT 
            C.id, 
            C.nombre, 
            C.codigo,
            COUNT(M.estudiante_id) AS total_estudiantes
        FROM Cursos C
        LEFT JOIN Matriculas M ON C.id = M.curso_id
        WHERE C.docente_id = ? 
        GROUP BY C.id, C.nombre, C.codigo
        ORDER BY C.nombre
    `;

    db.all(sql, [docenteId], (err, rows) => {
        if (err) {
            return res.status(500).json({ success: false, message: "Error al obtener cursos: " + err.message });
        }
        res.json({ success: true, cursos: rows });
    });
});

// 7.2 Obtener la lista de estudiantes matriculados en un curso
app.get("/api/docente/curso/:courseId/estudiantes", verificarDocente, (req, res) => {
    const courseId = req.params.courseId;
    const docenteId = req.userId; // Seguridad: Verifica que el docente es dueño del curso

    const sql = `
        SELECT 
            U.id AS estudiante_id, 
            U.nombre_usuario AS estudiante_nombre, 
            M.id AS matricula_id,
            (
                SELECT COUNT(E.id) 
                FROM Entregas E
                WHERE E.matricula_id = M.id AND E.estado = 'PENDIENTE'
            ) AS entregas_pendientes
        FROM Usuarios U
        JOIN Matriculas M ON U.id = M.estudiante_id
        JOIN Cursos C ON M.curso_id = C.id
        WHERE M.curso_id = ? AND C.docente_id = ?
        ORDER BY U.nombre_usuario
    `;

    db.all(sql, [courseId, docenteId], (err, rows) => {
        if (err) {
            return res.status(500).json({ success: false, message: "Error al obtener estudiantes: " + err.message });
        }
        res.json({ success: true, estudiantes: rows });
    });
});

// 7.2.1 Obtener la lista de estudiantes (matriculados) y su estado de entrega para una evaluación específica.
// Usada por la vista de calificación de entregas.
app.get("/api/docente/curso/:courseId/evaluacion/:evaluacionId/estudiantes", verificarDocente, (req, res) => {
    const courseId = req.params.courseId;
    const evaluacionId = req.params.evaluacionId;
    const docenteId = req.userId; // Seguridad: Verifica que el docente es dueño del curso

    // Primero, verificar que el docente sea el dueño del curso
    const checkOwnershipSQL = "SELECT id FROM Cursos WHERE id = ? AND docente_id = ?";
    db.get(checkOwnershipSQL, [courseId, docenteId], (err, row) => {
        if (err) {
            console.error("Error al verificar propiedad del curso:", err.message);
            return res.status(500).json({ success: false, message: "Error interno del servidor." });
        }
        if (!row) {
            return res.status(403).json({ success: false, message: "Acceso denegado. No es docente de este curso." });
        }

        // Consulta para obtener todos los estudiantes matriculados en el curso,
        // y su estado de entrega (si lo han entregado o no) para la evaluación específica.
        const sql = `
            SELECT 
                U.id AS estudiante_id,
                U.nombre_usuario AS nombre_usuario,
                M.id AS matricula_id,
                E.id AS entrega_id,
                E.nota_final,
                E.estado
            FROM Matriculas M
            JOIN Usuarios U ON M.estudiante_id = U.id
            LEFT JOIN Entregas E ON M.id = E.matricula_id AND E.evaluacion_id = ?
            WHERE M.curso_id = ?
            ORDER BY U.nombre_usuario
        `;

        db.all(sql, [evaluacionId, courseId], (err, rows) => {
            if (err) {
                console.error("Error al obtener estudiantes/entregas:", err.message);
                return res.status(500).json({ success: false, message: "Error al obtener estudiantes y entregas: " + err.message });
            }

            // Procesar las filas para tener un objeto limpio
            const estudiantes = rows.map(row => ({
                estudiante_id: row.estudiante_id,
                nombre_usuario: row.nombre_usuario,
                matricula_id: row.matricula_id,
                entrega_id: row.entrega_id || null, // Puede ser null si no entregó
                nota_final: row.nota_final !== null ? row.nota_final : null,
                estado: row.estado || "NO PRESENTADO"
            }));

            res.json({ success: true, estudiantes: estudiantes });
        });
    });
});

// 7.3 Obtener entregas de un estudiante para un curso (Submissions)
app.get("/api/docente/estudiante/:matriculaId/entregas", verificarDocente, (req, res) => {
    const matriculaId = req.params.matriculaId;
    // La seguridad ya se maneja en el cliente (docente.js) y se asume la integridad de matriculaId.

    const sql = `
        SELECT 
            E.id AS entrega_id, 
            V.nombre AS evaluacion_nombre, 
            V.periodo, 
            E.nota_final, 
            E.estado
        FROM Entregas E
        JOIN Evaluaciones V ON E.evaluacion_id = V.id
        WHERE E.matricula_id = ?
        ORDER BY V.fecha_cierre DESC
    `;

    db.all(sql, [matriculaId], (err, rows) => {
        if (err) {
            return res.status(500).json({ success: false, message: "Error al obtener entregas: " + err.message });
        }
        res.json({ success: true, entregas: rows });
    });
});


// 7.4 Obtener detalles de una entrega para calificar (respuestas del estudiante)
app.get("/api/docente/entrega/:entregaId", verificarDocente, (req, res) => {
    const entregaId = req.params.entregaId;
    // Obtener detalles de la entrega y el curso asociado para referencia
    const sqlEntrega = `
        SELECT 
            E.nota_final, 
            E.estado, 
            V.nombre AS evaluacion_nombre, 
            V.calificacion_total,
            C.id AS curso_id
        FROM Entregas E
        JOIN Evaluaciones V ON E.evaluacion_id = V.id
        JOIN Cursos C ON V.curso_id = C.id
        WHERE E.id = ?
    `;
    db.get(sqlEntrega, [entregaId], (err, entrega) => {
        if (err || !entrega) {
            return res.status(404).json({ success: false, message: "Entrega no encontrada." });
        }
        // Obtener preguntas, opciones y la respuesta del estudiante
        const sqlRespuestas = `
            SELECT 
                P.id AS pregunta_id, 
                P.texto AS pregunta_texto, 
                P.tipo, 
                P.opciones_json,
                P.respuesta_correcta, -- Solo para referencia del docente
                P.calificacion_maxima,
                R.respuesta_texto,
                R.nota_parcial 
            FROM Respuestas R
            JOIN Preguntas P ON R.pregunta_id = P.id
            WHERE R.entrega_id = ?
            ORDER BY P.id
        `;
        db.all(sqlRespuestas, [entregaId], (err, respuestas) => {
            if (err) {
                return res.status(500).json({ success: false, message: "Error al obtener respuestas: " + err.message });
            }

            // Función auxiliar para parsear JSON de forma segura
            function safeParseJSON(jsonString) {
                if (!jsonString || typeof jsonString !== 'string') {
                    return null;
                }
                try {
                    return JSON.parse(jsonString);
                } catch (e) {
                    console.error("Error al parsear JSON:", e.message, "Valor original:", jsonString);
                    return null; // Devuelve null si hay error
                }
            }

            const preguntasFormateadas = respuestas.map(r => ({
                pregunta_id: r.pregunta_id,
                pregunta_texto: r.pregunta_texto,
                tipo: r.tipo,
                // Usa la función segura para parsear opciones_json
                opciones: safeParseJSON(r.opciones_json),
                respuesta_correcta: r.respuesta_correcta,
                calificacion_maxima: r.calificacion_maxima,
                respuesta_estudiante: r.respuesta_texto,
                nota_parcial: r.nota_parcial
            }));

            res.json({ 
                success: true, 
                entrega: {
                    nota_final: entrega.nota_final,
                    estado: entrega.estado,
                    evaluacion_nombre: entrega.evaluacion_nombre,
                    calificacion_total: entrega.calificacion_total,
                    preguntas: preguntasFormateadas
                }
            });
        });
    });
});

// 7.5 Guardar la calificación parcial de una sola pregunta
app.post("/api/docente/pregunta/calificar", verificarDocente, (req, res) => {
    const { entrega_id, pregunta_id, nota_parcial } = req.body;

    if (!entrega_id || !pregunta_id || typeof nota_parcial === 'undefined') {
        return res.status(400).json({ success: false, message: "Faltan datos obligatorios." });
    }

    db.run(
        "UPDATE Respuestas SET nota_parcial = ? WHERE entrega_id = ? AND pregunta_id = ?",
        [nota_parcial, entrega_id, pregunta_id],
        function (err) {
            if (err) {
                return res.status(500).json({ success: false, message: "Error al guardar nota: " + err.message });
            }
            if (this.changes === 0) {
                 return res.status(404).json({ success: false, message: "Respuesta no encontrada." });
            }
            res.json({ success: true, message: "Nota guardada correctamente." });
        }
    );
});


// 7.6 Finalizar calificación y actualizar nota final de la Entrega y Matrícula
app.post("/api/docente/entrega/:entregaId/finalizar", verificarDocente, (req, res) => {
    const entregaId = req.params.entregaId;

    // Iniciar Transacción
    db.serialize(() => {
        db.run("BEGIN TRANSACTION;");
        
        // 1. Calcular la nota total de la entrega (suma de notas_parciales)
        const sqlNotaFinal = `
            SELECT SUM(R.nota_parcial) AS nota_final, E.matricula_id, V.periodo, V.curso_id
            FROM Respuestas R
            JOIN Entregas E ON R.entrega_id = E.id
            JOIN Evaluaciones V ON E.evaluacion_id = V.id
            WHERE E.id = ?
        `;

        db.get(sqlNotaFinal, [entregaId], (err, result) => {
            if (err || !result || result.nota_final === null) {
                db.run("ROLLBACK;");
                return res.status(500).json({ success: false, message: "Error al calcular la nota final: " + (err ? err.message : "Suma nula.") });
            }

            const notaFinal = result.nota_final || 0;
            const matriculaId = result.matricula_id;
            const periodo = result.periodo;
            const cursoId = result.curso_id;

            // 2. Actualizar la nota final y el estado de la Entrega
            db.run(
                "UPDATE Entregas SET nota_final = ?, estado = 'CALIFICADO' WHERE id = ?",
                [notaFinal, entregaId],
                function (err) {
                    if (err) {
                        db.run("ROLLBACK;");
                        return res.status(500).json({ success: false, message: "Error al actualizar la entrega: " + err.message });
                    }
                    
                    // 3. Insertar/Actualizar la nota en la tabla Calificaciones
                    db.run(
                        `INSERT INTO Calificaciones (matricula_id, periodo, nota) 
                         VALUES (?, ?, ?)
                         ON CONFLICT(matricula_id, periodo) DO UPDATE SET nota = excluded.nota;`,
                        [matriculaId, periodo, notaFinal],
                        function (err) {
                            if (err) {
                                db.run("ROLLBACK;");
                                return res.status(500).json({ success: false, message: "Error al guardar la calificación final: " + err.message });
                            }

                            // 4. Compromiso de la Transacción
                            db.run("COMMIT;", (err) => {
                                if (err) {
                                    return res.status(500).json({ success: false, message: "Error de transacción al finalizar." });
                                }
                                res.json({ success: true, message: `Calificación final (${notaFinal.toFixed(2)}) guardada con éxito.` });
                            });
                        }
                    );
                }
            );
        });
    });
});

// 7.6.1 Obtener la configuración de una evaluación específica para un curso.
app.get("/api/docente/curso/:courseId/evaluacion/:tipo", verificarDocente, (req, res) => {
    const courseId = req.params.courseId;
    const tipo = req.params.tipo;
    const docenteId = req.userId; // Seguridad: Verifica que el docente es dueño del curso

    // Primero, verificar que el docente sea el dueño del curso
    const checkOwnershipSQL = "SELECT id FROM Cursos WHERE id = ? AND docente_id = ?";
    db.get(checkOwnershipSQL, [courseId, docenteId], (err, row) => {
        if (err) {
            console.error("Error al verificar propiedad del curso:", err.message);
            return res.status(500).json({ success: false, message: "Error interno del servidor." });
        }
        if (!row) {
            return res.status(403).json({ success: false, message: "Acceso denegado. No es docente de este curso." });
        }

        // Consulta para obtener la configuración de la evaluación y sus preguntas
        const sqlEvaluacion = `
            SELECT 
                E.id AS evaluacion_id,
                E.tipo,
                E.unidad,
                E.tiempo_minutos,
                E.limite_preguntas,
                E.fecha_apertura,
                E.hora_apertura,
                E.fecha_cierre,
                E.hora_cierre
            FROM Evaluaciones E
            WHERE E.curso_id = ? AND E.tipo = ?
        `;
        db.get(sqlEvaluacion, [courseId, tipo], (err, evaluacion) => {
            if (err) {
                console.error("Error al obtener evaluación:", err.message);
                return res.status(500).json({ success: false, message: "Error al obtener la evaluación: " + err.message });
            }
            if (!evaluacion) {
                // Si no existe la evaluación, devolvemos un 404 con un mensaje claro
                return res.status(404).json({ success: false, message: `No hay una configuración previa para ${tipo}. Puede crearla ahora.` });
            }

            // Consulta para obtener las preguntas de la evaluación
            const sqlPreguntas = `
                SELECT 
                    id AS pregunta_id,
                    texto,
                    tipo,
                    opciones_json,
                    respuesta_correcta,
                    calificacion_maxima
                FROM Preguntas
                WHERE evaluacion_id = ?
                ORDER BY id
            `;
            db.all(sqlPreguntas, [evaluacion.evaluacion_id], (err, preguntas) => {
                if (err) {
                    console.error("Error al obtener preguntas:", err.message);
                    return res.status(500).json({ success: false, message: "Error al obtener las preguntas: " + err.message });
                }

                // Formatear las preguntas para el cliente
                const preguntasFormateadas = preguntas.map(p => ({
                    pregunta_id: p.pregunta_id,
                    texto: p.texto,
                    tipo: p.tipo,
                    opciones: p.opciones_json ? JSON.parse(p.opciones_json) : null,
                    respuesta_correcta: p.respuesta_correcta,
                    calificacion_maxima: p.calificacion_maxima
                }));

                res.json({
                    success: true,
                    evaluacion: {
                        ...evaluacion,
                        preguntas: preguntasFormateadas
                    }
                });
            });
        });
    });
});

// 7.6.2 Guardar o actualizar la configuración completa de una evaluación (incluyendo preguntas)
app.post(
  "/api/docente/curso/:courseId/evaluacion",
  verificarDocente,
  (req, res) => {
    const courseId = req.params.courseId;
    const docenteId = req.userId; // Seguridad: Verifica que el docente es dueño del curso
    const {
      tipo,
      tiempo_minutos,
      fecha_apertura,
      hora_apertura,
      fecha_cierre,
      hora_cierre,
      unidad,
      limite_preguntas,
      preguntas,
    } = req.body;

    // Validación básica
    if (
      !tipo ||
      !tiempo_minutos ||
      !fecha_apertura ||
      !hora_apertura ||
      !fecha_cierre ||
      !hora_cierre ||
      !unidad ||
      !limite_preguntas ||
      !Array.isArray(preguntas)
    ) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Datos incompletos o inválidos para guardar la evaluación.",
        });
    }

    // Verificar que el docente sea el dueño del curso
    const checkOwnershipSQL =
      "SELECT id FROM Cursos WHERE id = ? AND docente_id = ?";
    db.get(checkOwnershipSQL, [courseId, docenteId], (err, row) => {
      if (err) {
        console.error("Error al verificar propiedad del curso:", err.message);
        return res
          .status(500)
          .json({ success: false, message: "Error interno del servidor." });
      }
      if (!row) {
        return res
          .status(403)
          .json({
            success: false,
            message: "Acceso denegado. No es docente de este curso.",
          });
      }

      // Iniciar Transacción
      db.serialize(() => {
        db.run("BEGIN TRANSACTION;");

        // 1. Verificar si ya existe una evaluación con este tipo y curso
        const sqlCheckEvaluacion =
          "SELECT id FROM Evaluaciones WHERE curso_id = ? AND tipo = ?";
        db.get(
          sqlCheckEvaluacion,
          [courseId, tipo],
          (err, existingEvaluacion) => {
            if (err) {
              db.run("ROLLBACK;");
              return res
                .status(500)
                .json({
                  success: false,
                  message:
                    "Error al verificar evaluación existente: " + err.message,
                });
            }

            let evaluacionId = null;
            let isUpdate = false;

            if (existingEvaluacion) {
              // Actualizar la evaluación existente
              const sqlUpdateEvaluacion = `
                        UPDATE Evaluaciones 
                        SET unidad = ?, tiempo_minutos = ?, limite_preguntas = ?, fecha_apertura = ?, hora_apertura = ?, fecha_cierre = ?, hora_cierre = ?
                        WHERE id = ?
                    `;
              db.run(
                sqlUpdateEvaluacion,
                [
                  unidad,
                  tiempo_minutos,
                  limite_preguntas,
                  fecha_apertura,
                  hora_apertura,
                  fecha_cierre,
                  hora_cierre,
                  existingEvaluacion.id,
                ],
                function (err) {
                  if (err) {
                    db.run("ROLLBACK;");
                    return res
                      .status(500)
                      .json({
                        success: false,
                        message:
                          "Error al actualizar la evaluación: " + err.message,
                      });
                  }
                  evaluacionId = existingEvaluacion.id;
                  isUpdate = true;
                  processPreguntas();
                }
              );
            } else {
              // Crear una nueva evaluación
              const sqlInsertEvaluacion = `
                        INSERT INTO Evaluaciones (curso_id, tipo, unidad, tiempo_minutos, limite_preguntas, fecha_apertura, hora_apertura, fecha_cierre, hora_cierre)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `;
              db.run(
                sqlInsertEvaluacion,
                [
                  courseId,
                  tipo,
                  unidad,
                  tiempo_minutos,
                  limite_preguntas,
                  fecha_apertura,
                  hora_apertura,
                  fecha_cierre,
                  hora_cierre,
                ],
                function (err) {
                  if (err) {
                    db.run("ROLLBACK;");
                    return res
                      .status(500)
                      .json({
                        success: false,
                        message: "Error al crear la evaluación: " + err.message,
                      });
                  }
                  evaluacionId = this.lastID;
                  processPreguntas();
                }
              );
            }

            // Función para procesar las preguntas
            function processPreguntas() {
              // 2. Eliminar todas las preguntas anteriores si estamos actualizando
              if (isUpdate) {
                const sqlDeletePreguntas =
                  "DELETE FROM Preguntas WHERE evaluacion_id = ?";
                db.run(sqlDeletePreguntas, [evaluacionId], function (err) {
                  if (err) {
                    db.run("ROLLBACK;");
                    return res
                      .status(500)
                      .json({
                        success: false,
                        message:
                          "Error al eliminar preguntas anteriores: " +
                          err.message,
                      });
                  }
                  insertNewPreguntas();
                });
              } else {
                // Si es una nueva evaluación, simplemente insertar las preguntas
                insertNewPreguntas();
              }
            }

            // Función para insertar las nuevas preguntas
            function insertNewPreguntas() {
              let successfulInserts = 0;
              let errorOccurred = false;

              // Insertar cada pregunta
              preguntas.forEach((pregunta, index) => {
                if (errorOccurred) return;

                const {
                  texto,
                  tipo: tipoPregunta,
                  opciones,
                  respuesta_correcta,
                  calificacion_maxima,
                } = pregunta;

                // Para preguntas abiertas, asegurar que opciones y respuesta_correcta sean nulos
                const opcionesJson =
                  tipoPregunta === "abierta"
                    ? null
                    : JSON.stringify(opciones || []);
                const correcta =
                  tipoPregunta === "abierta" ? null : respuesta_correcta;

                const sqlInsertPregunta = `
                            INSERT INTO Preguntas (evaluacion_id, texto, tipo, opciones_json, respuesta_correcta, calificacion_maxima)
                            VALUES (?, ?, ?, ?, ?, ?)
                        `;
                db.run(
                  sqlInsertPregunta,
                  [
                    evaluacionId,
                    texto,
                    tipoPregunta,
                    opcionesJson,
                    correcta,
                    calificacion_maxima,
                  ],
                  function (err) {
                    if (err) {
                      errorOccurred = true;
                      db.run("ROLLBACK;");
                      return res
                        .status(500)
                        .json({
                          success: false,
                          message:
                            "Error al guardar una pregunta: " + err.message,
                        });
                    }
                    successfulInserts++;

                    // Si todas las inserciones se completaron sin error
                    if (
                      successfulInserts === preguntas.length &&
                      !errorOccurred
                    ) {
                      // 3. Compromiso de la Transacción
                      db.run("COMMIT;", (err) => {
                        if (err) {
                          console.error("Error COMMIT:", err.message);
                          return res
                            .status(500)
                            .json({
                              success: false,
                              message:
                                "Error de transacción al finalizar la evaluación.",
                            });
                        }
                        const action = isUpdate ? "actualizada" : "creada";
                        res.json({
                          success: true,
                          message: `Evaluación ${tipo} ${action} con éxito.`,
                        });
                      });
                    }
                  }
                );
              });

              // Caso borde: 0 preguntas
              if (preguntas.length === 0 && !errorOccurred) {
                db.run("COMMIT;", (err) => {
                  if (err) {
                    return res
                      .status(500)
                      .json({
                        success: false,
                        message:
                          "Error de transacción al finalizar la evaluación vacía.",
                      });
                  }
                  const action = isUpdate ? "actualizada" : "creada";
                  res.json({
                    success: true,
                    message: `Evaluación ${tipo} ${action} con éxito (sin preguntas).`,
                  });
                });
              }
            }
          }
        );
      });
    });
  }
);

// 7.7 Obtener calificaciones de todos los estudiantes de un curso (para la vista de gestión de calificaciones del docente)
app.get(
  "/api/docente/curso/:courseId/calificaciones",
  verificarDocente,
  (req, res) => {
    const courseId = req.params.courseId;
    const docenteId = req.userId; // Seguridad: Verifica que el docente es dueño del curso

    // Primero, verificar que el docente sea el dueño del curso
    const checkOwnershipSQL =
      "SELECT id FROM Cursos WHERE id = ? AND docente_id = ?";
    db.get(checkOwnershipSQL, [courseId, docenteId], (err, row) => {
      if (err) {
        console.error("Error al verificar propiedad del curso:", err.message);
        return res
          .status(500)
          .json({ success: false, message: "Error interno del servidor." });
      }
      if (!row) {
        return res.status(403).json({
          success: false,
          message: "Acceso denegado. No es docente de este curso.",
        });
      }

      // Consulta para obtener estudiantes y sus calificaciones por periodo
      const sql = `
        SELECT 
            U.nombre_usuario,
            M.id AS matricula_id,
            CASE 
                WHEN COUNT(C.id) > 0 THEN json_group_object(C.periodo, C.nota)
                ELSE NULL
            END AS calificaciones_json
        FROM Matriculas M
        JOIN Usuarios U ON M.estudiante_id = U.id
        LEFT JOIN Calificaciones C ON M.id = C.matricula_id AND C.periodo IS NOT NULL AND C.nota IS NOT NULL
        WHERE M.curso_id = ?
        GROUP BY M.id, U.nombre_usuario
        ORDER BY U.nombre_usuario
      `;

      db.all(sql, [courseId], (err, rows) => {
        if (err) {
          console.error("Error al obtener calificaciones:", err.message);
          return res.status(500).json({
            success: false,
            message: "Error al obtener calificaciones: " + err.message,
          });
        }

        // Procesar las filas para convertir el JSON de calificaciones en un objeto
        const estudiantes = rows.map((row) => ({
          nombre_usuario: row.nombre_usuario,
          matricula_id: row.matricula_id,
          // Parsear el JSON de calificaciones de forma segura
          calificaciones: row.calificaciones_json
            ? safeParseJSON(row.calificaciones_json)
            : {},
        }));

        res.json({ success: true, estudiantes: estudiantes });
      });
    });
  }
);

// 7.7.1 Guardar o actualizar una calificación general (no asociada a una entrega específica)
// Usada por el botón "Guardar" en la vista de gestión de calificaciones general.
app.post("/api/docente/calificacion", verificarDocente, (req, res) => {
    const docenteId = req.userId;
    const { matricula_id, nota, periodo } = req.body;

    // Validación básica
    if (!matricula_id || typeof nota === 'undefined' || nota === null || isNaN(nota) || nota < 0.0 || nota > 5.0 || !periodo) {
        return res.status(400).json({ success: false, message: "Datos incompletos o inválidos para guardar la calificación." });
    }

    // Verificar que la matrícula pertenece a un curso del docente
    const checkOwnershipSQL = `
        SELECT M.id
        FROM Matriculas M
        JOIN Cursos C ON M.curso_id = C.id
        WHERE M.id = ? AND C.docente_id = ?
    `;

    db.get(checkOwnershipSQL, [matricula_id, docenteId], (err, row) => {
        if (err) {
            console.error("Error al verificar propiedad de la matrícula:", err.message);
            return res.status(500).json({ success: false, message: "Error interno del servidor." });
        }
        if (!row) {
            return res.status(403).json({ success: false, message: "Acceso denegado. No puede calificar a este estudiante." });
        }

        // Insertar o actualizar la calificación
        const sql = `
            INSERT INTO Calificaciones (matricula_id, periodo, nota)
            VALUES (?, ?, ?)
            ON CONFLICT(matricula_id, periodo) DO UPDATE SET nota = excluded.nota;
        `;

        db.run(sql, [matricula_id, periodo, nota], function (err) {
            if (err) {
                console.error("Error al guardar la calificación:", err.message);
                return res.status(500).json({ success: false, message: "Error al guardar la calificación: " + err.message });
            }
            res.json({ success: true, message: `Calificación de ${nota.toFixed(2)} guardada para el periodo ${periodo}.` });
        });
    });
});

// ----------------------------------------------------
// 8. RUTAS PROTEGIDAS Y GESTIÓN DEL ESTUDIANTE
// ----------------------------------------------------

// 8.1 Obtener mis cursos (MIS-CURSOS) - Usada para la lista principal
app.get("/api/estudiante/mis-cursos", verificarEstudiante, (req, res) => {
    const estudianteId = req.userId;
    const sql = `
        SELECT 
            C.id, 
            C.nombre, 
            C.codigo, 
            U.nombre_usuario AS docente_nombre
        FROM Cursos C
        JOIN Matriculas M ON C.id = M.curso_id
        JOIN Usuarios U ON C.docente_id = U.id
        WHERE M.estudiante_id = ?
    `;

    db.all(sql, [estudianteId], (err, rows) => {
        if (err) {
            return res.status(500).json({ success: false, message: "Error al obtener cursos: " + err.message });
        }
        res.json({ success: true, cursos: rows });
    });
});

// 8.2 Obtener calificaciones para un curso específico
app.get("/api/estudiante/curso/:courseId/calificaciones", verificarEstudiante, (req, res) => {
    const estudianteId = req.userId;
    const courseId = req.params.courseId;

    const sql = `
        SELECT 
            T1.periodo, 
            T1.nota 
        FROM Calificaciones T1
        JOIN Matriculas M ON T1.matricula_id = M.id
        WHERE M.estudiante_id = ? AND M.curso_id = ?
    `;

    db.all(sql, [estudianteId, courseId], (err, rows) => {
        if (err) {
            return res.status(500).json({ success: false, message: "Error al obtener calificaciones: " + err.message });
        }

        const calificaciones = {};
        rows.forEach(row => {
            calificaciones[row.periodo] = row.nota;
        });

        res.json({ success: true, calificaciones: calificaciones });
    });
});

// 8.3 Obtener lista de evaluaciones disponibles para un curso
app.get("/api/estudiante/curso/:courseId/evaluaciones", verificarEstudiante, (req, res) => {
    const estudianteId = req.userId;
    const courseId = req.params.courseId;

    // Consulta con el JOIN a Entregas para saber si ya se presentó
    const sql = `
        SELECT 
            E.*, 
            (SELECT COUNT(*) FROM Entregas ET 
             JOIN Matriculas M ON ET.matricula_id = M.id
             WHERE ET.evaluacion_id = E.id AND M.estudiante_id = ? AND M.curso_id = ?
            ) AS has_submitted_count
        FROM Evaluaciones E
        WHERE E.curso_id = ?
        ORDER BY E.fecha_cierre DESC, E.hora_cierre DESC
    `;

    db.all(sql, [estudianteId, courseId, courseId], (err, rows) => {
        if (err) {
            return res.status(500).json({ success: false, message: "Error al obtener evaluaciones: " + err.message });
        }

        const evaluaciones = rows.map(row => ({
            ...row,
            has_submitted: row.has_submitted_count > 0, // Añade el flag booleano
        }));

        res.json({ success: true, evaluaciones });
    });
});

// 8.4 Obtener detalles de una evaluación (Preguntas y Opciones)
app.get("/api/estudiante/evaluacion/:evaluacionId", verificarEstudiante, (req, res) => {
    const evaluacionId = req.params.evaluacionId;

    db.get("SELECT curso_id, tiempo_minutos FROM Evaluaciones WHERE id = ?", [evaluacionId], (err, evaluacion) => {
        if (err || !evaluacion) {
            return res.status(404).json({ success: false, message: "Evaluación no encontrada." });
        }

        const sqlPreguntas = `
            SELECT 
                id, 
                texto, 
                tipo, 
                opciones_json, 
                calificacion_maxima
            FROM Preguntas 
            WHERE evaluacion_id = ?
            ORDER BY RANDOM() 
            LIMIT (SELECT limite_preguntas FROM Evaluaciones WHERE id = ?)
        `;

        db.all(sqlPreguntas, [evaluacionId, evaluacionId], (err, preguntas) => {
            if (err) {
                return res.status(500).json({ success: false, message: "Error al obtener preguntas: " + err.message });
            }

            const preguntasFormateadas = preguntas.map(p => ({
                id: p.id,
                texto: p.texto,
                tipo: p.tipo === 'multiple_choice' ? 'Selección Múltiple' : 'Abierta',
                opciones: p.opciones_json ? JSON.parse(p.opciones_json) : null,
                calificacion_maxima: p.calificacion_maxima
            }));

            res.json({ 
                success: true, 
                evaluacion: {
                    tiempo_minutos: evaluacion.tiempo_minutos,
                    preguntas: preguntasFormateadas 
                }
            });
        });
    });
});


// 8.5 Enviar respuestas de la evaluación (Lógica Transaccional)
app.post("/api/estudiante/evaluacion/:evaluacionId/submit", verificarEstudiante, (req, res) => {
    const estudianteId = req.userId;
    const evaluacionId = req.params.evaluacionId;
    const { answers, course_id } = req.body;

    if (!answers || answers.length === 0 || !course_id) {
        return res.status(400).json({ success: false, message: "Datos de respuesta incompletos." });
    }

    db.get("SELECT id FROM Matriculas WHERE estudiante_id = ? AND curso_id = ?", [estudianteId, course_id], (err, matricula) => {
        if (err || !matricula) {
            return res.status(404).json({ success: false, message: "Matrícula no encontrada para este curso." });
        }
        
        const matriculaId = matricula.id;

        // 1. Verificar si ya existe una entrega
        db.get("SELECT id FROM Entregas WHERE matricula_id = ? AND evaluacion_id = ?", [matriculaId, evaluacionId], (err, existingEntrega) => {
            if (err) {
                return res.status(500).json({ success: false, message: "Error al verificar entrega existente: " + err.message });
            }
            if (existingEntrega) {
                return res.status(409).json({ success: false, message: "Ya existe una entrega para esta evaluación." });
            }

            // Iniciar Transacción
            db.serialize(() => {
                db.run("BEGIN TRANSACTION;");

                // 2. Insertar la nueva entrega (inicialmente con nota 0.0 y PENDIENTE)
                db.run(
                    "INSERT INTO Entregas (matricula_id, evaluacion_id, nota_final, estado) VALUES (?, ?, 0.0, 'PENDIENTE')",
                    [matriculaId, evaluacionId],
                    function (err) {
                        if (err) {
                            db.run("ROLLBACK;");
                            return res.status(500).json({ success: false, message: "Error al crear la entrega: " + err.message });
                        }
                        const entregaId = this.lastID;
                        
                        let successfulInserts = 0;
                        let errorOccurred = false;
                        const totalAnswers = answers.length;
                        
                        // 3. Insertar todas las respuestas
                        answers.forEach(answer => {
                            if (errorOccurred) return;

                            db.run(
                                "INSERT INTO Respuestas (entrega_id, pregunta_id, respuesta_texto) VALUES (?, ?, ?)",
                                [entregaId, answer.question_id, answer.answer_text || ''],
                                function (err) {
                                    if (err) {
                                        errorOccurred = true;
                                        db.run("ROLLBACK;");
                                        return res.status(500).json({ success: false, message: "Error al guardar una respuesta: " + err.message });
                                    }
                                    successfulInserts++;

                                    // Si todas las inserciones se completaron sin error
                                    if (successfulInserts === totalAnswers && !errorOccurred) {
                                        // 4. Compromiso de la Transacción
                                        db.run("COMMIT;", (err) => {
                                            if (err) {
                                                console.error("Error COMMIT:", err.message);
                                                return res.status(500).json({ success: false, message: "Error de transacción al finalizar la entrega." });
                                            }
                                            res.json({ success: true, message: "Respuestas entregadas con éxito. Pendiente de calificación del docente." });
                                        });
                                    }
                                }
                            );
                        });

                        if (totalAnswers === 0 && !errorOccurred) {
                             // Caso borde: 0 respuestas, commit de la entrega vacía.
                            db.run("COMMIT;", (err) => {
                                if (err) {
                                    return res.status(500).json({ success: false, message: "Error de transacción al finalizar la entrega vacía." });
                                }
                                res.json({ success: true, message: "Entrega vacía registrada con éxito." });
                            });
                        }
                    }
                );
            });
        });
    });
});

// ----------------------------------------------------
// 9. RUTAS DE GESTIÓN DE MATRÍCULAS (ADMIN)
// ----------------------------------------------------

app.get("/api/admin/estudiantes", verificarAdmin, (req, res) => {
  db.all(
    "SELECT id, nombre_usuario FROM Usuarios WHERE rol = 'estudiante' ORDER BY nombre_usuario",
    [],
    (err, rows) => {
      if (err) {
        return res
          .status(500)
          .json({
            success: false,
            message: "Error al obtener estudiantes: " + err.message,
          });
      }
      res.json({ success: true, estudiantes: rows });
    }
  );
});

app.post("/api/admin/matriculas", verificarAdmin, (req, res) => {
  const { estudiante_id, curso_id } = req.body;

  if (!estudiante_id || !curso_id) {
    return res
      .status(400)
      .json({
        success: false,
        message: "Faltan campos obligatorios (estudiante_id, curso_id).",
      });
  }

  db.run(
    "INSERT INTO Matriculas (estudiante_id, curso_id) VALUES (?, ?)",
    [estudiante_id, curso_id],
    function (err) {
      if (err) {
        if (err.message.includes("UNIQUE constraint failed")) {
          return res
            .status(409)
            .json({
              success: false,
              message: "El estudiante ya está matriculado en este curso.",
            });
        }
        if (err.message.includes("FOREIGN KEY constraint failed")) {
          return res
            .status(400)
            .json({
              success: false,
              message: "ID de estudiante o curso no válido.",
            });
        }
        return res
          .status(500)
          .json({
            success: false,
            message: "Error al matricular estudiante: " + err.message,
          });
      }
      res.json({
        success: true,
        message: `Estudiante matriculado correctamente. ID de Matrícula: ${this.lastID}`,
      });
    }
  );
});

app.get("/api/admin/reporte-matriculas", verificarAdmin, (req, res) => {
  const sqlCursos = `
        SELECT 
            C.id AS curso_id, 
            C.nombre AS curso_nombre,
            C.codigo AS curso_codigo,
            COUNT(M.estudiante_id) AS total_estudiantes
        FROM Cursos C
        LEFT JOIN Matriculas M ON C.id = M.curso_id
        GROUP BY C.id, C.nombre, C.codigo
        ORDER BY C.nombre;
    `;

  db.all(sqlCursos, [], (err, cursos) => {
    if (err) {
      console.error("Error al generar reporte de cursos:", err.message);
      return res.status(500).json({
        success: false,
        message: "Error al cargar el reporte de matrículas: " + err.message,
      });
    }

    const sqlDetalle = `
            SELECT 
                M.curso_id,
                U.id AS estudiante_id,
                U.nombre_usuario AS estudiante_nombre
            FROM Matriculas M
            JOIN Usuarios U ON M.estudiante_id = U.id
            ORDER BY M.curso_id, U.nombre_usuario;
        `;

    db.all(sqlDetalle, [], (err, detalles) => {
      if (err) {
        console.error("Error al obtener detalle de estudiantes:", err.message);
        return res.status(500).json({
          success: false,
          message: "Error al obtener el detalle de estudiantes: " + err.message,
        });
      }

      const detallePorCurso = detalles.reduce((acc, curr) => {
        const cursoId = curr.curso_id;
        if (!acc[cursoId]) {
          acc[cursoId] = [];
        }
        acc[cursoId].push({
          id: curr.estudiante_id,
          nombre_usuario: curr.estudiante_nombre,
        });
        return acc;
      }, {});

      const reporteFinal = cursos.map((curso) => ({
        ...curso,
        estudiantes: detallePorCurso[curso.curso_id] || [],
      }));

      res.json({ success: true, reporte: reporteFinal });
    });
  });
});

app.delete("/api/admin/matriculas", verificarAdmin, (req, res) => {
  const { estudiante_id, curso_id } = req.body;

  if (!estudiante_id || !curso_id) {
    return res
      .status(400)
      .json({
        success: false,
        message: "Faltan campos obligatorios (estudiante_id, curso_id).",
      });
  }

  db.run(
    "DELETE FROM Matriculas WHERE estudiante_id = ? AND curso_id = ?",
    [estudiante_id, curso_id],
    function (err) {
      if (err) {
        return res
          .status(500)
          .json({
            success: false,
            message: "Error al desmatricular: " + err.message,
          });
      }
      if (this.changes > 0) {
        res.json({
          success: true,
          message: "Estudiante desmatriculado correctamente.",
        });
      } else {
        res
          .status(404)
          .json({ success: false, message: "Matrícula no encontrada." });
      }
    }
  );
});

// ----------------------------------------------------
// 10. INICIO DEL SERVIDOR
// ----------------------------------------------------
app.listen(PORT, () => {
  console.log(`Servidor Node.js corriendo en http://localhost:${PORT}`);
  console.log(`Página de login: http://localhost:${PORT}/login.html`);
  console.log(`Credenciales de prueba: user: admin, pass: 12345`);
});