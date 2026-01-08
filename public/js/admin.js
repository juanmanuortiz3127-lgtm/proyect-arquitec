/**
 * Lógica del Panel de Administración (admin.js)
 * * Este script maneja la autenticación, la navegación por secciones 
 * y las operaciones CRUD (Crear, Leer, Actualizar, Eliminar) para Usuarios, Cursos y Matrículas.
 * * CORRECCIÓN: Se añadió validación robusta y manejo de errores para la edición de usuarios.
 */

// ----------------------------------------------------------------------------------
// Utilerías Globales y Reemplazo de Alert/Confirm
// ----------------------------------------------------------------------------------
const BASE_API_URL = '/api/admin';
// Se asume que estos datos están en localStorage al iniciar la sesión de administrador
const userRole = localStorage.getItem("userRole");
const userName = localStorage.getItem("userName");

/**
 * Muestra alertas temporales en la UI (reemplazo de alert/confirm).
 * @param {string} message - Mensaje a mostrar.
 * @param {string} type - Tipo de alerta ('success', 'error', 'alert').
 * @param {string} targetId - ID del contenedor donde se mostrará el mensaje (e.g., 'createMessage' o 'globalAlertContainer').
 */
function showAlert(message, type, targetId) {
    const container = document.getElementById(targetId);
    if (!container) return;
    
    // Si es una alerta global, la creamos si no existe
    if (targetId === 'globalAlertContainer' && !container) {
        // Fallback si no hay un contenedor global.
        targetId = 'createMessage'; 
        return showAlert(message, type, targetId);
    }
    
    // Configura la clase de la alerta. 'alert' se trata como 'error' para fines visuales rápidos.
    container.style.display = 'block';
    container.className = `alert-message ${type === 'success' ? 'alert-success' : 'alert-error'}`;
    container.textContent = message;
    
    // Ocultar después de 5 segundos, o mantener si es un contenedor de formulario
    const isFormMessage = ['createMessage', 'courseCreateMessage', 'enrollMessage', 'unenrollMessage', 'editUserMessage', 'editCourseMessage'].includes(targetId);

    if (!isFormMessage || type === 'success') {
        setTimeout(() => {
            container.style.display = 'none';
            container.textContent = '';
        }, 5000);
    }
}

// ----------------------------------------------------------------------------------
// 1. GESTIÓN DE USUARIOS (CRUD)
// ----------------------------------------------------------------------------------
const userTableBody = document.getElementById("userTableBody");
const createUserForm = document.getElementById("createUserForm");
const createMessage = document.getElementById("createMessage");
const editUserModal = document.getElementById("editUserModal");
const editUserForm = document.getElementById("editUserForm");

/**
 * Carga la lista de usuarios (READ) y añade botones de acción.
 */
async function loadUsers() {
    try {
        const response = await fetch(`${BASE_API_URL}/usuarios`, {
            headers: { "X-User-Role": userRole },
        });
        const data = await response.json();

        userTableBody.innerHTML = "";

        if (data.success) {
            if (data.usuarios.length === 0) {
                userTableBody.innerHTML = `<tr><td colspan="4" style="text-align: center;">No hay usuarios creados.</td></tr>`;
                return;
            }
            data.usuarios.forEach((user) => {
                const row = userTableBody.insertRow();
                row.insertCell().textContent = user.id;
                row.insertCell().textContent = user.nombre_usuario;
                row.insertCell().textContent = user.rol.toUpperCase();

                const actionCell = row.insertCell();

                // B// Agregar estilos CSS dinámicamente
const style = document.createElement('style');
style.textContent = `
    .btn-edit, .btn-delete {
        padding: 5px 10px;
        margin: 0 3px;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-weight: 500;
        transition: background-color 0.3s, transform 0.2s;
    }

    .btn-edit {
        background-color: #4CAF50;
        color: white;
    }

    .btn-edit:hover {
        background-color: #45a049;
        transform: translateY(-1px);
    }

    .btn-delete {
        background-color: #f44336;
        color: white;
    }

    .btn-delete:hover {
        background-color: #d32f2f;
        transform: translateY(-1px);
    }

    .admin-principal {
        font-style: italic;
        color: #666;
        margin-left: 5px;
    }
`;
document.head.appendChild(style);

// Botón de EDITAR (Disponible para todos, excepto el Admin ID=1)
if (user.id !== 1) {
    const editBtn = document.createElement("button");
    editBtn.textContent = "Editar";
    editBtn.classList.add("btn-edit");
    editBtn.onclick = () => openEditUserModal(user);
    actionCell.appendChild(editBtn);
}

// Botón de ELIMINAR (Disponible para todos, excepto el Admin ID=1)
if (user.rol !== "administrador" && user.id !== 1) {
    const deleteBtn = document.createElement("button");
    deleteBtn.textContent = "Eliminar";
    deleteBtn.classList.add("btn-delete");
    deleteBtn.onclick = () => deleteUser(user.id); 
    actionCell.appendChild(deleteBtn);
} else if (user.rol === "administrador" && user.id === 1) {
     // Si es el admin principal, solo dejamos el botón de editar
    const adminText = document.createElement("span");
    adminText.textContent = " (Admin Principal)";
    adminText.classList.add("admin-principal");
    actionCell.appendChild(adminText);
}
            });
        } else {
            console.error("Error al cargar usuarios:", data.message);
            userTableBody.innerHTML = `<tr><td colspan="4">Error: ${data.message}</td></tr>`;
        }
    } catch (error) {
        console.error("Error de conexión:", error);
        userTableBody.innerHTML = `<tr><td colspan="4">Error de conexión con el servidor.</td></tr>`;
    }
}

/**
 * Maneja la creación de un nuevo usuario (CREATE).
 */
if (createUserForm) {
    createUserForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const nombre_usuario = document.getElementById("newUsername").value;
        const password = document.getElementById("newPassword").value;
        const rol = document.getElementById("newRole").value;
        
        if (!nombre_usuario || !password || !rol) {
            showAlert("Por favor, complete todos los campos.", "error", "createMessage");
            return;
        }

        try {
            const response = await fetch(`${BASE_API_URL}/usuarios`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-User-Role": userRole, 
                },
                body: JSON.stringify({ nombre_usuario, password, rol }),
            });

            const data = await response.json();

            if (data.success) {
                showAlert(data.message, "success", "createMessage");
                createUserForm.reset();
                loadUsers(); 
                if (rol === "docente") loadDocentes(); 
                if (rol === "estudiante" || rol === "docente") loadEnrollOptions(); 
            } else {
                showAlert(`Fallo al crear usuario: ${data.message}`, "error", "createMessage");
            }
        } catch (error) {
            console.error("Error de red al crear usuario:", error);
            showAlert("Error de conexión al crear usuario.", "error", "createMessage");
        }
    });
}


/**
 * Abre el modal de edición con los datos del usuario (UPDATE - Modal).
 */
function openEditUserModal(user) {
    document.getElementById("editUserId").value = user.id;
    document.getElementById("editUsername").value = user.nombre_usuario;
    document.getElementById("editRole").value = user.rol;
    editUserModal.style.display = 'block';
    document.getElementById("editUserMessage").style.display = 'none'; // Limpiar mensaje previo
}

// Cierre del modal con el botón 'x'
document.getElementById('closeEditUserModal')?.addEventListener('click', () => {
    editUserModal.style.display = 'none';
});

// Cierre del modal haciendo clic fuera
window.addEventListener('click', (event) => {
    if (event.target === editUserModal) {
        editUserModal.style.display = 'none';
    }
});

/**
 * Maneja la actualización de un usuario (UPDATE).
 * **CORREGIDO:** Se añadió validación explícita de campos.
 */
if (editUserForm) {
    editUserForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const id = document.getElementById("editUserId").value;
        const nombre_usuario = document.getElementById("editUsername").value;
        const rol = document.getElementById("editRole").value;

        // **VALIDACIÓN AÑADIDA/CORREGIDA:** Asegurar que los campos necesarios no estén vacíos.
        if (!nombre_usuario || !rol || id === "") {
             showAlert("Error: Faltan datos necesarios para la actualización (Usuario, Rol o ID).", "error", "editUserMessage");
             return;
        }

        try {
            const response = await fetch(`${BASE_API_URL}/usuarios/${id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "X-User-Role": userRole,
                },
                body: JSON.stringify({ nombre_usuario, rol }),
            });

            const data = await response.json();

            if (data.success) {
                showAlert(data.message, "success", "editUserMessage");
                // Retrasar el cierre del modal para que el usuario lea el éxito
                setTimeout(() => {
                    editUserModal.style.display = 'none';
                }, 1000); 
                
                loadUsers(); // Recargar la tabla
                // Actualizar listas dependientes
                loadDocentes();
                loadEnrollOptions();
                loadEnrollmentReport();

            } else {
                // Mensaje de error más detallado del servidor
                showAlert(`Fallo al actualizar: ${data.message || 'Error de servidor desconocido.'}`, "error", "editUserMessage");
            }
        } catch (error) {
            console.error("Error de red al actualizar usuario:", error);
            showAlert("Error de conexión al actualizar usuario.", "error", "editUserMessage");
        }
    });
}

/**
 * Eliminar un usuario (DELETE).
 */
async function deleteUser(id) {
    if (!confirm(`¿Está seguro de eliminar al usuario con ID ${id}? Esta acción es irreversible.`)) {
        return; 
    }
    
    showAlert(`Eliminando usuario ${id}...`, "alert", "globalAlertContainer");

    try {
        const response = await fetch(`${BASE_API_URL}/usuarios/${id}`, {
            method: "DELETE",
            headers: { "X-User-Role": userRole },
        });

        const data = await response.json();

        if (data.success) {
            showAlert("Usuario eliminado correctamente.", "success", "globalAlertContainer");
            loadUsers(); 
            loadDocentes();
            loadEnrollOptions();
            loadEnrollmentReport(); 
        } else {
            showAlert(`Error al eliminar usuario: ${data.message}`, "error", "globalAlertContainer");
        }
    } catch (error) {
        showAlert("Error de conexión al eliminar usuario.", "error", "globalAlertContainer");
    }
}

// ----------------------------------------------------------------------------------
// 2. GESTIÓN DE CURSOS (CRUD)
// ----------------------------------------------------------------------------------

const courseTableBody = document.getElementById("courseTableBody");
const createCourseForm = document.getElementById("createCourseForm");
const courseCreateMessage = document.getElementById("courseCreateMessage");
const courseDocenteSelect = document.getElementById("courseDocente");
const editCourseModal = document.getElementById("editCourseModal");
const editCourseForm = document.getElementById("editCourseForm");
const editCourseDocenteSelect = document.getElementById("editCourseDocente");

/**
 * Cargar Docentes en el SELECT de creación y edición.
 */
async function loadDocentes() {
    try {
        const response = await fetch(`${BASE_API_URL}/docentes`, {
            headers: { "X-User-Role": userRole },
        });
        const data = await response.json();

        // Limpiar select de CREACIÓN
        if (courseDocenteSelect) {
            courseDocenteSelect.innerHTML = '<option value="" disabled selected>Asignar Docente</option>';
        }

        // Limpiar select de EDICIÓN
        if (editCourseDocenteSelect) {
            editCourseDocenteSelect.innerHTML = '<option value="" disabled selected>Cargando docentes...</option>';
        }

        if (data.success) {
            if (data.docentes.length === 0) {
                const noDocenteOption = '<option value="" disabled selected>No hay docentes.</option>';
                if (courseDocenteSelect) courseDocenteSelect.innerHTML = noDocenteOption;
                if (editCourseDocenteSelect) editCourseDocenteSelect.innerHTML = noDocenteOption;
                return;
            }
            data.docentes.forEach((docente) => {
                const optionHtml = `<option value="${docente.id}">${docente.nombre_usuario}</option>`;
                
                if (courseDocenteSelect) courseDocenteSelect.insertAdjacentHTML('beforeend', optionHtml);
                if (editCourseDocenteSelect) editCourseDocenteSelect.insertAdjacentHTML('beforeend', optionHtml);
            });
            // Restaurar el placeholder inicial en el select de edición
            if (editCourseDocenteSelect && editCourseDocenteSelect.value === "") {
                 editCourseDocenteSelect.querySelector('option[disabled]').textContent = 'Asignar Docente';
            }
        } else {
            console.error("Error al cargar docentes:", data.message);
        }
    } catch (error) {
        console.error("Error de conexión al cargar docentes:", error);
    }
}

/**
 * Cargar Lista de Cursos (READ) y añadir botones de acción.
 */
async function loadCourses() {
    try {
        const response = await fetch(`${BASE_API_URL}/cursos`, {
            headers: { "X-User-Role": userRole },
        });
        const data = await response.json();

        courseTableBody.innerHTML = "";

        if (data.success) {
            if (data.cursos.length === 0) {
                courseTableBody.innerHTML = `<tr><td colspan="5" style="text-align: center;">No hay cursos creados.</td></tr>`;
                return;
            }
            data.cursos.forEach((course) => {
                const row = courseTableBody.insertRow();
                row.insertCell().textContent = course.id;
                row.insertCell().textContent = course.nombre;
                row.insertCell().textContent = course.codigo;
                row.insertCell().textContent = course.docente_nombre || "No Asignado";

                const actionCell = row.insertCell();
                
                // Botón de EDITAR
                const editBtn = document.createElement("button");
                editBtn.textContent = "Editar";
                editBtn.classList.add("btn-edit");
                editBtn.onclick = () => openEditCourseModal(course);
                actionCell.appendChild(editBtn);

                // Botón de ELIMINAR
                const deleteBtn = document.createElement("button");
                deleteBtn.textContent = "Eliminar";
                deleteBtn.classList.add("btn-delete");
                deleteBtn.onclick = () => deleteCourse(course.id);
                actionCell.appendChild(deleteBtn);
            });
        } else {
            courseTableBody.innerHTML = `<tr><td colspan="5">Error: ${data.message}</td></tr>`;
        }
    } catch (error) {
        courseTableBody.innerHTML = `<tr><td colspan="5">Error de conexión con el servidor.</td></tr>`;
    }
}

/**
 * Crear Curso (CREATE).
 */
if (createCourseForm) {
    createCourseForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const nombre = document.getElementById("courseName").value;
        const codigo = document.getElementById("courseCode").value;
        const docente_id = document.getElementById("courseDocente").value;

        if (!nombre || !codigo || !docente_id) {
            showAlert("Por favor, complete todos los campos.", "error", "courseCreateMessage");
            return;
        }

        try {
            const response = await fetch(`${BASE_API_URL}/cursos`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-User-Role": userRole,
                },
                body: JSON.stringify({ nombre, codigo, docente_id }),
            });

            const data = await response.json();

            if (data.success) {
                showAlert(data.message, "success", "courseCreateMessage");
                createCourseForm.reset();
                loadCourses();
                loadEnrollOptions(); 
            } else {
                showAlert(`Fallo al crear curso: ${data.message}`, "error", "courseCreateMessage");
            }
        } catch (error) {
            console.error("Error de red al crear curso:", error);
            showAlert("Error de conexión al crear curso.", "error", "courseCreateMessage");
        }
    });
}

/**
 * Abre el modal de edición de curso con los datos (UPDATE - Modal).
 */
function openEditCourseModal(course) {
    document.getElementById("editCourseId").value = course.id;
    document.getElementById("editCourseName").value = course.nombre;
    document.getElementById("editCourseCode").value = course.codigo;
    
    // Seleccionar el docente actual.
    editCourseDocenteSelect.value = course.docente_id || ""; 
    
    editCourseModal.style.display = 'block';
    document.getElementById("editCourseMessage").style.display = 'none';
}

// Cierre del modal con el botón 'x'
document.getElementById('closeEditCourseModal')?.addEventListener('click', () => {
    editCourseModal.style.display = 'none';
});

// Cierre del modal haciendo clic fuera
window.addEventListener('click', (event) => {
    if (event.target === editCourseModal) {
        editCourseModal.style.display = 'none';
    }
});

/**
 * Maneja la actualización de un curso (UPDATE).
 */
if (editCourseForm) {
    editCourseForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const id = document.getElementById("editCourseId").value;
        const nombre = document.getElementById("editCourseName").value;
        const codigo = document.getElementById("editCourseCode").value;
        const docente_id = document.getElementById("editCourseDocente").value;
        
        // Validación de campos
        if (!nombre || !codigo || !docente_id || id === "") {
             showAlert("Error: Faltan datos necesarios para la actualización del curso.", "error", "editCourseMessage");
             return;
        }

        try {
            const response = await fetch(`${BASE_API_URL}/cursos/${id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "X-User-Role": userRole,
                },
                body: JSON.stringify({ nombre, codigo, docente_id }),
            });

            const data = await response.json();

            if (data.success) {
                showAlert(data.message, "success", "editCourseMessage");
                setTimeout(() => {
                    editCourseModal.style.display = 'none';
                }, 1000);
                loadCourses(); 
                loadEnrollOptions();
            } else {
                showAlert(`Fallo al actualizar curso: ${data.message}`, "error", "editCourseMessage");
            }
        } catch (error) {
            console.error("Error de red al actualizar curso:", error);
            showAlert("Error de conexión al actualizar curso.", "error", "editCourseMessage");
        }
    });
}


/**
 * Eliminar Curso (DELETE).
 */
async function deleteCourse(id) {
    if (!confirm(`¿Está seguro de eliminar el curso con ID ${id}? Esto desmatriculará a todos los estudiantes.`)) {
        return; 
    }
    
    showAlert(`Eliminando curso ${id}...`, "alert", "globalAlertContainer");

    try {
        const response = await fetch(`${BASE_API_URL}/cursos/${id}`, {
            method: "DELETE",
            headers: { "X-User-Role": userRole },
        });

        const data = await response.json();

        if (data.success) {
            showAlert("Curso eliminado correctamente.", "success", "globalAlertContainer");
            loadCourses();
            loadEnrollOptions(); // Recargar opciones de matrícula
            loadEnrollmentReport();
        } else {
            showAlert(`Error al eliminar curso: ${data.message}`, "error", "globalAlertContainer");
        }
    } catch (error) {
        showAlert("Error de conexión al eliminar curso.", "error", "globalAlertContainer");
    }
}


// ----------------------------------------------------------------------------------
// 3. GESTIÓN DE MATRÍCULAS Y REPORTE
// ----------------------------------------------------------------------------------

const enrollForm = document.getElementById("enrollForm");
const enrollMessage = document.getElementById("enrollMessage");
const studentSelect = document.getElementById("selectStudent");
const courseSelect = document.getElementById("selectCourse");
const coursesWithStudentsReport = document.getElementById("coursesWithStudentsReport");

// Nuevos elementos para Desmatricular
const unenrollForm = document.getElementById("unenrollForm");
const unenrollSelectStudent = document.getElementById("unenrollSelectStudent");
const unenrollSelectCourse = document.getElementById("unenrollSelectCourse");
const unenrollMessage = document.getElementById("unenrollMessage");


/**
 * Carga Estudiantes y Cursos para la Matrícula y Desmatrícula.
 */
async function loadEnrollOptions() {
    if (studentSelect) studentSelect.innerHTML = '<option value="" disabled selected>Cargando Estudiantes...</option>';
    if (courseSelect) courseSelect.innerHTML = '<option value="" disabled selected>Cargando Cursos...</option>';
    if (unenrollSelectStudent) unenrollSelectStudent.innerHTML = '<option value="" disabled selected>Cargando Estudiantes...</option>';
    if (unenrollSelectCourse) unenrollSelectCourse.innerHTML = '<option value="" disabled selected>Cargando Cursos...</option>';

    try {
        // Cargar estudiantes
        const resStudents = await fetch(`${BASE_API_URL}/estudiantes`, {
            headers: { "X-User-Role": userRole },
        });
        const dataStudents = await resStudents.json();

        // Cargar cursos
        const resCourses = await fetch(`${BASE_API_URL}/cursos`, {
            headers: { "X-User-Role": userRole },
        });
        const dataCourses = await resCourses.json();
        
        // Función auxiliar para poblar los selects
        const populateSelect = (selectElement, dataArray, placeholderText, emptyMessage) => {
            selectElement.innerHTML = `<option value="" disabled selected>${placeholderText}</option>`;
            if (dataArray && dataArray.length > 0) {
                dataArray.forEach((item) => {
                    const opt = document.createElement("option");
                    opt.value = item.id;
                    opt.textContent = selectElement.id.includes("Course") ? `${item.codigo} - ${item.nombre}` : `${item.nombre_usuario} (ID: ${item.id})`;
                    selectElement.appendChild(opt);
                });
            } else {
                selectElement.innerHTML = `<option value="" disabled selected>${emptyMessage}</option>`;
            }
        };

        if (studentSelect) populateSelect(studentSelect, dataStudents.estudiantes || [], "Seleccionar Estudiante", "No hay estudiantes.");
        if (courseSelect) populateSelect(courseSelect, dataCourses.cursos || [], "Seleccionar Curso", "No hay cursos.");
        if (unenrollSelectStudent) populateSelect(unenrollSelectStudent, dataStudents.estudiantes || [], "Seleccionar Estudiante", "No hay estudiantes.");
        if (unenrollSelectCourse) populateSelect(unenrollSelectCourse, dataCourses.cursos || [], "Seleccionar Curso", "No hay cursos.");

        // Cargar el reporte automáticamente al cargar las opciones de matrícula
        loadEnrollmentReport();

    } catch (error) {
        console.error("Error al cargar opciones de matrícula:", error);
        showAlert("Error al cargar opciones de matrícula.", "error", "enrollMessage");
    }
}


/**
 * Carga y muestra el reporte de matrículas detallado por curso (READ).
 */
async function loadEnrollmentReport() {
    if (!coursesWithStudentsReport) return;
    coursesWithStudentsReport.innerHTML = "<p style='text-align: center;'>Generando reporte...</p>";

    try {
        const response = await fetch(`${BASE_API_URL}/matriculas/reporte`, {
            headers: { "X-User-Role": userRole },
        });
        const data = await response.json();

        if (data.success && data.reporte.length > 0) {
            coursesWithStudentsReport.innerHTML = "";
            data.reporte.forEach(course => {
                const studentsCount = course.students ? course.students.length : 0;
                
                const courseItem = document.createElement('div');
                courseItem.className = 'course-report-item';
                
                const header = document.createElement('div');
                header.className = 'course-header';
                header.innerHTML = `
                    <h3>${course.codigo} - ${course.nombre} <small>(Docente: ${course.docente_nombre || 'No Asignado'})</small></h3>
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <span class="enroll-count">${studentsCount} Matrícula${studentsCount !== 1 ? 's' : ''}</span>
                        <i class="fas fa-chevron-right toggle-icon"></i>
                    </div>
                `;

                const listContainer = document.createElement('div');
                listContainer.className = 'student-list-container';
                
                if (studentsCount > 0) {
                    const ul = document.createElement('ul');
                    course.students.forEach(student => {
                        const li = document.createElement('li');
                        li.innerHTML = `
                            <span><i class="fas fa-user-graduate"></i> ${student.nombre_usuario}</span>
                            <small>ID: ${student.id}</small>
                        `;
                        ul.appendChild(li);
                    });
                    listContainer.appendChild(ul);
                } else {
                    listContainer.innerHTML = '<p class="no-students">No hay estudiantes matriculados en este curso.</p>';
                }

                // Lógica de acordeón simple
                header.addEventListener('click', () => {
                    const isOpen = header.classList.contains('open');
                    
                    // Cierra todos los demás
                    document.querySelectorAll('.course-header').forEach(h => {
                        h.classList.remove('open');
                        h.nextElementSibling.classList.remove('open');
                    });
                    
                    // Abre o cierra el actual
                    if (!isOpen) {
                        listContainer.classList.add('open');
                        header.classList.add('open');
                    }
                });

                courseItem.appendChild(header);
                courseItem.appendChild(listContainer);
                coursesWithStudentsReport.appendChild(courseItem);
            });
        } else {
            coursesWithStudentsReport.innerHTML = '<p style="text-align: center; color: #888;">No hay cursos o matrículas disponibles.</p>';
        }

    } catch (error) {
        console.error("Error al generar reporte:", error);
        coursesWithStudentsReport.innerHTML = '<p class="alert-error" style="text-align: center;">Error al cargar el reporte de matrículas.</p>';
    }
}


/**
 * Manejar Formulario de Matrícula (CREATE).
 */
if (enrollForm) {
    enrollForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const estudiante_id = document.getElementById("selectStudent").value;
        const curso_id = document.getElementById("selectCourse").value;
        
        if (!estudiante_id || !curso_id) {
            showAlert("Debe seleccionar un estudiante y un curso.", "error", "enrollMessage");
            return;
        }

        try {
            const response = await fetch(`${BASE_API_URL}/matriculas`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-User-Role": userRole,
                },
                body: JSON.stringify({ estudiante_id, curso_id }),
            });

            const data = await response.json();
            
            if (data.success) {
                showAlert(data.message, "success", "enrollMessage");
                enrollForm.reset();
                loadEnrollmentReport(); 
            } else {
                showAlert(`Fallo en la matrícula: ${data.message}`, "error", "enrollMessage");
            }
        } catch (error) {
            console.error("Error de red durante la matrícula:", error);
            showAlert("Error de conexión al realizar la matrícula.", "error", "enrollMessage");
        }
    });
}

/**
 * Manejar Formulario de Desmatrícula (DELETE Matrícula).
 */
if (unenrollForm) {
    unenrollForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const estudiante_id = unenrollSelectStudent.value;
        const curso_id = unenrollSelectCourse.value;

        if (!estudiante_id || !curso_id) {
            showAlert("Debe seleccionar el estudiante y el curso a desmatricular.", "error", "unenrollMessage");
            return;
        }
        
        if (!confirm(`¿Está seguro de desmatricular al estudiante ID ${estudiante_id} del curso ID ${curso_id}?`)) {
            return; 
        }

        try {
            // Usamos DELETE con cuerpo.
            const response = await fetch(`${BASE_API_URL}/matriculas`, {
                method: "DELETE",
                headers: {
                    "Content-Type": "application/json",
                    "X-User-Role": userRole,
                },
                body: JSON.stringify({ estudiante_id, curso_id }),
            });

            const data = await response.json();

            if (data.success) {
                showAlert(data.message, "success", "unenrollMessage");
                unenrollForm.reset();
                loadEnrollmentReport(); 
            } else {
                showAlert(`Fallo al desmatricular: ${data.message}`, "error", "unenrollMessage");
            }
        } catch (error) {
            console.error("Error de red durante la desmatrícula:", error);
            showAlert("Error de conexión al desmatricular.", "error", "unenrollMessage");
        }
    });
}


// ----------------------------------------------------------------------------------
// 4. NAVEGACIÓN Y CIERRE DE SESIÓN (Ahora totalmente en JS)
// ----------------------------------------------------------------------------------

const sections = document.querySelectorAll('.section');
const navLinks = document.querySelectorAll('.sidebar a[href^="#"]');
const sidebar = document.getElementById('sidebar');
const mainContent = document.getElementById('mainContent');
const menuToggle = document.getElementById('menuToggle');

/**
 * Controla la visibilidad de las secciones y recarga datos.
 */
function updateView() {
    // 1. Determina la sección activa por el hash, por defecto es #usuarios
    const hash = window.location.hash || '#usuarios'; 
    const targetId = hash.substring(1); // 'usuarios', 'cursos', 'matriculas'
    
    // 2. Ocultar todas las secciones
    sections.forEach(section => {
        section.style.display = 'none';
    });

    // 3. Mostrar la sección activa
    const activeSection = document.querySelector(hash);
    if (activeSection) {
        activeSection.style.display = 'block';
    }
    
    // 4. Marca el enlace activo en la barra lateral
    navLinks.forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('href') === hash) {
            link.classList.add('active');
        }
    });

    // 5. Cargar datos según la sección
    switch (targetId) {
        case 'usuarios':
            loadUsers();
            break;
        case 'cursos':
            loadDocentes(); // Necesario para el select de creación/edición
            loadCourses();
            break;
        case 'matriculas':
            loadEnrollOptions(); 
            break;
    }
}

// Manejo de eventos de click en el sidebar (para manejar hash y vista)
navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        const targetHash = link.getAttribute('href');
        if (targetHash !== '#') { 
            window.location.hash = targetHash;
            // No llamamos a updateView aquí, ya que el evento 'hashchange' lo hará.
        }
    });
});

// Lógica de Colapso del Sidebar
let isCollapsed = window.innerWidth <= 768; // Colapsar por defecto en pantallas pequeñas

function applySidebarState() {
    sidebar.classList.toggle('collapsed', isCollapsed);
    mainContent.classList.toggle('shifted', isCollapsed);
}

function toggleSidebar() {
    isCollapsed = !isCollapsed;
    applySidebarState();
}

// Eventos del Sidebar
if (menuToggle) menuToggle.addEventListener('click', toggleSidebar);

window.addEventListener('resize', () => {
    // Forzar el colapso si la ventana es pequeña.
    if (window.innerWidth <= 768 && !isCollapsed) {
        isCollapsed = true;
        applySidebarState();
    } else if (window.innerWidth > 768) {
        // En escritorio, si estaba colapsado por una acción manual, se mantiene. 
        // Si la ventana se agranda mucho, lo expandimos por defecto.
        isCollapsed = false; 
        applySidebarState();
    }
});


// Evento de cierre de sesión
const logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
        fetch('/api/logout', { method: 'POST' }); 
        localStorage.clear();
        window.location.href = "/login.html";
    });
}


// ----------------------------------------------------------------------------------
// INICIALIZACIÓN
// ----------------------------------------------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
    const welcomeMessage = document.querySelector(".header p"); // Buscar el p dentro del header

    // 1. Verificación de Autenticación
    if (userRole !== "administrador") {
        console.warn("Acceso no autorizado. Redirigiendo al login.");
        localStorage.clear();
        window.location.href = "/login.html";
        return;
    }
    
    if (welcomeMessage) {
        welcomeMessage.textContent = `Bienvenido, Administrador (${userName || 'ID Desconocido'})`;
    }

    // 2. Lógica del Sidebar al cargar
    applySidebarState();

    // 3. Carga inicial de la vista
    window.addEventListener('hashchange', updateView);
    updateView(); // Llamada inicial
});