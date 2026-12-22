// Limite de tempo dos pedidos ao Google: sem ele, um pedido pendurado deixa o app em "Salvando…" por minutos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createAuth } from '../src/auth.js';
import { createRequest, NetworkError } from '../src/http.js';
import { createRecords } from '../src/records.js';
import { createSheets } from '../src/sheets.js';
import { createStore } from '../src/state.js';

const SLOW = /O Google demorou demais para responder/;
const oauth2 = {
  initTokenClient: ({ callback }) => ({
    requestAccessToken() { queueMicrotask(() => callback({ access_token: 't', expires_in: 3600, scope: 's' })); },
  }),
};

// Sinal que vence logo, com um timer comum: o de AbortSignal.timeout não segura o processo do teste.
function quick() {
  const controller = new AbortController();
  setTimeout(() => controller.abort(new DOMException('tempo esgotado', 'TimeoutError')), 20);
  return controller.signal;
}

// Pedido sem resposta: só termina quando o sinal desiste.
const hang = (signal) => new Promise((resolve, reject) => {
  signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
});

async function signedIn(options) {
  const auth = createAuth({ oauth2, clientId: 'id', scope: 's', ...options });
  await auth.signIn();
  return auth;
}

async function withServer(handler, run) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}/`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

// Aqui o fetch é o de verdade: confere o erro que ele lança quando o sinal vence.
for (const [when, handler] of [
  ['não responde', () => {}],
  ['para no meio da resposta', (req, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.write('{"values":['); }],
]) {
  test(`servidor que ${when}: a mensagem diz que o Google demorou`, async () => {
    await withServer(handler, async (url) => {
      const auth = await signedIn({ timeout: () => AbortSignal.timeout(200) });
      await assert.rejects(createRequest(auth.fetch)(url), (e) => e instanceof NetworkError && SLOW.test(e.message));
    });
  });
}

test('cada envio tem o seu próprio limite, também o que repete depois de um 401', async () => {
  const signals = [];
  const auth = await signedIn({
    fetchFn: async (url, options) => { signals.push(options.signal); return { status: signals.length === 1 ? 401 : 200 }; },
    timeout: () => new AbortController().signal,
  });
  await auth.fetch('u');
  assert.equal(signals.length, 2);
  assert.ok(signals[0] && signals[1] && signals[0] !== signals[1]);
});

test('o limite padrão vai no pedido; sem AbortSignal.timeout no navegador, o pedido funciona sem limite', async () => {
  const signals = [];
  const fetchFn = async (url, options) => { signals.push(options.signal); return { status: 200 }; };
  const auth = await signedIn({ fetchFn });
  await auth.fetch('u');
  assert.ok(signals[0] instanceof AbortSignal);

  const original = AbortSignal.timeout;
  AbortSignal.timeout = undefined;
  try {
    assert.equal((await auth.fetch('u')).status, 200);
    assert.equal(signals[1], undefined);
  } finally {
    AbortSignal.timeout = original;
  }
});

test('remover o acesso sem resposta: avisa da demora e continua conectado', async () => {
  const auth = await signedIn({ fetchFn: (url, options) => hang(options.signal), timeout: quick });
  await assert.rejects(auth.revoke(), SLOW);
  assert.equal(auth.hasToken(), true);
});

test('salvar com a resposta perdida: sai de "Salvando…", e tentar de novo não duplica o turno', async () => {
  const rows = [];
  let appends = 0;
  const reply = (data) => ({ ok: true, status: 200, json: async () => data });
  const fetchFn = async (url, options) => {
    if (url.includes(':batchGet')) {
      const activities = [['Reunião', 'Extra', 'Sim']];
      return reply({ valueRanges: [{ values: rows }, { values: activities }, {}, {}, {}, {}, {}, {}] });
    }
    if (url.includes(':append')) {
      appends += 1;
      rows.push(...JSON.parse(options.body).values);
      // A planilha grava, mas a resposta não chega.
      if (appends === 1) return hang(options.signal);
    }
    return reply({ values: rows });
  };
  const auth = await signedIn({ fetchFn, timeout: quick });
  const store = createStore({ status: 'idle' });
  const records = createRecords({
    auth, sheets: createSheets({ request: createRequest(auth.fetch) }), store, newId: () => 'novo', today: () => '2026-12-21',
  });
  await records.open('planilha');
  records.change('start', '08:00');
  records.change('end', '12:00');

  await records.save();
  assert.equal(store.get().status, 'idle');
  assert.match(store.get().failure.text, SLOW);

  await records.retry();
  assert.equal(store.get().failure, null);
  assert.equal(rows.length, 1);
  assert.equal(appends, 1);
});
