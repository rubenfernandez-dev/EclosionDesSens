const fs = require('node:fs');
const path = require('node:path');
const db = require('./db');

async function migrate() {
  try {
    const sql = fs.readFileSync(path.join(__dirname, '../../migrations/001_resenas.sql'), 'utf8');
    await db.query(sql);
    console.log('Tabla de reseñas disponible.');
  } catch (error) {
    console.error('Error al preparar la tabla de reseñas:', error.code || error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

migrate();
