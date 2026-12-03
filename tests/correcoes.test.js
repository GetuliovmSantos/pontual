// Correções da revisão geral: renovação de acesso, rede, valores digitados à mão e mensagens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../src/auth.js';
import { monthTotals } from '../src/calc.js';
import { createRequest, NetworkError } from '../src/http.js';
import { createPeriods } from '../src/periodctl.js';
import { createRecords } from '../src/records.js';
import { parseParam } from '../src/settings.js';
import { createSettings } from '../src/settingsctl.js';
import { rowToRecord } from '../src/sheets.js';
import { createStore } from '../src/state.js';

test('dois pedidos com 401 ao mesmo tempo renovam uma vez só e nenhum descarta o token novo', async () => {
  let issued = 0;
  const oauth2 = {
    initTokenClient: ({ callback }) => ({
      requestAccessToken() { issued += 1; const t = `t${issued}`; setTimeout(() => callback({ access_token: t, expires_in: 3600, scope: 's' }), 5); },
    }),
  };
  const sent = [];
  // O token antigo (t1) dá 401; o segundo pedido recebe o 401 bem depois, quando o token já foi renovado.
  const fetchFn = async (url, options) => {
    const used = options.headers.Authorization;
    await new Promise((r) => setTimeout(r, url === 'lento' && used === 'Bearer t1' ? 30 : 1));
    sent.push(`${url}:${used}`);
    return { status: used === 'Bearer t1' ? 401 : 200 };
  };
  const auth = createAuth({ oauth2, clientId: 'id', scope: 's', fetchFn });
  await auth.signIn();
  const [a, b] = await Promise.all([auth.fetch('rapido'), auth.fetch('lento')]);
  assert.deepEqual([a.status, b.status], [200, 200]);
  assert.equal(issued, 2);
  assert.equal(auth.hasToken(), true);
});

test('sem rede, a mensagem é em português; outros erros passam como estão', async () => {
  await assert.rejects(createRequest(async () => { throw new TypeError('Failed to fetch'); })('u'), NetworkError);
  const outro = new Error('reconecte');
  await assert.rejects(createRequest(async () => { throw outro; })('u'), (e) => e === outro);
});

test('tipo digitado à mão é reconhecido; o que não for Sala conta como outra atividade', () => {
  assert.equal(rowToRecord(['a', 46357, 'Manhã', 'X', ' sala ', 0.25, 0.5]).type, 'Sala');
  assert.equal(rowToRecord(['a', 46357, 'Manhã', 'X', 'EXTRA', 0.25, 0.5]).type, 'Extra');
  const records = [{ date: '2026-12-01', shift: 'Manhã', type: '', start: 480, end: 720 }];
  const totals = monthTotals(records, [], [], '2026-12');
  assert.deepEqual([totals.extraMinutes, totals.totalMinutes], [240, 240]);
});

test('valor no formato americano é recusado em vez de virar outro número', () => {
  assert.equal(parseParam('money', '1,234.56').ok, false);
  assert.equal(parseParam('money', '1,2,3').ok, false);
  assert.equal(parseParam('money', '1.234,56').value, 1234.56);
});

test('valor inválido ou gravação em andamento não abrem o popup do Google', async () => {
  let asked = 0;
  const auth = { ensureFresh: async () => { asked += 1; }, signIn: async () => {} };
  const store = createStore({ status: 'idle' });
  const settings = createSettings({ auth, sheets: {}, store, records: {}, sheetId: () => 'x' });
  await settings.saveParam({ key: 'valorHora', text: 'abc', date: '2026-12-01' });
  const busy = createStore({ status: 'saving' });
  await createRecords({ auth, sheets: {}, store: busy, newId: () => 'n', today: () => '2026-12-01' }).save();
  assert.equal(asked, 0);
});

test('se gravou mas não conseguiu atualizar a tela, a mensagem avisa', async () => {
  const store = createStore({});
  const settings = createSettings({
    auth: { ensureFresh: async () => {} }, sheets: { updateConfig: async () => {} }, store,
    records: { load: async () => false }, sheetId: () => 'x',
  });
  await settings.addActivity({ name: 'Nova', type: 'Extra' });
  assert.match(store.get().message, /adicionada\..*não pôde ser atualizada/);
});

test('excluir período já apagado não diz que apagou zero turnos', async () => {
  const store = createStore({});
  const periods = createPeriods({
    auth: { ensureFresh: async () => {} }, sheets: { removeMany: async () => 0 }, store,
    data: () => ({ records: [], activities: [] }), reload: async () => true, sheetId: () => 'x', newId: () => 'abc',
  });
  await periods.removeBatch('abc');
  assert.equal(store.get().message, 'Esse período já não está na planilha.');
});

test('load informa se conseguiu carregar', async () => {
  const make = (load) => createRecords({
    auth: { ensureFresh: async () => {} }, sheets: { load }, store: createStore({}), newId: () => 'n', today: () => '2026-12-01',
  });
  const ok = make(async () => ({ records: [], activities: [], problems: [], params: [], conversion: [] }));
  assert.equal(await ok.open('x'), true);
  assert.equal(await make(async () => { throw new Error('x'); }).open('x'), false);
});
