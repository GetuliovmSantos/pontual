import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { ReauthRequiredError } from '../src/auth.js';
import { createStore } from '../src/state.js';

test('popup bloqueado ao criar leva a reconectar, e reconectar conclui a criação', async () => {
  let blocked = true;
  const auth = {
    ensureFresh: () => (blocked ? Promise.reject(new ReauthRequiredError('x')) : Promise.resolve()),
    signIn: async () => { blocked = false; },
    hasToken: () => true,
  };
  const drive = { create: async () => ({ id: 'a', ready: true }) };
  const store = createStore({ screen: 'setup' });
  const app = createApp({ auth, drive, store });
  await app.createSpreadsheet('senai');
  assert.equal(store.get().screen, 'reconnect');
  await app.reconnect();
  assert.equal(store.get().screen, 'ready');
});

test('login cancelado volta para a tela de entrada', async () => {
  const auth = { signIn: () => Promise.reject(new ReauthRequiredError('popup_closed')) };
  const store = createStore({ screen: 'login' });
  await createApp({ auth, drive: {}, store }).signIn();
  assert.equal(store.get().screen, 'login');
  assert.ok(store.get().error);
});

function restartSetup({ createFails = 0 } = {}) {
  const calls = [];
  let failures = createFails;
  const auth = { ensureFresh: async () => {}, signIn: async () => {}, hasToken: () => true };
  const drive = {
    archive: async (id, options) => { calls.push(['archive', id, options.trash]); },
    create: async (preset, options) => {
      calls.push(['create', preset, options]);
      if (failures-- > 0) throw new Error('falha de rede');
      return { id: 'nova', ready: true };
    },
    repair: async (id) => { calls.push(['repair', id]); },
    locate: async () => ({ id: 'a', ready: true }),
  };
  const store = createStore({ screen: 'ready', sheet: { id: 'antiga', ready: true } });
  return { app: createApp({ auth, drive, store }), store, calls };
}

test('começar de novo arquiva a planilha atual e cria outra com o perfil escolhido', async () => {
  const { app, store, calls } = restartSetup();
  await app.restart('generic', { trash: true });
  assert.deepEqual(calls, [['archive', 'antiga', true], ['create', 'generic', { forceNew: true }]]);
  assert.equal(store.get().sheet.id, 'nova');
});

test('se a criação falhar depois de arquivar, tentar de novo repete sem perder nada', async () => {
  const { app, store, calls } = restartSetup({ createFails: 1 });
  await app.restart('senai');
  assert.equal(store.get().screen, 'error');
  await app.retry();
  assert.equal(store.get().screen, 'ready');
  assert.deepEqual(calls.map((c) => c[0]), ['archive', 'create', 'archive', 'create']);
});

test('planilha que sumiu leva ao primeiro acesso com o aviso', async () => {
  const auth = { ensureFresh: async () => {}, signIn: async () => {}, hasToken: () => true };
  const drive = { locate: async () => ({ missing: true, lost: true }) };
  const store = createStore({ screen: 'login' });
  await createApp({ auth, drive, store }).findAgain();
  assert.deepEqual([store.get().screen, store.get().lost], ['setup', true]);
});

test('reparar chama o reparo e recarrega a planilha', async () => {
  const { app, store, calls } = restartSetup();
  await app.repair();
  assert.deepEqual(calls, [['repair', 'antiga']]);
  assert.equal(store.get().screen, 'ready');
});

function sheetsSetup() {
  const calls = [];
  const auth = { ensureFresh: async () => {}, signIn: async () => {}, hasToken: () => true };
  const drive = {
    listActive: async () => [{ id: 'a' }, { id: 'b' }],
    listArchived: async () => [{ id: 'z' }],
    archive: async (id) => { calls.push(['archive', id]); },
    restore: async (id) => { calls.push(['restore', id]); },
    use: async (id) => { calls.push(['use', id]); },
    locate: async () => ({ id: 'novo', ready: true }),
  };
  const store = createStore({ screen: 'ready', sheet: { id: 'a', ready: true } });
  return { app: createApp({ auth, drive, store }), store, calls };
}

test('listar planilhas guarda as ativas e as arquivadas sem trocar de tela', async () => {
  const { app, store } = sheetsSetup();
  await app.listSheets();
  assert.equal(store.get().screen, 'ready');
  assert.deepEqual([store.get().others.active.length, store.get().others.archived.length], [2, 1]);
});

test('arquivar outra planilha atualiza a lista; erro vira mensagem, não troca de tela', async () => {
  const { app, store, calls } = sheetsSetup();
  await app.archiveSheet('b');
  assert.deepEqual(calls, [['archive', 'b']]);
  const failing = createApp({
    auth: { ensureFresh: async () => {} },
    drive: { archive: async () => { throw new Error('sem acesso'); } },
    store,
  });
  await failing.archiveSheet('b');
  assert.equal(store.get().othersError, 'sem acesso');
  assert.equal(store.get().screen, 'ready');
});

test('usar e restaurar planilha reabrem o app na planilha escolhida', async () => {
  const { app, store, calls } = sheetsSetup();
  await app.useSheet('b');
  await app.restoreSheet('z');
  assert.deepEqual(calls, [['use', 'b'], ['restore', 'z'], ['use', 'z']]);
  assert.equal(store.get().sheet.id, 'novo');
});
