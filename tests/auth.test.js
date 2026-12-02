import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuth, ReauthRequiredError, ScopeDeniedError } from '../src/auth.js';

const SCOPE = 'escopo';
const granted = (token) => ({ access_token: token, expires_in: 3600, scope: SCOPE });

// Cada item de "replies" é a resposta do Google a um pedido de token.
function setup(replies, statuses = []) {
  const asked = [];
  const sent = [];
  const clock = { t: 0 };
  const oauth2 = {
    initTokenClient: ({ callback, error_callback: onError }) => ({
      requestAccessToken(overrides) {
        asked.push(overrides);
        const reply = replies.shift();
        queueMicrotask(() => (reply.type ? onError(reply) : callback(reply)));
      },
    }),
  };
  const fetchFn = async (url, options) => {
    sent.push(options.headers.Authorization);
    return { status: statuses.shift() ?? 200 };
  };
  const auth = createAuth({ oauth2, clientId: 'id', scope: SCOPE, fetchFn, now: () => clock.t });
  return { auth, asked, sent, clock };
}

test('envia o token nas requisições', async () => {
  const { auth, sent } = setup([granted('a')]);
  await auth.signIn();
  await auth.fetch('u');
  assert.deepEqual(sent, ['Bearer a']);
});

test('após 401 renova uma vez e repete a requisição', async () => {
  const { auth, asked, sent } = setup([granted('a'), granted('b')], [401, 200]);
  await auth.signIn();
  assert.equal((await auth.fetch('u')).status, 200);
  assert.deepEqual(sent, ['Bearer a', 'Bearer b']);
  assert.deepEqual(asked[1], { prompt: '' });
});

test('401 repetido pede reconexão', async () => {
  const { auth, sent } = setup([granted('a'), granted('b')], [401, 401]);
  await auth.signIn();
  await assert.rejects(auth.fetch('u'), ReauthRequiredError);
  assert.equal(sent.length, 2);
  assert.equal(auth.hasToken(), false);
});

test('popup bloqueado na renovação pede reconexão', async () => {
  const { auth } = setup([granted('a'), { type: 'popup_failed_to_open' }], [401]);
  await auth.signIn();
  await assert.rejects(auth.fetch('u'), ReauthRequiredError);
});

test('permissão não concedida é um erro', async () => {
  const { auth } = setup([{ ...granted('a'), scope: 'outro' }]);
  await assert.rejects(auth.signIn(), ScopeDeniedError);
  assert.equal(auth.hasToken(), false);
});

test('ensureFresh só pede token quando está perto de expirar', async () => {
  const { auth, asked, clock } = setup([granted('a'), granted('b')]);
  await auth.signIn();
  await auth.ensureFresh();
  assert.equal(asked.length, 1);
  clock.t = 56 * 60 * 1000;
  await auth.ensureFresh();
  assert.equal(asked.length, 2);
});

test('dois 401 simultâneos renovam o token uma vez e mantêm o token novo nas duas requisições', async () => {
  const { auth, asked, sent } = setup([granted('a'), granted('b')], [401, 401, 200, 200]);
  await auth.signIn();
  const [r1, r2] = await Promise.all([auth.fetch('u1'), auth.fetch('u2')]);
  assert.deepEqual([r1.status, r2.status], [200, 200]);
  assert.equal(asked.length, 2);
  assert.deepEqual(sent, ['Bearer a', 'Bearer a', 'Bearer b', 'Bearer b']);
  assert.equal(auth.hasToken(), true);
});
