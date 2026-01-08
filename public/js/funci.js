document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const feedbackMessage = document.getElementById('feedback-message');
    const loginBtn = document.querySelector('.loginBtn');
    const spinner = document.querySelector('.spinner');
    const togglePassword = document.getElementById('togglePassword');

    // 1. Funcionalidad del botón mostrar/ocultar contraseña
    if (togglePassword) {
        togglePassword.addEventListener('click', () => {
            const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
            passwordInput.setAttribute('type', type);
            togglePassword.classList.toggle('fa-eye');
            togglePassword.classList.toggle('fa-eye-slash');
        });
    }

    // 2. Manejo del envío del formulario de Login
    if (loginForm) {
        loginForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            
            // Limpiar mensajes y deshabilitar botón
            feedbackMessage.textContent = '';
            loginBtn.disabled = true;
            spinner.style.display = 'inline-block'; // Mostrar spinner si lo tienes estilizado
            loginBtn.innerHTML = 'Accediendo... <span class="spinner"></span>'; // Mejorar feedback visual

            const nombre_usuario = usernameInput.value.trim();
            const password = passwordInput.value;

            try {
                const response = await fetch('/api/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ nombre_usuario, password })
                });

                const data = await response.json();

                if (data.success) {
                    feedbackMessage.textContent = '¡Inicio de sesión exitoso! Redirigiendo...';
                    feedbackMessage.style.color = 'green';
                    
                    // Almacenar datos de sesión (Básico, se mejorará en fases posteriores con JWT)
                    localStorage.setItem('userRole', data.rol);
                    localStorage.setItem('userId', data.userId);
                    
                    // Redirección por Rol (Se asume que estas rutas HTML existirán)
                    switch (data.rol) {
                        case 'administrador':
                            window.location.href = '/admin-dashboard.html'; 
                            break;
                        case 'docente':
                            window.location.href = '/docente-dashboard.html'; 
                            break;
                        case 'estudiante':
                            window.location.href = '/estudiante-dashboard.html'; 
                            break;
                        default:
                            feedbackMessage.textContent = 'Error: Rol de usuario no reconocido.';
                            feedbackMessage.style.color = 'red';
                    }

                } else {
                    // Mensaje de error (credenciales inválidas, etc.)
                    feedbackMessage.textContent = data.message || 'Error de autenticación, intente de nuevo.';
                    feedbackMessage.style.color = 'red';
                }

            } catch (error) {
                console.error('Error al intentar iniciar sesión:', error);
                feedbackMessage.textContent = 'Error de conexión con el servidor. Intente más tarde.';
                feedbackMessage.style.color = 'red';
            } finally {
                // Restaurar botón
                loginBtn.disabled = false;
                spinner.style.display = 'none';
                loginBtn.innerHTML = 'Acceder'; // Restaurar texto original
            }
        });
    }
});