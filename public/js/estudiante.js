document.addEventListener('DOMContentLoaded', () => {
    const userId = localStorage.getItem('userId');
    const userRole = localStorage.getItem('userRole');

    // ====================================================
    // 1. Verificación y Referencias de UI
    // ====================================================
    
    // Redirección de Acceso
    if (userRole !== 'estudiante' || !userId) {
        alert('Acceso no autorizado. Redirigiendo al login.');
        localStorage.clear();
        window.location.href = '/login.html';
        return; 
    }
    
    // --- Referencias de UI (IDs que DEBEN estar en el HTML modular) ---
    const welcomeText = document.getElementById('welcomeText');
    const logoutBtn = document.getElementById('logoutBtn'); // Botón de Cerrar Sesión

    // Vistas principales (Contenedores)
    const courseListCard = document.getElementById('courseListCard');
    const gradesCard = document.getElementById('gradesCard');
    const evaluationCard = document.getElementById('evaluationCard');
    const takeEvaluationCard = document.getElementById('takeEvaluationCard');
    
    // Elementos de la Lista de Cursos
    const courseList = document.getElementById('courseList');

    // Elementos de Calificaciones
    const courseTitleGrades = document.getElementById('courseTitleGrades');
    const gradesTableBody = document.getElementById('gradesTableBody');
    
    // Elementos de Evaluaciones Disponibles
    const courseTitleEvals = document.getElementById('courseTitleEvals');
    const evaluationsTableBody = document.getElementById('evaluationsTableBody');
    
    // Elementos de Tomar Evaluación
    const evalTitleTake = document.getElementById('evalTitleTake');
    const evalTimeRemaining = document.getElementById('evalTimeRemaining');
    const evalQuestionsContainer = document.getElementById('evalQuestionsContainer');
    const saveAnswersBtn = document.getElementById('saveAnswersBtn');
    const backToEvalsBtn = document.getElementById('backToEvalsBtn'); 
    const takeEvalMessage = document.getElementById('takeEvalMessage');


    // Variables de Estado
    let currentCourseId = null;
    let currentCourseName = '';
    let currentEvaluationId = null;
    let timerInterval = null;


    welcomeText.textContent = `Bienvenido, ${localStorage.getItem('username') || 'Estudiante'}`;

    // ----------------------------------------------------
    // Funciones de Vistas
    // ----------------------------------------------------

    /** Muestra solo una vista y oculta el resto */
    function showView(viewToShow) {
        courseListCard.style.display = 'none';
        gradesCard.style.display = 'none';
        evaluationCard.style.display = 'none';
        takeEvaluationCard.style.display = 'none';

        if (viewToShow) {
            viewToShow.style.display = 'block';
        }
    }

    // ----------------------------------------------------
    // Funciones de Datos y Renderizado
    // ----------------------------------------------------

    /** 2.1. Carga y renderiza la lista principal de cursos */
    async function loadMyCourses() {
        if (timerInterval) {
            clearInterval(timerInterval);
        }

        showView(courseListCard);
        courseList.innerHTML = '<p>Cargando cursos...</p>';

        try {
            const response = await fetch('/api/estudiante/mis-cursos', {
                headers: { 
                    'X-User-Role': userRole,
                    'X-User-Id': userId
                } 
            });
            const data = await response.json();

            if (data.success && data.cursos.length > 0) {
                courseList.innerHTML = '';
                data.cursos.forEach(curso => {
                    const item = document.createElement('div');
                    item.className = 'course-item';
                    
                    // Función para limpiar nombres con comillas simples que rompen el onclick
                    const cleanName = curso.nombre.replace(/'/g, "\\'"); 
                    
                    item.innerHTML = `
                        <div>
                            <strong>${curso.codigo} - ${curso.nombre}</strong><br>
                            <small>Docente: ${curso.docente_nombre}</small>
                        </div>
                        <div>
                            <button onclick="window.showGrades(${curso.id}, '${cleanName}')" class="btn-secondary">Ver Calificaciones</button>
                            <button onclick="window.showAvailableEvaluations(${curso.id}, '${cleanName}')" class="btn-primary">Realizar Examen</button>
                        </div>
                    `;
                    courseList.appendChild(item);
                });
            } else {
                courseList.innerHTML = '<p>No estás matriculado en ningún curso.</p>';
            }
        } catch (error) {
            console.error('Error de conexión:', error);
            courseList.innerHTML = '<p style="color: red;">Error al conectar con el servidor.</p>';
        }
    }

    /** 2.2. Muestra la vista de calificaciones y carga los datos */
    async function showGrades(courseId, courseName) {
        currentCourseId = courseId;
        currentCourseName = courseName;
        showView(gradesCard);
        courseTitleGrades.textContent = `Calificaciones de ${courseName}`;
        gradesTableBody.innerHTML = '<tr><td colspan="2">Cargando notas...</td></tr>';

        try {
            const response = await fetch(`/api/estudiante/curso/${courseId}/calificaciones`, {
                headers: { 'X-User-Role': userRole, 'X-User-Id': userId }
            });
            const data = await response.json();

            gradesTableBody.innerHTML = '';
            if (data.success && data.calificaciones) {
                const calificaciones = data.calificaciones;
                
                // Definimos los periodos esperados (para mostrar ordenado)
                const periodos = ['Corte 1', 'Corte 2', 'Examen Final'];
                let totalScore = 0;
                let finalGrade = 0;

                periodos.forEach(periodo => {
                    const nota = calificaciones[periodo] || 'N/A';
                    const row = gradesTableBody.insertRow();
                    row.insertCell().textContent = periodo;
                    const notaCell = row.insertCell();
                    notaCell.textContent = nota;

                    // Cálculo de Nota Final (Simple)
                    if (periodo === 'Corte 1' && !isNaN(parseFloat(nota))) totalScore += parseFloat(nota) * 0.3;
                    if (periodo === 'Corte 2' && !isNaN(parseFloat(nota))) totalScore += parseFloat(nota) * 0.3;
                    if (periodo === 'Examen Final' && !isNaN(parseFloat(nota))) totalScore += parseFloat(nota) * 0.4;
                });
                
                // Fila de Nota Final
                const finalRow = gradesTableBody.insertRow();
                finalRow.classList.add('final-row');
                finalRow.insertCell().innerHTML = '<strong>NOTA FINAL</strong>';
                const finalCell = finalRow.insertCell();
                
                finalGrade = (totalScore > 0) ? totalScore.toFixed(1) : 'Pendiente';
                finalCell.innerHTML = `<strong>${finalGrade}</strong>`;
                
                if (parseFloat(finalGrade) >= 3.0) {
                    finalCell.classList.add('approved');
                } else if (!isNaN(parseFloat(finalGrade))) {
                    finalCell.classList.add('failed');
                }


            } else {
                gradesTableBody.innerHTML = '<tr><td colspan="2">No hay calificaciones registradas aún.</td></tr>';
            }
        } catch (error) {
            console.error('Error al cargar calificaciones:', error);
            gradesTableBody.innerHTML = '<tr><td colspan="2" style="color: red;">Error de conexión con el servidor.</td></tr>';
        }
    }
    
    /** 2.3. Muestra la vista de evaluaciones disponibles y carga los datos */
    async function showAvailableEvaluations(courseId, courseName) {
        currentCourseId = courseId;
        currentCourseName = courseName;
        showView(evaluationCard);
        courseTitleEvals.textContent = `Evaluaciones de ${courseName}`;
        evaluationsTableBody.innerHTML = '<tr><td colspan="5">Cargando evaluaciones...</td></tr>';

        try {
            const response = await fetch(`/api/estudiante/curso/${courseId}/evaluaciones`, {
                headers: { 'X-User-Role': userRole, 'X-User-Id': userId }
            });
            const data = await response.json();

            evaluationsTableBody.innerHTML = '';
            if (data.success && data.evaluaciones.length > 0) {
                data.evaluaciones.forEach(evaluation => {
                    const row = evaluationsTableBody.insertRow();
                    row.insertCell().textContent = evaluation.tipo;
                    row.insertCell().textContent = evaluation.unidad;
                    row.insertCell().textContent = evaluation.tiempo_minutos;

                    const statusCell = row.insertCell();
                    const actionCell = row.insertCell();

                    if (evaluation.has_submitted) {
                        statusCell.textContent = 'Entregada';
                        statusCell.style.color = 'green';
                        actionCell.innerHTML = '—';
                    } else {
                        const now = new Date();
                        // Crear fechas y horas combinadas
                        const openTime = new Date(`${evaluation.fecha_apertura}T${evaluation.hora_apertura}`);
                        const closeTime = new Date(`${evaluation.fecha_cierre}T${evaluation.hora_cierre}`);
                        
                        if (now < openTime) {
                            statusCell.textContent = 'Pendiente';
                            actionCell.innerHTML = `Disponible el ${evaluation.fecha_apertura}`;
                        } else if (now > closeTime) {
                            statusCell.textContent = 'Expirada';
                            statusCell.style.color = 'red';
                            actionCell.innerHTML = '—';
                        } else {
                            statusCell.textContent = 'Disponible';
                            statusCell.style.color = 'blue';
                            const evalTitle = `${evaluation.tipo} - ${evaluation.unidad}`.replace(/'/g, "\\'");
                            actionCell.innerHTML = `<button onclick="window.showTakeEvaluationInterface(${evaluation.id}, '${evalTitle}')" class="btn-primary">Comenzar</button>`;
                        }
                    }
                });
            } else {
                evaluationsTableBody.innerHTML = '<tr><td colspan="5">No hay evaluaciones programadas.</td></tr>';
            }
        } catch (error) {
            console.error('Error al cargar evaluaciones:', error);
            evaluationsTableBody.innerHTML = '<tr><td colspan="5" style="color: red;">Error de conexión con el servidor.</td></tr>';
        }
    }


    /** 2.4. Muestra la interfaz para tomar la evaluación */
    async function showTakeEvaluationInterface(evaluationId, evaluationTitle) {
        currentEvaluationId = evaluationId;
        saveAnswersBtn.disabled = true;
        
        showView(takeEvaluationCard);
        evalTitleTake.textContent = `Evaluación: ${evaluationTitle}`;
        evalQuestionsContainer.innerHTML = '<p>Cargando preguntas...</p>';
        takeEvalMessage.style.display = 'none';
        
        // Detener cualquier temporizador anterior
        if (timerInterval) {
            clearInterval(timerInterval);
        }

        try {
            const response = await fetch(`/api/estudiante/evaluacion/${evaluationId}`, {
                headers: { 'X-User-Role': userRole, 'X-User-Id': userId }
            });
            const data = await response.json();

            if (data.success) {
                renderQuestions(data.evaluacion.preguntas);
                startTimer(data.evaluacion.tiempo_minutos);
                saveAnswersBtn.disabled = false;
            } else {
                evalQuestionsContainer.innerHTML = `<p style="color: red;">❌ Error: ${data.message || 'No se pudo cargar la evaluación.'}</p>`;
                // Si hay un error al cargar, el usuario no puede enviar, solo volver.
                saveAnswersBtn.style.display = 'none';
                backToEvalsBtn.style.display = 'inline-block';
            }
        } catch (error) {
            console.error('Error al cargar la evaluación:', error);
            evalQuestionsContainer.innerHTML = '<p style="color: red;">❌ Error de conexión con el servidor.</p>';
            saveAnswersBtn.style.display = 'none';
            backToEvalsBtn.style.display = 'inline-block';
        }
    }

    /** 2.5. Renderiza las preguntas y el formulario de respuesta */
    function renderQuestions(questions) {
        evalQuestionsContainer.innerHTML = '';
        saveAnswersBtn.style.display = 'block'; // Mostrar el botón de enviar
        backToEvalsBtn.style.display = 'inline-block';

        questions.forEach((q, index) => {
            const block = document.createElement('div');
            block.className = 'question-submission-block';
            
            let inputField = '';
            
            if (q.tipo === 'Selección Múltiple' && q.opciones) {
                inputField = `<div class="options-container" data-question-id="${q.id}">`;
                q.opciones.forEach((option, i) => {
                    // Usamos el texto de la opción como valor (lo que se enviará al servidor)
                    inputField += `
                        <label>
                            <input type="radio" name="answer_${q.id}" value="${option.texto}">
                            ${option.texto}
                        </label><br>
                    `;
                });
                inputField += `</div>`;
            } else {
                // Tipo Abierta (Texto) y otros
                inputField = `<textarea class="student-answer-input" data-question-id="${q.id}" rows="4" placeholder="Escribe tu respuesta aquí..."></textarea>`;
            }


            block.innerHTML = `
                <p><strong>${index + 1}. (${q.calificacion_maxima} pts.)</strong> ${q.texto}</p>
                <div class="form-group">
                    <label>Tu Respuesta:</label>
                    ${inputField}
                </div>
            `;
            evalQuestionsContainer.appendChild(block);
        });
    }

    /** 2.6. Inicia el temporizador de la evaluación */
    function startTimer(minutes) {
        let totalSeconds = minutes * 60;
        
        function updateDisplay() {
            const min = Math.floor(totalSeconds / 60);
            const sec = totalSeconds % 60;
            evalTimeRemaining.textContent = `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
            
            if (totalSeconds <= 60) {
                evalTimeRemaining.style.color = 'red';
            } else {
                evalTimeRemaining.style.color = 'inherit';
            }

            if (totalSeconds <= 0) {
                clearInterval(timerInterval);
                alert('¡Tiempo agotado! La evaluación se enviará automáticamente.');
                submitEvaluationAnswers(true); // Enviar automáticamente
                return;
            }
            totalSeconds--;
        }

        updateDisplay();
        timerInterval = setInterval(updateDisplay, 1000);
    }
    
    /** 2.7. Recolecta y envía las respuestas del examen */
    async function submitEvaluationAnswers(isAutoSubmit) {
        if (timerInterval) {
            clearInterval(timerInterval);
        }
        
        saveAnswersBtn.disabled = true;
        takeEvalMessage.textContent = 'Enviando respuestas... por favor espera.';
        takeEvalMessage.style.display = 'block';
        takeEvalMessage.style.color = 'orange';

        const answers = [];
        
        // Recolección de respuestas tipo TEXTO (textarea)
        document.querySelectorAll('.student-answer-input').forEach(textarea => {
            answers.push({
                question_id: parseInt(textarea.getAttribute('data-question-id')),
                answer_text: textarea.value.trim()
            });
        });

        // Recolección de respuestas tipo SELECCIÓN MÚLTIPLE (radio buttons)
        document.querySelectorAll('.options-container').forEach(container => {
            const questionId = parseInt(container.getAttribute('data-question-id'));
            const selectedOption = container.querySelector(`input[name="answer_${questionId}"]:checked`);
            
            // Si no seleccionó, aseguramos que se envíe con texto vacío para esa pregunta
            answers.push({
                question_id: questionId,
                answer_text: selectedOption ? selectedOption.value : '' 
            });
        });
        
        try {
            const response = await fetch(`/api/estudiante/evaluacion/${currentEvaluationId}/submit`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'X-User-Role': userRole,
                    'X-User-Id': userId 
                },
                body: JSON.stringify({ answers: answers, course_id: currentCourseId })
            });
            const data = await response.json();

            if (data.success) {
                takeEvalMessage.textContent = data.message;
                takeEvalMessage.style.color = 'green';
                evalQuestionsContainer.innerHTML = '<p style="font-size: 1.2em; color: green;">✅ Examen entregado con éxito. Serás redirigido en 3 segundos.</p>';
                
                // Redirigir a la lista de evaluaciones después de un momento
                setTimeout(() => showAvailableEvaluations(currentCourseId, currentCourseName), 3000);
            } else {
                takeEvalMessage.textContent = `❌ Error al enviar: ${data.message}`;
                takeEvalMessage.style.color = 'red';
                saveAnswersBtn.disabled = false;
                
                if (data.message.includes("Ya existe una entrega")) {
                     // Si ya se entregó, redirigir
                    evalQuestionsContainer.innerHTML = '<p style="font-size: 1.2em; color: red;">Este examen ya fue entregado. Serás redirigido.</p>';
                    setTimeout(() => showAvailableEvaluations(currentCourseId, currentCourseName), 3000);
                }
            }
        } catch (error) {
            console.error('Error de conexión:', error);
            takeEvalMessage.textContent = '❌ Error de conexión con el servidor al enviar la evaluación.';
            takeEvalMessage.style.color = 'red';
            saveAnswersBtn.disabled = false;
        }
    }


    // ====================================================
    // 3. Asignación de Eventos y Carga Inicial
    // ====================================================

    // 3.1. Cerrar Sesión (ID 'logoutBtn')
    logoutBtn.addEventListener('click', () => {
        localStorage.clear();
        window.location.href = '/login.html';
    });
    
    // 3.2. Navegación de "Volver" (Usando los IDs que están en tu HTML)
    document.getElementById('backFromGradesBtn').addEventListener('click', loadMyCourses); 
    document.getElementById('backFromEvalsBtn').addEventListener('click', loadMyCourses);
    backToEvalsBtn.addEventListener('click', () => showAvailableEvaluations(currentCourseId, currentCourseName));

    // 3.3. Acción de Guardar
    saveAnswersBtn.addEventListener('click', () => submitEvaluationAnswers(false));
    
    // 3.4. Exportar funciones para los botones dinámicos y el sidebar
    window.showGrades = showGrades; 
    window.showAvailableEvaluations = showAvailableEvaluations; 
    window.showTakeEvaluationInterface = showTakeEvaluationInterface;
    window.loadMyCourses = loadMyCourses; // Importante para el botón del sidebar
    
    // 3.5. Iniciar la carga
    loadMyCourses();
});