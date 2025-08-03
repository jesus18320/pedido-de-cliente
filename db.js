const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./productos.db');

function migrarDescripcionANombre() {
  db.serialize(() => {
    db.all(`PRAGMA table_info(productos)`, (err, columns) => {
      if (err) return;

      const tieneDescripcion = columns.some(col => col.name === 'descripcion');
      const tieneNombre = columns.some(col => col.name === 'nombre');

      if (tieneNombre) return;
      if (!tieneDescripcion) return;

      db.run(`DROP TABLE IF EXISTS productos_nuevo`, (err) => {
        if (err) return;

        db.run(`
          CREATE TABLE productos_nuevo (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            codigo TEXT UNIQUE,
            nombre TEXT,
            cantidad INTEGER DEFAULT 0
          )
        `, (err) => {
          if (err) return;

          db.run(`
            INSERT INTO productos_nuevo (id, codigo, nombre, cantidad)
            SELECT id, codigo, descripcion, cantidad FROM productos
          `, (err) => {
            if (err) return;

            db.run(`DROP TABLE productos`, (err) => {
              if (err) return;

              db.run(`ALTER TABLE productos_nuevo RENAME TO productos`, (err) => {
                if (err) return;
              });
            });
          });
        });
      });
    });
  });
}

function migrarEliminarNombre() {
  db.serialize(() => {
    db.all(`PRAGMA table_info(productos)`, (err, columns) => {
      if (err) return;

      const tieneNombre = columns.some(col => col.name === 'nombre');
      if (!tieneNombre) return;

      db.run(`DROP TABLE IF EXISTS productos_nuevo`, (err) => {
        if (err) return;

        db.run(`
          CREATE TABLE productos_nuevo (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            codigo TEXT UNIQUE,
            descripcion TEXT,
            cantidad INTEGER DEFAULT 0
          )
        `, (err) => {
          if (err) return;

          db.run(`
            INSERT OR IGNORE INTO productos_nuevo (id, codigo, descripcion, cantidad)
            SELECT id, codigo, descripcion, cantidad FROM productos
          `, (err) => {
            if (err) return;

            db.run(`DROP TABLE IF EXISTS productos`, (err) => {
              if (err) return;

              db.run(`ALTER TABLE productos_nuevo RENAME TO productos`, (err) => {
                if (err) return;
              });
            });
          });
        });
      });
    });
  });
}

migrarDescripcionANombre();

// migrarEliminarNombre();

module.exports = db;
