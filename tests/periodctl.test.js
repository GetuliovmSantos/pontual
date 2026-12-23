import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReauthRequiredError } from '../src/auth.js';
import { createPeriods } from '../src/periodctl.js';
import { createStore } from '../src/state.js';
import { periodView } from '../src/ui/period.js';
import { fakeDom } from './fake-dom.js';

const activities = [{ name: 'Turma X', type: 'Sala', active: true }];
const form = (over = {}) => ({
  activity: 'Turma X', from: '2027-01-04', to: '2027-01-08', weekdays: [1, 2, 3, 4, 5],
  label: 'T1',
  slots: [{ shift: 'Manhã', start: '07:10', end: '12:30' }], ...over,
});

function setup() {
  const launched = [];
  const sheet = { records: [] };
  const fail = { next: null };
  let reloads = 0;
  const session = { id: 'x', hold: null };
  const writes = [];
  const sheets = {
    load: async () => { await session.hold; return { records: [...sheet.records], activities }; },
    saveMany: async (id, records) => {
      writes.push(id);
      if (fail.next) { const error = fail.next; fail.next = null; throw error; }
      const known = new Set(sheet.records.map((r) => r.id));
      const fresh = records.filter((r) => !known.has(r.id));
      sheet.records.push(...fresh);
      return fresh.length;
    },
    removeMany: async (id, ids) => {
      writes.push(id);
      await session.hold;
      const before = sheet.records.length;
      sheet.records = sheet.records.filter((r) => !ids.includes(r.id));
      return before - sheet.records.length;
    },
  };
  const store = createStore({});
  let n = 0;
  const periods = createPeriods({
    auth: { ensureFresh: async () => {}, signIn: async () => {} },
    sheets, store, data: () => ({ records: sheet.records, activities }),
    reload: async () => { reloads += 1; }, // Fora da conta não há planilha: ler o id lança, como em ui/main.js.
    sheetId: () => { if (!session.id) throw new TypeError('sem planilha'); return session.id; }, newId: () => `ID-${(n += 1)}-abcdef`,
    onLaunched: () => launched.push(1),
  });
  return { periods, store, sheet, fail, reloads: () => reloads, launched, session, writes };
}

test('a prévia não grava nada e mostra o que seria criado', () => {
  const { periods, store, sheet } = setup();
  periods.preview(form());
  assert.equal(store.get().preview.plan.records.length, 5);
  assert.equal(sheet.records.length, 0);
});

test('formulário com erro mostra os erros e nenhuma prévia', () => {
  const { periods, store } = setup();
  periods.preview(form({ weekdays: [] }));
  assert.equal(store.get().preview, null);
  assert.match(store.get().errors[0], /dia da semana/);
});

test('desmarcar um dia refaz a prévia sem mudar os ids dos outros', () => {
  const { periods, store } = setup();
  periods.preview(form());
  const before = store.get().preview.plan.records.map((r) => r.id);
  periods.toggleDay('2027-01-05', false);
  const after = store.get().preview.plan.records.map((r) => r.id);
  assert.equal(after.length, 4);
  assert.deepEqual(after, before.filter((id) => id !== before[1]));
});

test('confirmar grava tudo, recarrega e limpa a prévia', async () => {
  const { periods, store, sheet, reloads } = setup();
  periods.preview(form());
  await periods.confirm();
  assert.equal(sheet.records.length, 5);
  assert.equal(reloads(), 1);
  assert.equal(store.get().preview, null);
  assert.equal(store.get().message, '5 turnos lançados.');
});

test('se a planilha mudou depois da prévia, mostra a prévia nova e não grava', async () => {
  const { periods, store, sheet } = setup();
  periods.preview(form());
  sheet.records.push({ id: 'outro', date: '2027-01-05', shift: 'Manhã', activity: 'Turma X', type: 'Sala', start: 430, end: 750 });
  await periods.confirm();
  assert.equal(sheet.records.length, 1);
  assert.match(store.get().message, /mudou desde a prévia/);
  assert.equal(store.get().preview.plan.records.length, 4);
  await periods.confirm();
  assert.equal(sheet.records.length, 5);
});

test('falha de rede mantém a prévia e repetir não duplica', async () => {
  const { periods, store, sheet, fail } = setup();
  periods.preview(form());
  fail.next = new ReauthRequiredError('popup');
  await periods.confirm();
  assert.equal(store.get().failure.reauth, true);
  assert.ok(store.get().preview);
  assert.equal(sheet.records.length, 0);
  await periods.retry();
  assert.equal(sheet.records.length, 5);
  await periods.confirm();
  assert.equal(sheet.records.length, 5);
});

test('excluir o período apaga só os turnos do lote', async () => {
  const { periods, store, sheet } = setup();
  periods.preview(form());
  await periods.confirm();
  sheet.records.push({ id: 'manual', date: '2027-01-04', shift: 'Tarde', activity: 'Turma X', type: 'Sala', start: 780, end: 900 });
  const [batch] = (await import('../src/period.js')).periodBatches(sheet.records);
  periods.askRemove(batch.id);
  assert.equal(store.get().confirmingBatch, batch.id);
  await periods.removeBatch(batch.id);
  assert.deepEqual(sheet.records.map((r) => r.id), ['manual']);
  assert.match(store.get().message, /5 turnos apagados/);
});

test('depois de lançar, avisa a tela para limpar o formulário; erro, falha ou prévia mudada não limpam', async () => {
  const { periods, sheet, fail, launched } = setup();
  periods.preview(form({ weekdays: [] })); // formulário com erro
  await periods.confirm();
  assert.equal(launched.length, 0);
  periods.preview(form());
  fail.next = new ReauthRequiredError('popup');
  await periods.confirm(); // falha de rede
  assert.equal(launched.length, 0);
  sheet.records.push({ id: 'outro', date: '2027-01-05', shift: 'Manhã', activity: 'Turma X', type: 'Sala', start: 430, end: 750 });
  await periods.retry(); // a planilha mudou: pede nova confirmação
  assert.equal(launched.length, 0);
  await periods.confirm();
  assert.equal(launched.length, 1);
});

test('mensagem usa o que a prévia mostrou, no singular e no plural', async () => {
  const one = setup();
  one.periods.preview(form({ to: '2027-01-04' }));
  await one.periods.confirm();
  assert.equal(one.store.get().message, '1 turno lançado.');
  const again = setup();
  again.periods.preview(form());
  await again.periods.confirm();
  assert.equal(again.store.get().message, '5 turnos lançados.');
});

const held = (session) => {
  let release;
  session.hold = new Promise((resolve) => { release = resolve; });
  return () => release();
};

test('confirmação pendente não grava nem mexe na tela depois de trocar de conta', async () => {
  for (const other of ['B', null]) {
    const { periods, store, session, writes, launched } = setup();
    periods.preview(form());
    const release = held(session);
    const pending = periods.confirm();
    session.id = other;
    periods.open();
    release();
    await pending;
    assert.deepEqual(writes, []);
    assert.equal(launched.length, 0);
    assert.deepEqual([store.get().status, store.get().message, store.get().preview, store.get().failure], ['idle', '', null, null]);
  }
});

test('exclusão pendente não deixa mensagem na conta seguinte', async () => {
  const { periods, store, sheet, session, reloads } = setup();
  periods.preview(form());
  await periods.confirm();
  const [batch] = (await import('../src/period.js')).periodBatches(sheet.records);
  const release = held(session);
  const pending = periods.removeBatch(batch.id);
  await new Promise((resolve) => setImmediate(resolve));
  session.id = 'B';
  periods.open();
  release();
  await pending;
  assert.equal(store.get().message, '');
  assert.equal(reloads(), 1);
});

test('depois de confirmação sem resposta, desmarcar um dia não muda a prévia', async () => {
  const { periods, store, fail } = setup();
  periods.preview(form());
  fail.next = new Error('sem resposta');
  await periods.confirm();
  periods.toggleDay('2027-01-05', false);
  assert.deepEqual(store.get().preview.overrides, {});
});

test('descartar a prévia leva junto o "Tentar de novo"', async () => {
  const { periods, store, fail } = setup();
  periods.preview(form());
  fail.next = new Error('sem resposta');
  await periods.confirm();
  periods.discardPreview();
  assert.equal(store.get().failure, null);
});

test('formulário mudado depois da prévia: refaz a prévia e não grava', async () => {
  const { periods, store, sheet } = setup();
  periods.preview(form());
  await periods.confirm(undefined, form({ from: '2027-01-11', to: '2027-01-12' }));
  assert.equal(sheet.records.length, 0);
  assert.equal(store.get().preview.plan.records.length, 2);
  assert.match(store.get().message, /O formulário mudou/);
  // Mesmo conteúdo, com os dias remarcados em outra ordem, grava.
  await periods.confirm(undefined, form({ from: '2027-01-11', to: '2027-01-12', weekdays: [5, 4, 3, 2, 1] }));
  assert.equal(sheet.records.length, 2);
});

test('tela: "Não" vem antes de "Sim, excluir", e os dias travam enquanto a confirmação está sem resposta', async () => {
  const { periods, store, sheet, fail } = setup();
  periods.preview(form());
  await periods.confirm();
  const [batch] = (await import('../src/period.js')).periodBatches(sheet.records);
  periods.askRemove(batch.id);
  periods.preview(form({ from: '2027-01-11', to: '2027-01-15' }));
  periods.askRemove(batch.id);
  fail.next = new Error('sem resposta');
  await periods.confirm();
  periods.askRemove(batch.id);
  const dom = fakeDom();
  const records = { activities, records: sheet.records, classes: [], params: [], conversion: [], report: {}, loaded: true };
  const view = periodView({
    periods: { controller: periods, get state() { return store.get(); } }, records: { state: records },
    ui: { state: { periodDraft: form({ label: '' }) }, quiet() {}, set() {} }, today: () => '2027-01-11',
  });
  const ids = dom.all(view).map((node) => node.attrs.id).filter(Boolean);
  assert.ok(ids.indexOf(`pb-no-${batch.id}`) < ids.indexOf(`pb-yes-${batch.id}`));
  assert.equal(dom.all(view).find((node) => node.attrs.id === 'pv-2027-01-11').attrs.disabled, '');
  dom.restore();
});

test('turma no período: exige curso e UC para cadastrar, e cadastra depois de lançar', async () => {
  const sheet = { records: [] };
  const added = [];
  const store = createStore({});
  const types = [{ name: 'Aula', type: 'Sala', active: true }, { name: 'Reunião', type: 'Extra', active: true }];
  const periods = createPeriods({
    auth: { ensureFresh: async () => {}, signIn: async () => {} },
    sheets: { load: async () => ({ records: sheet.records, activities: types }), saveMany: async (id, records) => { sheet.records.push(...records); } },
    store, data: () => ({ records: sheet.records, activities: types, classes: [] }), reload: async () => {},
    sheetId: () => 'x', newId: () => 'abcdefgh', addClass: async (cls) => { added.push(cls); return true; },
  });
  const fields = form({ activity: 'Aula', label: 'T9', adding: { previous: '' }, course: '', unit: '', code: '' });
  periods.preview(fields);
  assert.match(store.get().errors[0], /curso/);
  periods.preview({ ...fields, course: 'Redes', unit: 'Cabos' });
  await periods.confirm();
  assert.deepEqual(added, [{ name: 'Redes · Cabos', course: 'Redes', unit: 'Cabos', code: '' }]);
  assert.equal(sheet.records[0].note, 'Redes · Cabos');
  assert.match(store.get().message, /Turma "Redes · Cabos" cadastrada/);
  // Atividade extra: a turma que ficou no formulário não vai junto.
  sheet.records = [];
  periods.preview({ ...fields, activity: 'Reunião' });
  assert.match(store.get().preview.plan.records[0].note, /^Período /);
  await periods.confirm();
  assert.equal(added.length, 1);
});

test('vários dias: aula em sala sem turma não gera prévia', () => {
  const { periods, store } = setup();
  periods.preview(form({ label: '' }));
  assert.equal(store.get().preview, null);
  assert.deepEqual(store.get().errors, ['Escolha a turma ou cadastre uma.']);
});
