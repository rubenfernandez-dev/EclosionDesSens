const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');
const Module = require('node:module');
const express = require('express');

test('las reseñas pasan de pendientes a públicas solo tras moderación autenticada', async () => {
  const records = [];
  const dbPath = require.resolve('../src/config/db');
  require.cache[dbPath] = {
    exports: {
      async execute(sql, values) {
        if (sql.startsWith('INSERT')) {
          assert.doesNotMatch(sql, /estado/);
          const [autor, texto, estrellas] = values;
          records.unshift({ id: records.length + 1, autor, texto, estrellas, estado: 'pendiente' });
          return [{ affectedRows: 1 }];
        }
        if (sql.startsWith('UPDATE')) {
          const [estado, id, previous] = values;
          const record = records.find(r => r.id === id && r.estado === previous);
          if (record) record.estado = estado;
          return [{ affectedRows: Number(Boolean(record)) }];
        }
        if (sql.includes("estado = 'aprobada'")) {
          const [before] = values;
          assert.match(sql, /ORDER BY id DESC LIMIT 4/);
          return [records.filter(r => r.estado === 'aprobada' && (!before || r.id < before))
            .slice(0, 4).map(({ estado, ...r }) => r)];
        }
        assert.match(sql, /WHERE estado = \?/);
        const [state] = values;
        return [records.filter(r => r.estado === state)];
      }
    }
  };

  // Exercise moderation and CSRF without MySQL or login/rate-limit dependencies.
  const originalLoad = Module._load;
  let publicRouter;
  let adminRouter;
  try {
    Module._load = function (name, ...args) {
      if (name === 'bcryptjs') return {};
      if (name === 'express-rate-limit') return { rateLimit: () => (_req, _res, next) => next() };
      return originalLoad.call(this, name, ...args);
    };
    ({ publicRouter } = require('../src/routes/resenas'));
    adminRouter = require('../src/routes/admin');
  } finally {
    Module._load = originalLoad;
  }
  const app = express();
  app.use(express.json());
  app.use('/api/resenas', publicRouter);
  app.use('/api/admin', (req, _res, next) => {
    if (req.get('Authorization') === 'test-session') {
      req.session = { user: { username: 'test-admin' }, csrfToken: 'test-csrf-token' };
    }
    next();
  }, adminRouter);

  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const publicPath = '/api/resenas';
    const adminPath = '/api/admin/resenas';
    const auth = { Authorization: 'test-session', 'X-CSRF-Token': 'test-csrf-token' };
    const submit = { autor: 'A.', texto: 'Comentario de prueba', estrellas: 5, consentimiento: true };
    function request(path, method = 'GET', body, headers = {}) {
      return fetch(origin + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    }

    assert.equal((await request(adminPath)).status, 401);
    assert.equal((await request(publicPath, 'POST', { ...submit, consentimiento: false })).status, 400);
    assert.equal((await request(publicPath, 'POST', { ...submit, estado: 'aprobada' })).status, 201);
    assert.deepEqual((await (await request(publicPath)).json()).reviews, []);
    assert.equal((await (await request(adminPath, 'GET', undefined, auth)).json()).reviews.length, 1);
    const approval = { estado: 'aprobada', estadoAnterior: 'pendiente' };
    assert.equal((await request(adminPath + '/1', 'PATCH', approval, { Authorization: auth.Authorization })).status, 403);
    assert.equal((await request(adminPath + '/1', 'PATCH', approval, auth)).status, 200);
    assert.equal((await request(adminPath + '/1', 'PATCH', approval, auth)).status, 409);
    for (let i = 2; i <= 4; i++) {
      assert.equal((await request(adminPath, 'POST', { ...submit, estrellas: null }, auth)).status, 201);
      assert.equal((await request(adminPath + '/' + i, 'PATCH', approval, auth)).status, 200);
    }
    const page = await (await request(publicPath)).json();
    assert.deepEqual(page.reviews.map(r => r.id), [4, 3, 2]);
    assert.equal(page.next, 2);
    assert.equal(page.reviews[0].estrellas, null);
    const rest = await (await request(publicPath + '?antes=' + page.next)).json();
    assert.deepEqual(rest.reviews.map(r => r.id), [1]);
    assert.equal(rest.next, null);
    assert.equal((await request(adminPath + '/1', 'PATCH', {
      estado: 'rechazada', estadoAnterior: 'aprobada'
    }, auth)).status, 200);
    assert.deepEqual((await (await request(publicPath + '?antes=2')).json()).reviews, []);
  } finally {
    server.close();
    delete require.cache[dbPath];
  }
});
