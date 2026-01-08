document.addEventListener("DOMContentLoaded", () => {
  const userId = localStorage.getItem("userId");
  const userRole = localStorage.getItem("userRole");
  const welcomeText = document.getElementById("welcomeText"); // --- Referencias a Vistas Principales ---
  const courseListCard = document.getElementById("courseListCard");
  const gradesCard = document.getElementById("gradesCard");
  const evaluationCard = document.getElementById("evaluationCard"); // 🚨 NUEVAS VISTAS
  const submissionListCard = document.getElementById("submissionListCard");
  const gradeSubmissionCard = document.getElementById("gradeSubmissionCard"); // --- Referencias de Gestión de Calificaciones (Existente) ---
  const courseList = document.getElementById("courseList");
  const courseTitle = document.getElementById("courseTitle");
  const studentGradeBody = document.getElementById("studentGradeBody");
  const gradePeriodSelect = document.getElementById("gradePeriod");
  const gradeMessage = document.getElementById("gradeMessage"); // 🚨 NUEVOS BOTONES EN GRADESCARD

  const gradeSubmissionsBtn = document.getElementById("gradeSubmissionsBtn"); // --- Referencias de Gestión de Evaluaciones (NUEVO) ---
  const evalCourseTitle = document.getElementById("evalCourseTitle");
  const evalTypeSelect = document.getElementById("evalType");
  const evalTimeInput = document.getElementById("evalTime");
  const evalDateInput = document.getElementById("evalDate");
  const evalTimeOpenInput = document.getElementById("evalTimeOpen");
  // VVVV --- REFERENCIAS AÑADIDAS PARA CIERRE DE EVALUACIÓN --- VVVV
  const evalDateCloseInput = document.getElementById("evalDateClose"); // 👈 AÑADIDO
  const evalTimeCloseInput = document.getElementById("evalTimeClose"); // 👈 AÑADIDO
  // ^^^^ ---------------------------------------------------- ^^^^

  const evalUnitInput = document.getElementById("evalUnit");
  const questionCountInput = document.getElementById("questionCount");
  const questionsContainer = document.getElementById("questionsContainer");
  const evalConfigMessage = document.getElementById("evalConfigMessage");
  const manageEvaluationsBtn = document.getElementById("manageEvaluationsBtn");
  const addQuestionBtn = document.getElementById("addQuestionBtn");
  const saveEvaluationBtn = document.getElementById("saveEvaluationBtn"); // --- Referencias de Lista de Entregas (NUEVO: submissionListCard) ---

  const submissionListTitle = document.getElementById("submissionListTitle");
  const submissionEvalSelect = document.getElementById("submissionEvalSelect");
  const submissionTableBody = document.getElementById("submissionTableBody");
  const submissionListMessage = document.getElementById(
    "submissionListMessage"
  );
  const backFromSubmissionsBtn = document.getElementById(
    "backFromSubmissionsBtn"
  ); // --- Referencias de Calificación (NUEVO: gradeSubmissionCard) ---

  const gradeSubmissionTitle = document.getElementById("gradeSubmissionTitle");
  const studentSubmissionInfo = document.getElementById(
    "studentSubmissionInfo"
  );
  const gradeSubmissionContainer = document.getElementById(
    "gradeSubmissionContainer"
  );
  const finalSubmissionGrade = document.getElementById("finalSubmissionGrade");
  const saveSubmissionGradeBtn = document.getElementById(
    "saveSubmissionGradeBtn"
  );
  const backToSubmissionsBtn = document.getElementById("backToSubmissionsBtn");
  const finalGradeMessage = document.getElementById("finalGradeMessage"); // 🚨 NUEVAS REFERENCIAS PARA EL MODAL

  const modal = document.getElementById("customModal");
  const modalMessage = document.getElementById("modalMessage");
  const closeBtn = document.querySelector(".modal-content .close-btn"); // --- Referencias Comunes ---

  const logoutBtn = document.getElementById("logoutBtn");
  const backToCoursesBtn = document.getElementById("backToCoursesBtn");
  const backToGradesBtn = document.getElementById("backToGradesBtn");

  let currentCourseId = null;
  let currentCourseName = null;
  let currentSubmissionId = null; // 🚨 NUEVA variable de estado
  let currentEvalTipo = null; // 🚨 NUEVA variable de estado
  const MAX_QUESTIONS = 50;  // ==================================================== // 📢 FUNCIÓN DE MODAL PERSONALIZADO (POP-UP) // ====================================================
  /**
   * Muestra una ventana emergente personalizada con un mensaje y un tipo.
   * @param {string} message - El mensaje a mostrar.
   * @param {'success'|'error'|'warning'|'info'} type - El tipo de mensaje para el estilo.
   */

  function showModalMessage(message, type = "success") {
    modalMessage.innerHTML = "";
    let icon = "";
    let title = "";
    let colorClass = "";

    if (type === "success") {
      icon = '<i class="fas fa-check-circle"></i>';
      title = "¡Éxito!";
      colorClass = "modal-success";
    } else if (type === "error") {
      icon = '<i class="fas fa-times-circle"></i>';
      title = "¡Error!";
      colorClass = "modal-error";
    } else if (type === "warning") {
      icon = '<i class="fas fa-exclamation-triangle"></i>';
      title = "Advertencia";
      colorClass = "modal-warning";
    } else {
      icon = '<i class="fas fa-info-circle"></i>';
      title = "Información";
      colorClass = "modal-info";
    } // Inyecta el contenido formateado
    modalMessage.innerHTML = `
            <div class="${colorClass} modal-body-content">
                <h3 style="margin-top: 0; display: flex; align-items: center; justify-content: center; gap: 10px;">
                    ${icon} ${title}
                </h3>
                <p>${message}</p>
            </div>
        `;
    modal.style.display = "block";
  } // 🚨 Eventos para cerrar el modal

  closeBtn.onclick = function () {
    modal.style.display = "none";
  };
  window.onclick = function (event) {
    if (event.target == modal) {
      modal.style.display = "none";
    }
  }; // ==================================================== // 1. Verificación y Redirección de Acceso // ====================================================

  if (userRole !== "docente" || !userId) {
    alert("Acceso no autorizado. Redirigiendo al login.");
    localStorage.clear();
    window.location.href = "/login.html";
    return;
  }
  welcomeText.textContent = `Bienvenido, ${
    localStorage.getItem("username") || "Docente"
  }`; // ==================================================== // 2. Cargar Mis Cursos (READ) // ====================================================

  async function loadMyCourses() {
    courseListCard.style.display = "block";
    gradesCard.style.display = "none";
    evaluationCard.style.display = "none";
    submissionListCard.style.display = "none"; // Ocultar nuevas vistas
    gradeSubmissionCard.style.display = "none"; // Ocultar nuevas vistas
    try {
      const response = await fetch("/api/docente/mis-cursos", {
        headers: {
          "X-User-Role": userRole,
          "X-User-Id": userId,
        },
      });
      const data = await response.json();

      courseList.innerHTML = "";

      if (data.success && data.cursos.length > 0) {
        data.cursos.forEach((course) => {
          const button = document.createElement("button");
          button.textContent = `${course.codigo} - ${course.nombre}`;
          button.onclick = () =>
            showGradesManagement(
              course.id,
              `${course.codigo} - ${course.nombre}`
            );
          courseList.appendChild(button);
        });
      } else {
        courseList.innerHTML = `<p>No tiene cursos asignados.</p>`;
      }
    } catch (error) {
      console.error("Error de conexión:", error);
      courseList.innerHTML = `<p class="alert-message alert-error">Error de conexión con el servidor.</p>`;
    }
  } // ==================================================== // 3. Mostrar Gestión de Calificaciones (READ - Detalle) // ====================================================

  async function showGradesManagement(courseId, courseName) {
    currentCourseId = courseId;
    currentCourseName = courseName;
    courseTitle.textContent = `Gestión de Calificaciones para: ${courseName}`;
    courseListCard.style.display = "none";
    gradesCard.style.display = "block";
    evaluationCard.style.display = "none";
    submissionListCard.style.display = "none"; // 🚨 Ocultar nuevas vistas
    gradeSubmissionCard.style.display = "none"; // 🚨 Ocultar nuevas vistas
    gradeMessage.style.display = "none";
    loadCourseGrades();
  } // Función para cargar los estudiantes y sus notas (EXISTENTE)
  async function loadCourseGrades() {
    studentGradeBody.innerHTML =
      '<tr><td colspan="4">Cargando estudiantes...</td></tr>';
    const selectedPeriod = gradePeriodSelect.value;

    try {
      const response = await fetch(
        `/api/docente/curso/${currentCourseId}/calificaciones`,
        {
          headers: {
            "X-User-Role": userRole,
            "X-User-Id": userId,
          },
        }
      );
      const data = await response.json();

      studentGradeBody.innerHTML = "";

      if (data.success && data.estudiantes.length > 0) {
        data.estudiantes.forEach((student) => {
          const currentGrade = student.calificaciones[selectedPeriod] || 0.0;
          const row = studentGradeBody.insertRow();
          row.insertCell().textContent = student.nombre_usuario;
          row.insertCell().textContent = currentGrade.toFixed(2);
          const inputCell = row.insertCell();
          const input = document.createElement("input");
          input.type = "number";
          input.min = 0.0;
          input.max = 5.0;
          input.step = 0.1;
          input.placeholder = "Nueva Nota";
          input.id = `input-${student.matricula_id}`;
          input.value = currentGrade === 0.0 ? "" : currentGrade.toFixed(1);
          inputCell.appendChild(input);

          const actionCell = row.insertCell();
          const saveBtn = document.createElement("button");
          saveBtn.textContent = "Guardar";
          saveBtn.classList.add("btn-save");
          saveBtn.onclick = () => saveGrade(student.matricula_id, input.id);
          actionCell.appendChild(saveBtn);
        });
      } else {
        studentGradeBody.innerHTML = `<tr><td colspan="4">No hay estudiantes matriculados o error en la carga.</td></tr>`;
      }
    } catch (error) {
      console.error("Error al cargar calificaciones:", error);
      studentGradeBody.innerHTML = `<tr><td colspan="4">Error de conexión al obtener datos.</td></tr>`;
    }
  } // 4. Guardar Calificación
  async function saveGrade(matriculaId, inputId) {
    const inputElement = document.getElementById(inputId);
    const nota = parseFloat(inputElement.value);
    const periodo = gradePeriodSelect.value;
    if (isNaN(nota) || nota < 0.0 || nota > 5.0) {
      showModalMessage("La nota debe ser un número entre 0.0 y 5.0", "warning");
      return;
    }

    try {
      const response = await fetch("/api/docente/calificacion", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-Role": userRole,
          "X-User-Id": userId,
        },
        body: JSON.stringify({ matricula_id: matriculaId, nota, periodo }),
      });
      const data = await response.json();
      if (data.success) {
        showModalMessage(data.message, "success");
        loadCourseGrades();
      } else {
        showModalMessage(data.message, "error");
      }
    } catch (error) {
      showModalMessage(
        "Error de conexión al guardar la calificación.",
        "error"
      );
    }
  } // ==================================================== // 5. Gestión de Evaluaciones // ====================================================

  function createQuestionBlock(index, data = {}) {
    const questionDiv = document.createElement("div");
    questionDiv.classList.add("question-block"); // Valores predeterminados o cargados

    const text = data.texto || "";
    const type = "abierta";

    questionDiv.innerHTML = `
            <h4>Pregunta ${index} (Abierta)</h4>
            <label>Texto de la Pregunta:</label>
            <textarea id="q${index}-text" rows="2" placeholder="Escribe el enunciado de la pregunta abierta." required>${text}</textarea>
            <input type="hidden" id="q${index}-type" value="${type}"> 
            <hr>
        `;
    return questionDiv;
  }

  function syncQuestionFields(existingQuestions = []) {
    let desiredCount = parseInt(questionCountInput.value);
    let currentCount = questionsContainer.children.length; // Validación del input
    if (isNaN(desiredCount) || desiredCount < 1) {
      desiredCount = 1;
      questionCountInput.value = 1;
    }
    if (desiredCount > MAX_QUESTIONS) {
      desiredCount = MAX_QUESTIONS;
      questionCountInput.value = MAX_QUESTIONS;
    } // Caso especial: Si se cargan datos, limpiamos y reconstruimos

    if (existingQuestions.length > 0) {
      questionsContainer.innerHTML = "";
      currentCount = 0; // El límite se establece con el número de preguntas cargadas
      desiredCount = existingQuestions.length;
      questionCountInput.value = desiredCount;
    } // Reducir preguntas (Eliminar bloques excedentes)

    while (currentCount > desiredCount) {
      if (questionsContainer.lastChild) {
        questionsContainer.lastChild.remove();
      }
      currentCount--;
    } // Aumentar preguntas (Añadir bloques faltantes)

    let startIndex = currentCount;
    while (startIndex < desiredCount) {
      const index = startIndex + 1;
      const data = existingQuestions[startIndex] || {};
      const newBlock = createQuestionBlock(index, data);
      questionsContainer.appendChild(newBlock);
      startIndex++;
    }
  }
  /**
   * Carga la configuración (incluyendo las preguntas) de una evaluación existente.
   */

  async function loadEvaluationConfig() {
    const tipo = evalTypeSelect.value;
    if (!tipo) {
      questionsContainer.innerHTML = "";
      evalTimeInput.value = "";
      evalDateInput.value = "";
      evalTimeOpenInput.value = "";
      // VVVV --- LIMPIEZA DE NUEVOS CAMPOS --- VVVV
      evalDateCloseInput.value = ""; // 👈 AÑADIDO
      evalTimeCloseInput.value = ""; // 👈 AÑADIDO
      // ^^^^ -------------------------------- ^^^^
      evalUnitInput.value = "";
      questionCountInput.value = 1;
      syncQuestionFields();
      return;
    }

    try {
      evalConfigMessage.style.display = "block";
      evalConfigMessage.className = "alert-message alert-info";
      evalConfigMessage.textContent = "Cargando configuración...";

      const response = await fetch(
        `/api/docente/curso/${currentCourseId}/evaluacion/${tipo}`,
        {
          headers: {
            "X-User-Role": userRole,
            "X-User-Id": userId,
          },
        }
      );
      const data = await response.json();

      if (data.success && data.evaluacion) {
        const evalData = data.evaluacion; // 1. Rellenar campos de configuración
        evalTimeInput.value = evalData.tiempo_minutos;
        evalDateInput.value = evalData.fecha_apertura;
        evalTimeOpenInput.value = evalData.hora_apertura;
        // VVVV --- CARGA DE NUEVOS CAMPOS DESDE LA API --- VVVV
        evalDateCloseInput.value = evalData.fecha_cierre; // 👈 AÑADIDO
        evalTimeCloseInput.value = evalData.hora_cierre; // 👈 AÑADIDO
        // ^^^^ ----------------------------------------- ^^^^
        evalUnitInput.value = evalData.unidad;
        questionCountInput.value = evalData.limite_preguntas; // 2. Cargar y sincronizar las preguntas

        syncQuestionFields(evalData.preguntas);

        evalConfigMessage.className = "alert-message alert-success";
        evalConfigMessage.textContent = `✅ Configuración de ${tipo} cargada.`;
      } else if (response.status === 404) {
        evalConfigMessage.className = "alert-message alert-warning";
        evalConfigMessage.textContent = `No hay una configuración previa para ${tipo}. Puede crearla ahora.`; // Limpiar campos para empezar de cero
        evalTimeInput.value = 30;
        evalUnitInput.value = "";
        evalDateInput.value = "";
        evalTimeOpenInput.value = "";
        evalDateCloseInput.value = ""; // 👈 LIMPIEZA
        evalTimeCloseInput.value = ""; // 👈 LIMPIEZA
        questionCountInput.value = 1;
        syncQuestionFields();
      } else {
        throw new Error(
          data.message || "Error desconocido al cargar evaluación."
        );
      }
    } catch (error) {
      console.error("Error al cargar evaluación:", error);
      evalConfigMessage.className = "alert-message alert-error";
      evalConfigMessage.textContent =
        "Error al cargar la evaluación: " + error.message;
    }
  }

  function showEvaluationManagement() {
    if (!currentCourseId) {
      showModalMessage("Error: Curso no seleccionado.", "error");
      loadMyCourses();
      return;
    }
    gradesCard.style.display = "none";
    submissionListCard.style.display = "none"; // 🚨 Ocultar vistas de calificación
    gradeSubmissionCard.style.display = "none"; // 🚨 Ocultar vistas de calificación
    courseListCard.style.display = "none";
    evaluationCard.style.display = "block";

    evalCourseTitle.textContent = `Configuración de Evaluación para: ${currentCourseName}`;
    evalConfigMessage.style.display = "none";
    evalTypeSelect.value = "";
    loadEvaluationConfig();
  } // Función principal para guardar la configuración completa del examen
  async function saveEvaluationConfig() {
    const tipo = evalTypeSelect.value;
    const tiempo_minutos = parseInt(evalTimeInput.value);
    const fecha_apertura = evalDateInput.value;
    const hora_apertura = evalTimeOpenInput.value;
    // VVVV --- LECTURA DE NUEVOS CAMPOS --- VVVV
    const fecha_cierre = evalDateCloseInput.value; // 👈 AÑADIDO
    const hora_cierre = evalTimeCloseInput.value; // 👈 AÑADIDO
    // ^^^^ ------------------------------ ^^^^
    const unidad = evalUnitInput.value;
    const limite_preguntas = parseInt(questionCountInput.value); // 1. Validación de campos de configuración

    if (
      !tipo ||
      isNaN(tiempo_minutos) ||
      tiempo_minutos <= 0 ||
      !fecha_apertura ||
      !hora_apertura ||
      // VVVV --- VALIDACIÓN DE NUEVOS CAMPOS --- VVVV
      !fecha_cierre ||
      !hora_cierre || // 👈 MODIFICADO
      // ^^^^ -------------------------------- ^^^^
      !unidad ||
      isNaN(limite_preguntas) ||
      limite_preguntas <= 0
    ) {
      showModalMessage(
        "Por favor, complete todos los campos de configuración del examen, **incluyendo fecha y hora de cierre**, y un número válido de preguntas.",
        "warning"
      );
      return;
    }

    const questions = [];
    const questionBlocks =
      questionsContainer.querySelectorAll(".question-block"); // 2. Validación de preguntas vs. Límite
    if (questionBlocks.length !== limite_preguntas) {
      showModalMessage(
        `Hay ${questionBlocks.length} campos de pregunta creados, pero el límite es ${limite_preguntas}. Por favor, sincronice el número de preguntas con el campo "Cantidad de Preguntas".`,
        "warning"
      );
      return;
    }

    try {
      // Extracción de preguntas abiertas
      questionBlocks.forEach((block, index) => {
        const i = index + 1;
        const text = block.querySelector(`textarea`).value.trim();
        const qType = block.querySelector(`input[type="hidden"]`).value;

        if (!text) {
          showModalMessage(
            `Error en la Pregunta ${i}: El texto de la pregunta abierta no puede estar vacío.`,
            "error"
          );
          throw new Error("Validación de preguntas fallida: Campo vacío.");
        }

        questions.push({
          texto: text,
          tipo: qType,
        });
      });
    } catch (error) {
      if (error.message.includes("Validación de preguntas fallida")) return;
    } // 3. Envío al servidor

    try {
      const response = await fetch(
        `/api/docente/curso/${currentCourseId}/evaluacion`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-User-Role": userRole,
            "X-User-Id": userId,
          },
          body: JSON.stringify({
            tipo,
            tiempo_minutos,
            fecha_apertura,
            hora_apertura,
            // VVVV --- ENVÍO DE NUEVOS CAMPOS --- VVVV
            fecha_cierre, // 👈 AÑADIDO
            hora_cierre, // 👈 AÑADIDO
            // ^^^^ ---------------------------- ^^^^
            unidad,
            limite_preguntas,
            preguntas: questions,
          }),
        }
      );
      const data = await response.json();
      if (data.success) {
        showModalMessage(data.message, "success");
      } else {
        showModalMessage(
          data.message || "Error al guardar la configuración de la evaluación.",
          "error"
        );
      }
    } catch (error) {
      console.error("Error de conexión:", error);
      showModalMessage(
        "Error de conexión con el servidor al guardar la evaluación.",
        "error"
      );
    }
  }  // ==================================================== // 🚨 6. FLUJO DE CALIFICACIÓN DE ENTREGAS (NUEVO) // ====================================================
  /**
   * Muestra la card de lista de entregas para que el docente seleccione el tipo de evaluación.
   */

  function showSubmissionListFlow() {
    if (!currentCourseId) {
      showModalMessage("Error: Curso no seleccionado.", "error");
      loadMyCourses();
      return;
    }
    gradesCard.style.display = "none";
    courseListCard.style.display = "none";
    evaluationCard.style.display = "none";
    submissionListCard.style.display = "block";
    gradeSubmissionCard.style.display = "none";

    submissionListTitle.textContent = `Calificación de Entregas para: ${currentCourseName}`;
    submissionTableBody.innerHTML = "";
    submissionListMessage.style.display = "none"; // Cargar las entregas si ya hay un tipo seleccionado
    if (submissionEvalSelect.value) {
      loadSubmissionsForEvaluation(submissionEvalSelect.value);
    } else {
      submissionTableBody.innerHTML = `<tr><td colspan="4">Seleccione un tipo de evaluación (Corte, Final, Quiz) para ver las entregas.</td></tr>`;
    }
  }
  /**
   * Carga la lista de estudiantes que han entregado una evaluación específica.
   * @param {string} tipo - El tipo de evaluación (Corte1, ExamenFinal, Quiz).
   */ /** Carga las entregas de una evaluación específica, incluyendo a los que no han entregado */

  async function loadSubmissionsForEvaluation(evaluacionId) {
    // ... [código de verificación inicial] ...

    const courseId = currentCourseId;
    submissionTableBody.innerHTML =
      '<tr><td colspan="5">Cargando lista de estudiantes...</td></tr>';

    try {
      // Nueva ruta para obtener TODOS los matriculados con LEFT JOIN a Entregas
      const response = await fetch(
        `/api/docente/curso/${courseId}/evaluacion/${evaluacionId}/estudiantes`,
        {
          headers: { "X-User-Role": userRole, "X-User-Id": userId },
        }
      );
      const data = await response.json();

      submissionTableBody.innerHTML = "";
      if (data.success && data.estudiantes.length > 0) {
        data.estudiantes.forEach((estudiante) => {
          const row = submissionTableBody.insertRow();

          // Si la entrega existe, usamos sus datos. Si no, son nulos/por defecto.
          const entregaId = estudiante.entrega_id;
          const estado = estudiante.estado || "NO PRESENTADO";
          const nota =
            estudiante.nota_final !== null
              ? estudiante.nota_final.toFixed(1)
              : "N/A";

          row.insertCell().textContent = estudiante.nombre_usuario;
          row.insertCell().textContent = estado;
          row.insertCell().textContent = nota;

          const actionCell = row.insertCell();

          if (estado === "NO PRESENTADO" || estado === "CALIFICADO") {
            // Si no presentó o ya está calificado, el botón es para ASIGNAR NOTA/RECALIFICAR
            actionCell.innerHTML = `<button onclick="window.showGradeSubmissionInterface(${estudiante.estudiante_id}, ${evaluacionId}, '${estudiante.nombre_usuario}', ${entregaId})" class="btn-primary">Asignar Nota</button>`;
          } else if (estado === "PENDIENTE") {
            // Si está pendiente, el botón es para CALIFICAR (ver respuestas)
            actionCell.innerHTML = `<button onclick="window.showGradeSubmissionInterface(${estudiante.estudiante_id}, ${evaluacionId}, '${estudiante.nombre_usuario}', ${entregaId})" class="btn-primary">Calificar Respuestas</button>`;
          }
        });
      } else {
        submissionTableBody.innerHTML =
          '<tr><td colspan="4">No hay estudiantes matriculados en este curso.</td></tr>';
      }
    } catch (error) {
      console.error("Error al cargar estudiantes/entregas:", error);
      submissionTableBody.innerHTML =
        '<tr><td colspan="4" style="color: red;">Error de conexión con el servidor.</td></tr>';
    }
  }

  // Variables globales para la calificación
  let currentSubmission = {
    estudianteId: null,
    evaluacionId: null,
    entregaId: null, // Puede ser null si el estudiante no presentó
    nombreEstudiante: "",
  };

  /** Muestra la interfaz para calificar una entrega o asignar nota (incluyendo NO PRESENTADO) */
  async function showGradeSubmissionInterface(
    estudianteId,
    evaluacionId,
    estudianteNombre,
    entregaId
  ) {
    showView(gradeSubmissionCard);

    currentSubmission.estudianteId = estudianteId;
    currentSubmission.evaluacionId = evaluacionId;
    currentSubmission.entregaId = entregaId; // null si no entregó
    currentSubmission.nombreEstudiante = estudianteNombre;

    gradeStudentName.textContent = `Calificando: ${estudianteNombre}`;
    submissionDetailsContainer.innerHTML = "";
    gradeFinalNote.value = "";
    gradeMessage.style.display = "none";

    if (entregaId) {
      // Caso 1: Hay una entrega (el estudiante presentó)
      submissionDetailsContainer.innerHTML =
        "<p>Cargando respuestas del estudiante...</p>";

      try {
        const response = await fetch(`/api/docente/entrega/${entregaId}`, {
          headers: { "X-User-Role": userRole, "X-User-Id": userId },
        });
        const data = await response.json();

        if (data.success) {
          const entrega = data.entrega;

          // Mostrar nota actual si ya está calificado
          if (entrega.nota_final !== null) {
            gradeFinalNote.value = entrega.nota_final.toFixed(1);
          }

          submissionDetailsContainer.innerHTML = `
                    <h3>Evaluación: ${entrega.evaluacion_tipo}</h3>
                    <p>Estado: <strong>${entrega.estado}</strong></p>
                    <hr>
                `;

          entrega.respuestas.forEach((respuesta, index) => {
            let studentAnswerHtml = "";

            if (respuesta.pregunta_tipo === "multiple_choice") {
              // En selección múltiple, resaltamos la opción seleccionada
              const selectedText = respuesta.respuesta_texto || "No respondió";
              studentAnswerHtml = `<p>Respuesta Seleccionada: <strong>${selectedText}</strong></p>`;
            } else {
              // En respuesta abierta, mostramos el texto completo
              studentAnswerHtml = `<textarea readonly rows="6" class="student-answer-review">${
                respuesta.respuesta_texto ||
                "El estudiante no proporcionó una respuesta."
              }</textarea>`;
            }

            submissionDetailsContainer.innerHTML += `
                        <div class="question-review-block">
                            <p><strong>${index + 1}. (${
              respuesta.calificacion_maxima
            } pts.)</strong> ${respuesta.pregunta_texto}</p>
                            ${studentAnswerHtml}
                        </div>
                    `;
          });
        } else {
          submissionDetailsContainer.innerHTML = `<p style="color: red;">Error al cargar la entrega: ${data.message}</p>`;
        }
      } catch (error) {
        console.error("Error de conexión:", error);
        submissionDetailsContainer.innerHTML =
          '<p style="color: red;">Error de conexión con el servidor.</p>';
      }
    } else {
      // Caso 2: No hay entrega (el estudiante NO presentó)
      submissionDetailsContainer.innerHTML = `
            <div class="no-submission-alert">
                <i class="fas fa-exclamation-triangle"></i>
                <p>El estudiante <strong>NO PRESENTÓ</strong> esta evaluación.</p>
                <p>Asigne la nota final (usualmente 0.0) y presione Guardar.</p>
            </div>
        `;
      gradeFinalNote.value = 0.0;
    }
  }

  /** Envía la nota final al servidor */
  async function submitGrade() {
    const finalNote = parseFloat(gradeFinalNote.value);

    if (isNaN(finalNote) || finalNote < 0 || finalNote > 5.0) {
      showModalMessage(
        "La nota debe ser un número entre 0.0 y 5.0.",
        "warning"
      );
      return;
    }

    if (!currentSubmission.evaluacionId) {
      showModalMessage(
        "No se pudo determinar la evaluación a calificar.",
        "error"
      );
      return;
    }

    gradeMessage.textContent = "Guardando calificación...";
    gradeMessage.style.display = "block";
    gradeMessage.style.color = "orange";

    try {
      const response = await fetch("/api/docente/calificar-entrega", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-Role": userRole,
          "X-User-Id": userId,
        },
        body: JSON.stringify({
          estudiante_id: currentSubmission.estudianteId,
          evaluacion_id: currentSubmission.evaluacionId,
          curso_id: currentCourseId, // Se necesita el curso_id para buscar la matrícula
          nota_final: finalNote,
          entrega_id: currentSubmission.entregaId, // Será null si no se entregó
        }),
      });

      const data = await response.json();

      if (data.success) {
        gradeMessage.textContent = "✅ Calificación guardada con éxito.";
        gradeMessage.style.color = "green";
        // Recargar la lista de entregas para ver el cambio de estado
        setTimeout(
          () => loadSubmissionsForEvaluation(currentSubmission.evaluacionId),
          1500
        );
      } else {
        gradeMessage.textContent = `❌ Error: ${data.message}`;
        gradeMessage.style.color = "red";
      }
    } catch (error) {
      console.error("Error de conexión:", error);
      gradeMessage.textContent =
        "❌ Error de conexión con el servidor al guardar la calificación.";
      gradeMessage.style.color = "red";
    }
  }
  /**
   * Muestra la interfaz para calificar una entrega específica.
   */

  async function showGradeSubmissionInterface(submissionId, studentName, tipo) {
    currentSubmissionId = submissionId;
    currentEvalTipo = tipo; // Asegurar que el tipo esté guardado
    submissionListCard.style.display = "none";
    gradeSubmissionCard.style.display = "block";
    gradeSubmissionTitle.textContent = `Calificar Entrega: ${tipo}`;
    studentSubmissionInfo.innerHTML = `<strong>Estudiante:</strong> ${studentName}`;
    gradeSubmissionContainer.innerHTML = "Cargando respuestas...";
    finalSubmissionGrade.textContent = "N/A";
    finalGradeMessage.style.display = "none";
    try {
      const response = await fetch(`/api/docente/submission/${submissionId}`, {
        headers: {
          "X-User-Role": userRole,
          "X-User-Id": userId,
        },
      });
      const data = await response.json();

      if (data.success && data.submission) {
        const submission = data.submission;
        gradeSubmissionContainer.innerHTML = "";
        submission.questions.forEach((q, index) => {
          const questionGrade = q.grade || 0.0;
          const block = document.createElement("div");
          block.classList.add("question-submission-block");
          block.innerHTML = `
                        <h4>Pregunta ${index + 1}</h4>
                        <div class="form-group">
                            <label><strong>Enunciado:</strong></label>
                            <p>${q.question_text}</p>
                        </div>
                        <div class="form-group">
                            <label><strong>Respuesta del Estudiante:</strong></label>
                            <textarea rows="4" readonly class="student-answer">${
            q.student_answer || "El estudiante no proporcionó una respuesta."
          }</textarea>
                        </div>
                        <div class="form-group-inline" style="display: flex; gap: 15px; align-items: center; margin-top: 10px;">
                            <label for="grade-q${
            q.question_id
          }"><strong>Calificación (0.0 - 5.0):</strong></label>
                            <input type="number" id="grade-q${
            q.question_id
          }" min="0.0" max="5.0" step="0.1" value="${questionGrade.toFixed(
            1
          )}" class="question-grade-input" data-question-id="${
            q.question_id
          }" style="width: 80px;" required>
                        </div>
                        <hr style="border-style: dashed;">
                    `;
          gradeSubmissionContainer.appendChild(block);
        }); // Actualizar el puntaje final inicial y agregar listeners

        updateFinalGrade(submission.questions.length);

        gradeSubmissionContainer
          .querySelectorAll(".question-grade-input")
          .forEach((input) => {
            input.addEventListener("change", () =>
              updateFinalGrade(submission.questions.length)
            );
            input.addEventListener("keyup", () =>
              updateFinalGrade(submission.questions.length)
            );
          });
      } else {
        gradeSubmissionContainer.innerHTML = `<p class="alert-message alert-error">Error: No se encontró la entrega o hubo un problema al cargar los datos.</p>`;
      }
    } catch (error) {
      console.error("Error al cargar entrega para calificación:", error);
      gradeSubmissionContainer.innerHTML = `<p class="alert-message alert-error">Error de conexión al obtener la entrega.</p>`;
    }
  }
  /**
   * Calcula y muestra la calificación total de la entrega.
   */

  function updateFinalGrade(totalQuestions) {
    const gradeInputs = gradeSubmissionContainer.querySelectorAll(
      ".question-grade-input"
    );
    let sumOfGrades = 0;
    gradeInputs.forEach((input) => {
      const grade = parseFloat(input.value); // Solo sumamos si es válido (o 0 si no lo es)
      if (!isNaN(grade) && grade >= 0.0 && grade <= 5.0) {
        sumOfGrades += grade;
      }
    });
    const finalGrade = totalQuestions > 0 ? sumOfGrades / totalQuestions : 0;
    finalSubmissionGrade.textContent = `${finalGrade.toFixed(2)} / 5.0`;
  }
  /**
   * Guarda la calificación por pregunta y la calificación final.
   */

  async function saveSubmissionGrade() {
    if (!currentSubmissionId) {
      showModalMessage(
        "Error: No hay una entrega seleccionada para guardar.",
        "error"
      );
      return;
    }
    const gradeInputs = gradeSubmissionContainer.querySelectorAll(
      ".question-grade-input"
    );
    const questionGrades = [];
    let sumOfGrades = 0;
    let isValid = true;

    gradeInputs.forEach((input) => {
      const grade = parseFloat(input.value);
      if (isNaN(grade) || grade < 0.0 || grade > 5.0) {
        isValid = false;
      }
      sumOfGrades += grade;

      questionGrades.push({
        question_id: input.dataset.questionId,
        grade: grade,
      });
    });
    if (!isValid) {
      showModalMessage(
        "Asegúrese de que todas las calificaciones por pregunta estén entre 0.0 y 5.0",
        "warning"
      );
      return;
    }

    const totalQuestions = gradeInputs.length;
    const finalGrade = totalQuestions > 0 ? sumOfGrades / totalQuestions : 0;

    try {
      const response = await fetch(
        `/api/docente/submission/${currentSubmissionId}/grade`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-User-Role": userRole,
            "X-User-Id": userId,
          },
          body: JSON.stringify({
            question_grades: questionGrades,
            final_grade: finalGrade,
            tipo: currentEvalTipo, // Necesario para actualizar la Calificación Final en la tabla Calificaciones
          }),
        }
      );

      const data = await response.json();

      if (data.success) {
        finalGradeMessage.className = "alert-message alert-success";
        finalGradeMessage.textContent =
          "✅ Calificación guardada exitosamente. Nota Final: " +
          finalGrade.toFixed(2);
        finalGradeMessage.style.display = "block";
      } else {
        finalGradeMessage.className = "alert-message alert-error";
        finalGradeMessage.textContent =
          "❌ Error al guardar la calificación: " +
          (data.message || "Error desconocido.");
        finalGradeMessage.style.display = "block";
      }
    } catch (error) {
      console.error("Error de conexión al guardar calificación:", error);
      showModalMessage(
        "Error de conexión al guardar la calificación de la entrega.",
        "error"
      );
    }
  } // ==================================================== // 7. Asignación de Eventos // ====================================================

  logoutBtn.addEventListener("click", () => {
    localStorage.clear();
    window.location.href = "/login.html";
  });

  backToCoursesBtn.addEventListener("click", loadMyCourses);
  backToGradesBtn.addEventListener("click", () =>
    showGradesManagement(currentCourseId, currentCourseName)
  );
  gradePeriodSelect.addEventListener("change", loadCourseGrades); // Eventos de Gestión de Evaluaciones

  manageEvaluationsBtn.addEventListener("click", showEvaluationManagement);
  evalTypeSelect.addEventListener("change", loadEvaluationConfig);
  questionCountInput.addEventListener("change", syncQuestionFields);
  saveEvaluationBtn.addEventListener("click", saveEvaluationConfig); // Eventos de Calificación de Entregas

  gradeSubmissionsBtn.addEventListener("click", showSubmissionListFlow);
  submissionEvalSelect.addEventListener("change", (e) =>
    loadSubmissionsForEvaluation(e.target.value)
  );
  backFromSubmissionsBtn.addEventListener("click", () =>
    showGradesManagement(currentCourseId, currentCourseName)
  );
  backToSubmissionsBtn.addEventListener("click", showSubmissionListFlow);
  saveSubmissionGradeBtn.addEventListener("click", saveSubmissionGrade); // Iniciar la carga de datos

  loadMyCourses();
});
