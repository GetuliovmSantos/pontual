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
