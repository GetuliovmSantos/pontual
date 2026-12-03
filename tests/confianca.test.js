// Sair, remover o acesso e o que o navegador esquece.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createAuth, ReauthRequiredError } from '../src/auth.js';
import { createDrive } from '../src/drive.js';
import { NetworkError } from '../src/http.js';
import { createRecords } from '../src/records.js';
import { createStore } from '../src/state.js';
import { createTheme } from '../src/ui/theme.js';

function authSetup(revokeReply = async () => ({ ok: true })) {
  const calls = [];
  const oauth2 = {
    initTokenClient: ({ callback }) => ({
      requestAccessToken() { queueMicrotask(() => callback({ access_token: 'segredo', expires_in: 3600, scope: 's' })); },
    }),
  };
  const fetchFn = async (url, options) => { calls.push({ url, options }); return revokeReply(); };
  return { auth: createAuth({ oauth2, clientId: 'id', scope: 's', fetchFn }), calls };
}

test('sair descarta o token da memória', async () => {
  const { auth } = authSetup();
  await auth.signIn();
  auth.signOut();
  assert.equal(auth.hasToken(), false);
  await assert.rejects(auth.fetch('u'), ReauthRequiredError);
});

test('remover o acesso envia o token só no corpo do pedido ao Google e depois o descarta', async () => {
  const { auth, calls } = authSetup();
  await auth.signIn();
  await auth.revoke();
  assert.equal(calls[0].url, 'https://oauth2.googleapis.com/revoke');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(String(calls[0].options.body), 'token=segredo');
  assert.equal(auth.hasToken(), false);
});

test('sem rede ou com recusa do Google, a remoção não é dada como feita', async () => {
  const offline = authSetup(async () => { throw new TypeError('Failed to fetch'); });
  await offline.auth.signIn();
  await assert.rejects(offline.auth.revoke(), NetworkError);
  assert.equal(offline.auth.hasToken(), true);
  const refused = authSetup(async () => ({ ok: false }));
  await refused.auth.signIn();
  await assert.rejects(refused.auth.revoke(), /não confirmou/);
  assert.equal(refused.auth.hasToken(), false);
});

test('sem token, remover o acesso pede para reconectar sem chamar o Google', async () => {
  const { auth, calls } = authSetup();
  await assert.rejects(auth.revoke(), ReauthRequiredError);
  assert.equal(calls.length, 0);
});

function appSetup({ revokeFails = false } = {}) {
  const calls = [];
  const auth = {
    ensureFresh: async () => {},
    signOut: () => calls.push('signOut'),
    revoke: async () => { if (revokeFails) throw new Error('sem rede'); calls.push('revoke'); },
  };
  const drive = { forgetShortcut: () => calls.push('forget') };
  const store = createStore({ screen: 'ready', sheet: { id: 'a' }, others: { active: [] } });
  const app = createApp({ auth, drive, store, onSignedOut: () => calls.push('clear') });
  return { app, store, calls };
}

test('sair volta para a entrada com aviso, sem dados da planilha, e mantém o atalho', () => {
  const { app, store, calls } = appSetup();
  app.signOut({ forget: false });
  const state = store.get();
  assert.deepEqual([state.screen, state.sheet, state.others], ['login', null, null]);
  assert.match(state.notice, /Você saiu/);
  assert.deepEqual(calls, ['signOut', 'clear']);
});

test('em computador compartilhado, sair esquece o atalho da planilha', () => {
  const { app, calls } = appSetup();
  app.signOut({ forget: true });
  assert.deepEqual(calls, ['signOut', 'forget', 'clear']);
});

test('remover o acesso revoga e sai; se falhar, a pessoa continua onde estava com a mensagem', async () => {
  const ok = appSetup();
  await ok.app.removeAccess();
  assert.deepEqual(ok.calls, ['revoke', 'signOut', 'clear']);
  assert.match(ok.store.get().notice, /Acesso removido/);
  const failing = appSetup({ revokeFails: true });
  await failing.app.removeAccess();
  assert.deepEqual([failing.store.get().screen, failing.store.get().accountError, failing.store.get().accountBusy], ['ready', 'sem rede', false]);
  assert.deepEqual(failing.calls, []);
});

const memoryStorage = (entries) => {
  const map = new Map(entries);
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
};

test('atalho da planilha: dá para saber se existe e para esquecer', () => {
  const storage = memoryStorage([['pontual.spreadsheetId', 'x']]);
  const drive = createDrive({ request: async () => ({}), storage });
  assert.equal(drive.hasShortcut(), true);
  drive.forgetShortcut();
  assert.equal(drive.hasShortcut(), false);
});

test('esquecer o tema apaga a escolha e volta ao automático', () => {
  const storage = memoryStorage([['pontual.theme', 'dark']]);
  const root = { dataset: { theme: 'dark' } };
  const theme = createTheme({ storage, root });
  theme.forget();
  assert.equal(theme.get(), 'auto');
  assert.equal(root.dataset.theme, undefined);
  assert.equal(storage.map.size, 0);
});

test('fechar os registros não deixa nada na memória', async () => {
  const store = createStore({});
  const records = createRecords({
    auth: { ensureFresh: async () => {} }, store, newId: () => 'n', today: () => '2026-12-03',
    sheets: { load: async () => ({ records: [{ id: 'r', date: '2026-12-01', start: 1 }], activities: [], problems: [], params: [], conversion: [] }) },
  });
  await records.open('x');
  records.close();
  assert.deepEqual([store.get().records, store.get().loaded, records.getDraft()], [[], false, null]);
});
