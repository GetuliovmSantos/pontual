import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReauthRequiredError } from '../src/auth.js';
import { createSettings } from '../src/settingsctl.js';
import { createStore } from '../src/state.js';

function setup() {
  const tabs = {
    activities: [['Aula', 'Sala', 'Sim']],
    params: [[36526, 'valorHora', 25]],
    conversion: [[36526, 320, 360]],
  };
  const fail = { next: null };
  const reloads = [];
  const sheets = {
    updateConfig: async (id, key, transform) => {
      if (fail.next) { const error = fail.next; fail.next = null; throw error; }
      tabs[key] = transform(tabs[key]);
    },
  };
  const auth = { ensureFresh: async () => {}, signIn: async () => {} };
  const store = createStore({});
  const settings = createSettings({
    auth, sheets, store, sheetId: () => 'x', records: { load: async () => { reloads.push(1); } },
  });
  return { settings, store, tabs, fail, reloads };
}

test('adicionar atividade grava, recarrega e confirma', async () => {
  const { settings, store, tabs, reloads } = setup();
  await settings.addActivity({ name: 'Evento', type: 'Extra' });
  assert.deepEqual(tabs.activities[1], ['Evento', 'Extra', 'Sim']);
  assert.equal(reloads.length, 1);
  assert.match(store.get().message, /adicionada/);
});

test('atividade duplicada é erro de validação, não falha de rede', async () => {
  const { settings, store } = setup();
  await settings.addActivity({ name: 'aula', type: 'Sala' });
  assert.match(store.get().errors[0], /Já existe/);
  assert.equal(store.get().failure, null);
  assert.equal(store.get().status, 'idle');
});

test('desativar atividade mantém a linha', async () => {
  const { settings, tabs } = setup();
  await settings.setActivityActive({ name: 'Aula', active: false });
  assert.deepEqual(tabs.activities, [['Aula', 'Sala', 'Não']]);
});

test('salvar parâmetro cria vigência nova e mantém a antiga', async () => {
  const { settings, tabs, store } = setup();
  await settings.saveParam({ key: 'valorHora', text: 'R$ 30,00', date: '2026-01-01' });
  assert.deepEqual(tabs.params, [[36526, 'valorHora', 25], [46023, 'valorHora', 30]]);
  assert.match(store.get().message, /Valor da hora salvo, valendo a partir de 01\/01\/2026/);
});

test('valor inválido não chega à planilha', async () => {
  const { settings, tabs, store } = setup();
  await settings.saveParam({ key: 'valorHora', text: 'abc', date: '2026-01-01' });
  assert.match(store.get().errors[0], /Valor da hora/);
  assert.equal(tabs.params.length, 1);
});

test('salvar conversão cria nova tabela com vigência', async () => {
  const { settings, tabs } = setup();
  await settings.saveConversion({ date: '2026-01-01', pairs: [{ real: '5:20', paid: '5:30' }] });
  assert.deepEqual(tabs.conversion, [[36526, 320, 360], [46023, 320, 330]]);
});

test('conversão com linha inválida não grava', async () => {
  const { settings, tabs, store } = setup();
  await settings.saveConversion({ date: '2026-01-01', pairs: [{ real: 'x', paid: '6:00' }] });
  assert.ok(store.get().errors.length > 0);
  assert.equal(tabs.conversion.length, 1);
});

test('falha de rede mantém o digitado em "failure" e permite repetir após reconectar', async () => {
  const { settings, store, tabs, fail } = setup();
  fail.next = new ReauthRequiredError('popup');
  await settings.saveParam({ key: 'valorHora', text: '30', date: '2026-01-01' });
  assert.equal(store.get().failure.reauth, true);
  assert.equal(store.get().message, '');
  assert.equal(tabs.params.length, 1);
  await settings.retry();
  assert.equal(store.get().failure, null);
  assert.equal(tabs.params.length, 2);
});

test('turma: salvar com troca de nome nos turnos chama renameNote e confirma a contagem', async () => {
  const { settings, store, tabs } = setup();
  tabs.classes = [['T1', 'C', 'U', '']];
  const renames = [];
  const sheets = { updateConfig: async (id, key, t) => { tabs[key] = t(tabs[key]); }, renameNote: async (id, from, to) => { renames.push([from, to]); return 3; } };
  const again = (await import('../src/settingsctl.js')).createSettings({
    auth: { ensureFresh: async () => {}, signIn: async () => {} }, sheets, store, sheetId: () => 'x', records: { load: async () => {} },
  });
  await again.saveClass({ original: 'T1', name: 'T1 nova', course: 'C', unit: 'U', code: '', renameRecords: true });
  assert.deepEqual(tabs.classes, [['T1 nova', 'C', 'U', '']]);
  assert.deepEqual(renames, [['T1', 'T1 nova']]);
  assert.match(store.get().message, /nome trocado em 3 turnos/);
  await again.saveClass({ original: 'T1 nova', name: 'T1 outra', course: 'C', unit: 'U', code: '', renameRecords: false });
  assert.equal(renames.length, 1, 'sem a troca, os turnos não são tocados');
});

test('turma: falha na troca dos turnos, "Tentar de novo" termina a troca', async () => {
  const { store, tabs } = setup();
  tabs.classes = [['T1', 'C', 'U', '']];
  const renames = [];
  const sheets = {
    updateConfig: async (id, key, t) => { tabs[key] = t(tabs[key]); },
    renameNote: async (id, from, to) => {
      renames.push([from, to]);
      if (renames.length === 1) throw new Error('503');
      return 2;
    },
  };
  const settings = (await import('../src/settingsctl.js')).createSettings({
    auth: { ensureFresh: async () => {}, signIn: async () => {} }, sheets, store, sheetId: () => 'x', records: { load: async () => {} },
  });
  await settings.saveClass({ original: 'T1', name: 'T1 nova', course: 'C', unit: 'U', code: '', renameRecords: true });
  assert.ok(store.get().failure);
  await settings.retry();
  assert.equal(store.get().failure, null);
  assert.deepEqual(tabs.classes, [['T1 nova', 'C', 'U', '']]);
  assert.equal(renames.length, 2);
  assert.match(store.get().message, /nome trocado em 2 turnos/);
});

test('pedido pendente, Sair e entrar com outra conta: os Ajustes não gravam nada na outra', async () => {
  let current = 'A';
  let release;
  const writes = [];
  const reloads = [];
  const sheets = {
    updateConfig: async (id) => { writes.push(id); await new Promise((resolve) => { release = resolve; }); },
    renameNote: async (id) => { writes.push(id); return 1; },
  };
  const store = createStore({});
  const settings = createSettings({
    auth: { ensureFresh: async () => {}, signIn: async () => {} }, sheets, store, sheetId: () => current, records: { load: async () => { reloads.push(1); } },
  });
  const pending = settings.saveClass({ original: 'T1', name: 'T2', course: 'C', unit: 'U', code: '', renameRecords: true });
  await new Promise((resolve) => setTimeout(resolve));
  current = 'B';
  settings.open();
  release();
  await pending;
  assert.deepEqual(writes, ['A']);
  assert.equal(reloads.length, 0);
  assert.deepEqual([store.get().message, store.get().failure], ['', null]);
});

test('salvar o modelo também tira o ajuste próprio do dia', async () => {
  const { store, tabs } = setup();
  tabs.timesheet = [['2026-12-10@07:00-12:00', '07:00', '12:00', '', '']];
  const sheets = { updateConfig: async (id, key, transform) => { tabs[key] = transform(tabs[key]); } };
  const settings = (await import('../src/settingsctl.js')).createSettings({
    auth: { ensureFresh: async () => {}, signIn: async () => {} }, sheets, store, sheetId: () => 'x', records: { load: async () => {} },
  });
  await settings.saveTimesheetRow({ key: 'modelo@07:00-12:00', input: { start1: '07:10', end1: '12:10', start2: '', end2: '' }, label: 'x', clear: '2026-12-10' });
  assert.deepEqual(tabs.timesheet.map((row) => row[0]), ['modelo@07:00-12:00']);
});
