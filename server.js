const express = require('express');
const db = require('./db');
const cors = require('cors');
const multer = require('multer');
const xlsx = require('xlsx');
const fs = require('fs');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

const upload = multer({ dest: 'uploads/' });

app.get('/buscar', (req, res) => {
  const q = req.query.q || "";
  const query = `
    SELECT * FROM productos
    WHERE codigo LIKE ? COLLATE NOCASE OR nombre LIKE ? COLLATE NOCASE
  `;
  const params = [`%${q}%`, `%${q}%`];

  db.all(query, params, (err, rows) => {
    if (err) {
      console.error("Error en consulta de búsqueda:", err);
      return res.status(500).json({ error: "Error interno" });
    }
    res.json(rows);
  });
});

app.post('/actualizar-cantidad', (req, res) => {
  const { id, cantidad } = req.body;
  if (typeof id !== "number" || typeof cantidad !== "number" || cantidad < 0) {
    return res.status(400).json({ error: "Datos inválidos" });
  }
  const query = `UPDATE productos SET cantidad = ? WHERE id = ?`;
  db.run(query, [cantidad, id], function (err) {
    if (err) {
      console.error("Error actualizando cantidad:", err);
      return res.status(500).json({ error: "Error interno" });
    }
    res.json({ mensaje: "Cantidad actualizada" });
  });
});

app.post('/editar', (req, res) => {
  const { id, campo, valor } = req.body;
  if (typeof id !== "number" || !['codigo', 'nombre'].includes(campo) || typeof valor !== "string" || valor.trim() === "") {
    return res.status(400).json({ error: "Datos inválidos" });
  }
  const query = `UPDATE productos SET ${campo} = ? WHERE id = ?`;
  db.run(query, [valor.trim(), id], function (err) {
    if (err) {
      console.error("Error editando campo:", err);
      return res.status(500).json({ error: "Error interno" });
    }
    res.json({ mensaje: "Campo editado" });
  });
});

app.post('/agregar', (req, res) => {
  const { codigo, nombre, cantidad } = req.body;
  if (!codigo || !nombre || typeof cantidad !== 'number' || cantidad < 0) {
    return res.status(400).json({ error: "Datos inválidos" });
  }
  const sql = `INSERT INTO productos (codigo, nombre, cantidad) VALUES (?, ?, ?)`;
  db.run(sql, [codigo, nombre, cantidad], function (err) {
    if (err) {
      if (err.message.includes('UNIQUE constraint failed')) {
        return res.status(400).json({ error: "Código ya existe" });
      }
      return res.status(500).json({ error: "Error al agregar producto" });
    }
    res.json({ success: true, id: this.lastID });
  });
});

// ✔ Importación desde Excel SIN duplicar ni reemplazar productos existentes
app.post('/importar-excel', upload.single("archivo"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Archivo no recibido" });

  try {
    const workbook = xlsx.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const hoja = workbook.Sheets[sheetName];
    const datos = xlsx.utils.sheet_to_json(hoja, { defval: "" });

    fs.unlinkSync(req.file.path); // eliminar archivo temporal

    if (datos.length === 0) {
      return res.status(400).json({ error: "Archivo Excel vacío o mal formado" });
    }

    let insertados = 0;
    let duplicados = 0;
    let errores = [];

    const insertarSiguiente = (index) => {
      if (index >= datos.length) {
        return res.json({ insertados, duplicados, errores });
      }

      const fila = datos[index];
      const codigo = fila.codigo || fila.Codigo || fila['Código'];
      const nombre = fila.nombre || fila.Nombre || fila['Nombre'];
      const cantidadRaw = fila.cantidad || fila.Cantidad || fila['Cantidad'];

      if (!codigo || !nombre || cantidadRaw === undefined || cantidadRaw === null) {
        errores.push({ fila: index + 2, error: "Datos incompletos" });
        return insertarSiguiente(index + 1);
      }

      const cantidad = parseInt(cantidadRaw);
      if (isNaN(cantidad) || cantidad < 0) {
        errores.push({ fila: index + 2, error: "Cantidad inválida" });
        return insertarSiguiente(index + 1);
      }

      db.get("SELECT id FROM productos WHERE codigo = ?", [codigo.toString()], (err, row) => {
        if (err) {
          errores.push({ fila: index + 2, error: "Error al consultar DB" });
          return insertarSiguiente(index + 1);
        }

        if (row) {
          duplicados++;
          return insertarSiguiente(index + 1);
        }

        db.run(
          "INSERT INTO productos (codigo, nombre, cantidad) VALUES (?, ?, ?)",
          [codigo.toString(), nombre.toString(), cantidad],
          (err) => {
            if (err) {
              errores.push({ fila: index + 2, error: err.message });
            } else {
              insertados++;
            }
            insertarSiguiente(index + 1);
          }
        );
      });
    };

    insertarSiguiente(0);

  } catch (e) {
    console.error("Error procesando archivo Excel:", e);
    res.status(500).json({ error: "Error procesando archivo Excel" });
  }
});

// Endpoint para listar todos los productos
app.get('/productos', (req, res) => {
  const query = `SELECT * FROM productos ORDER BY id ASC`;
  db.all(query, [], (err, rows) => {
    if (err) {
      console.error("Error obteniendo productos:", err);
      return res.status(500).json({ error: "Error interno" });
    }
    res.json(rows);
  });
});

app.listen(PORT, () => {
  console.log(`Servidor escuchando en puerto ${PORT}`);
});
