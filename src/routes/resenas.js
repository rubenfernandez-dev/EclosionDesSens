const express = require('express');
const { rateLimit } = require('express-rate-limit');
const db = require('../config/db');

const publicRouter = express.Router();
const adminRouter = express.Router();
const states = new Set(['pendiente', 'aprobada', 'rechazada']);
const limitSubmissions = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, code: 'rate_limit' }
});

function parseId(value) {
  return typeof value === 'string' && /^[1-9][0-9]{0,9}$/.test(value) &&
    Number(value) <= 4294967295 ? Number(value) : null;
}

function route(handler) {
  return (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    handler(req, res).catch(next);
  };
}

function createReview(allowUnrated) {
  return route(async (req, res) => {
    const { autor, texto, estrellas, consentimiento } = req.body || {};
    const author = typeof autor === 'string' ? autor.trim() : '';
    const comment = typeof texto === 'string' ? texto.trim() : '';
    const validRating = (Number.isInteger(estrellas) && estrellas >= 1 && estrellas <= 5) ||
      (allowUnrated && estrellas === null);
    if (!author || author.length > 60 || !comment || comment.length > 1500 ||
        !validRating || consentimiento !== true) {
      return res.status(400).json({ success: false, code: 'invalid' });
    }

    await db.execute(
      'INSERT INTO resenas (autor, texto, estrellas) VALUES (?, ?, ?)',
      [author, comment, estrellas]
    );
    return res.status(201).json({ success: true });
  });
}

publicRouter.get('/', route(async (req, res) => {
  const before = req.query.antes === undefined ? null : parseId(req.query.antes);
  if (req.query.antes !== undefined && before === null) {
    return res.status(400).json({ success: false, code: 'invalid' });
  }

  const [rows] = await db.execute(
    "SELECT id, autor, texto, estrellas FROM resenas WHERE estado = 'aprobada'" +
      (before === null ? '' : ' AND id < ?') + ' ORDER BY id DESC LIMIT 4',
    before === null ? [] : [before]
  );
  const reviews = rows.slice(0, 3);
  return res.json({ success: true, reviews, next: rows.length > 3 ? reviews[2].id : null });
}));

publicRouter.post('/', limitSubmissions, createReview(false));
adminRouter.post('/', createReview(true));

adminRouter.get('/', route(async (req, res) => {
  const state = req.query.estado ?? 'pendiente';
  const before = req.query.antes === undefined ? null : parseId(req.query.antes);
  if (!states.has(state) || (req.query.antes !== undefined && before === null)) {
    return res.status(400).json({ success: false, code: 'invalid' });
  }

  const [rows] = await db.execute(
    'SELECT id, autor, texto, estrellas, estado, creada_en FROM resenas WHERE estado = ?' +
      (before === null ? '' : ' AND id < ?') + ' ORDER BY id DESC LIMIT 26',
    before === null ? [state] : [state, before]
  );
  const reviews = rows.slice(0, 25);
  return res.json({ success: true, reviews, next: rows.length > 25 ? reviews[24].id : null });
}));

adminRouter.patch('/:id', route(async (req, res) => {
  const id = parseId(req.params.id);
  const { estado, estadoAnterior } = req.body || {};
  if (id === null || !states.has(estado) || !states.has(estadoAnterior) || estado === estadoAnterior) {
    return res.status(400).json({ success: false, code: 'invalid' });
  }

  const [result] = await db.execute('UPDATE resenas SET estado = ? WHERE id = ? AND estado = ?',
    [estado, id, estadoAnterior]);
  if (!result.affectedRows) {
    return res.status(409).json({ success: false, message: 'La reseña ya cambió. Actualiza el listado.' });
  }
  return res.json({ success: true });
}));

module.exports = { publicRouter, adminRouter };
