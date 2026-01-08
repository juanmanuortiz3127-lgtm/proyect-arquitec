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