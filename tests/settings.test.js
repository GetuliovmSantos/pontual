import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addActivity, formatParam, paramHistory, parseConversionPairs, parseParam, setActivityActive, setConversion,
  setParam, validateActivity,
} from '../src/settings.js';
import { setReportKeys } from '../src/timesheet.js';
import { createSettings } from '../src/settingsctl.js';
import { createStore } from '../src/state.js';
import { settingsView } from '../src/ui/settings.js';
import { fakeDom } from './fake-dom.js';

const value = (kind, text) => parseParam(kind, text).value;
const error = (kind, text) => parseParam(kind, text).error;

test('dinheiro aceita formatos brasileiros', () => {
  assert.equal(value('money', '30'), 30);
  assert.equal(value('money', 'R$ 30,50'), 30.5);
  assert.equal(value('money', '1.234,56'), 1234.56);
  assert.equal(value('money', '30.5'), 30.5);
  assert.equal(value('money', '1.234'), 1234);
  assert.ok(error('money', 'abc'));
  assert.ok(error('money', '-3'));
  assert.ok(error('money', ''));
});

test('percentual: o número digitado é sempre em %', () => {
  assert.equal(value('percent', '10'), 0.1);
  assert.equal(value('percent', '10%'), 0.1);
  assert.equal(value('percent', '12,5%'), 0.125);
  assert.ok(error('percent', '150'));
});

test('fração do DSR aceita 1/6, decimal e percentual', () => {
  assert.equal(value('fraction', '1/6'), 1 / 6);
  assert.equal(value('fraction', '0,1667'), 0.1667);
  assert.equal(value('fraction', '16,67%'), 0.1667);
  assert.ok(error('fraction', '1/0'));
  assert.ok(error('fraction', '2'));
});

test('duração em H:MM ou horas decimais', () => {
  assert.equal(value('duration', '6:00'), 360);
  assert.equal(value('duration', '5:50'), 350);
  assert.equal(value('duration', '6h'), 360);
  assert.equal(value('duration', '5,5'), 330);
  assert.ok(error('duration', '25:00'));
  assert.ok(error('duration', 'x'));
});

test('inteiro e Sim/Não', () => {
  assert.equal(value('integer', '45'), 45);
  assert.ok(error('integer', '4,5'));
  assert.equal(value('boolean', 'Sim'), 1);
  assert.equal(value('boolean', 'Não'), 0);
  assert.equal(value('boolean', 'nao'), 0);
  assert.ok(error('boolean', 'talvez'));
});

test('formatar e interpretar de volta dá o mesmo valor', () => {
  const cases = [['money', 30.5], ['percent', 0.1], ['percent', 0.125], ['fraction', 1 / 6], ['fraction', 0.2],
    ['duration', 360], ['integer', 45], ['boolean', 1]];
  for (const [kind, original] of cases) {
    assert.ok(Math.abs(value(kind, formatParam(kind, original)) - original) < 1e-4, `${kind} ${original}`);
  }
  assert.equal(formatParam('percent', 0.07), '7%');
  assert.equal(formatParam('fraction', 1 / 6), '1/6');
});

const Y2026 = 46023; // 01/01/2026

test('novo valor cria uma linha com vigência e não mexe no histórico', () => {
  const rows = [[36526, 'valorHora', 25]];
  const next = setParam(rows, { date: '2026-01-01', key: 'valorHora', value: 30 });
  assert.deepEqual(next, [[36526, 'valorHora', 25], [Y2026, 'valorHora', 30]]);
  assert.deepEqual(rows, [[36526, 'valorHora', 25]]); // a entrada não é alterada
});

test('mesma data e parâmetro corrige a linha em vez de duplicar', () => {
  const rows = [[Y2026, 'valorHora', 30]];
  assert.deepEqual(setParam(rows, { date: '2026-01-01', key: 'valorHora', value: 32 }), [[Y2026, 'valorHora', 32]]);
});

test('data ou parâmetro inválidos são recusados', () => {
  assert.throws(() => setParam([], { date: '2026-02-30', key: 'valorHora', value: 1 }), /data/);
  assert.throws(() => setParam([], { date: '2026-01-01', key: 'xyz', value: 1 }), /desconhecido/);
});

test('histórico do parâmetro em ordem decrescente', () => {
  const rows = [[36526, 'valorHora', 25], [Y2026, 'valorHora', 30], [Y2026, 'dsrFator', 0.1]];
  assert.deepEqual(paramHistory(rows, 'valorHora'), [{ date: '2026-01-01', value: 30 }, { date: '2000-01-01', value: 25 }]);
});

test('atividades: validação de nome, tipo e duplicidade', () => {
  const rows = [['Aula', 'Sala', 'Sim']];
  assert.deepEqual(validateActivity({ name: 'Evento', type: 'Extra' }, rows), []);
  assert.ok(validateActivity({ name: '  ', type: 'Extra' }, rows).length > 0);
  assert.ok(validateActivity({ name: 'aula', type: 'Extra' }, rows).some((e) => /Já existe/.test(e)));
  assert.ok(validateActivity({ name: 'X', type: 'Outro' }, rows).length > 0);
  assert.ok(validateActivity({ name: 'a'.repeat(61), type: 'Sala' }, rows).length > 0);
});

test('adicionar atividade entra ativa; ativar e desativar mudam só a linha escolhida', () => {
  const rows = [['Aula', 'Sala', 'Sim']];
  const added = addActivity(rows, { name: ' Evento ', type: 'Extra' });
  assert.deepEqual(added, [['Aula', 'Sala', 'Sim'], ['Evento', 'Extra', 'Sim']]);
  assert.deepEqual(setActivityActive(added, 'Evento', false)[1], ['Evento', 'Extra', 'Não']);
  assert.deepEqual(setActivityActive(added, 'Evento', false)[0], ['Aula', 'Sala', 'Sim']);
  assert.throws(() => setActivityActive(added, 'Nada', true), /não está mais/);
  assert.throws(() => addActivity(rows, { name: 'Aula', type: 'Sala' }), /Já existe/);
});

test('conversão: lê pares H:MM, ignora linhas vazias e recusa erros', () => {
  const ok = parseConversionPairs([{ real: '5:20', paid: '6:00' }, { real: '', paid: '' }, { real: '2:25', paid: '2:30' }]);
  assert.deepEqual(ok, { errors: [], pairs: [[320, 360], [145, 150]] });
  assert.ok(parseConversionPairs([{ real: '5:20', paid: '' }]).errors.length > 0);
  assert.ok(parseConversionPairs([]).errors.length > 0);
  assert.ok(parseConversionPairs([{ real: '5:20', paid: '6:00' }, { real: '5:20', paid: '5:30' }]).errors.some((e) => /mesma duração/.test(e)));
});

test('conversão: nova vigência soma linhas; mesma data substitui só aquele conjunto', () => {
  const rows = [[36526, 320, 360], [36526, 220, 240]];
  const next = setConversion(rows, { date: '2026-01-01', pairs: [[320, 330]] });
  assert.deepEqual(next, [[36526, 320, 360], [36526, 220, 240], [Y2026, 320, 330]]);
  const corrected = setConversion(next, { date: '2026-01-01', pairs: [[300, 330]] });
  assert.deepEqual(corrected, [[36526, 320, 360], [36526, 220, 240], [Y2026, 300, 330]]);
  assert.throws(() => setConversion(rows, { date: 'x', pairs: [] }), /data/);
});

test('turma: curso e unidade obrigatórios; o nome sai deles; ID opcional', async () => {
  const { saveClass, validateClass, removeClass, countNote } = await import('../src/settings.js');
  const rows = [['Cibersistemas T1', 'Cibersistemas', 'Manutenção', '']];
  assert.equal(validateClass({ name: '', course: '', unit: '', code: '' }, rows).length, 2);
  assert.deepEqual(saveClass([], { course: 'C', unit: 'U', code: 'T2' }), [['C · U · T2', 'C', 'U', 'T2']]);
  assert.match(validateClass({ course: 'C', unit: 'U', code: '' }, [['C · U', 'C', 'U', '']])[0], /Já existe/);
  assert.match(validateClass({ name: ' cibersistemas t1 ', course: 'A', unit: 'B', code: '' }, rows)[0], /Já existe/);
  assert.deepEqual(saveClass(rows, { name: 'T2', course: 'C', unit: 'U', code: '' }), [...rows, ['T2', 'C', 'U', '']]);
  // editar: pode manter o próprio nome e trocar o resto
  assert.deepEqual(saveClass(rows, { name: 'Cibersistemas T1', course: 'X', unit: 'Y', code: '7' }, 'Cibersistemas T1'), [['Cibersistemas T1', 'X', 'Y', '7']]);
  assert.deepEqual(removeClass(rows, 'CIBERSISTEMAS T1'), []);
  assert.equal(countNote([{ note: 'Turma A ' }, { note: 'turma a' }, { note: 'B' }], 'Turma A'), 2);
});

test('turmas lançadas sem cadastro: só aulas em sala, sem repetir nem referência de período', async () => {
  const { unregisteredNotes } = await import('../src/settings.js');
  const sala = (note) => ({ type: 'Sala', note });
  const records = [sala('b'), sala('B '), sala('A'), sala(''), sala('Período 3'), { type: 'Extra', note: 'C' }, sala('Feita')];
  assert.deepEqual(unregisteredNotes(records, [{ name: 'feita' }]), [{ name: 'A', count: 1 }, { name: 'b', count: 2 }]);
});

test('atividade com nome numérico pode ser desativada', () => {
  assert.deepEqual(setActivityActive([[101, 'Sala', 'Sim']], '101', false), [[101, 'Sala', 'Não']]);
});

// Ajustes montados num DOM mínimo, com o controlador de verdade e a gravação falsa.
function screen(sub, { records = {}, sheetId = 'a' } = {}) {
  const written = [];
  const repaired = [];
  const fail = { next: null };
  const store = createStore({ status: 'idle', errors: [], message: '', failure: null });
  const controller = createSettings({
    auth: { ensureFresh: async () => {}, signIn: async () => {} },
    sheets: {
      updateConfig: async (id, key, transform) => {
        const rows = transform([]);
        if (fail.next) { const error = fail.next; fail.next = null; throw error; }
        written.push(rows);
      },
    },
    store, records: { load: async () => true }, sheetId: () => sheetId,
  });
  const uiState = {};
  const ctx = {
    state: { sheet: { id: sheetId, url: 'link' } }, route: { sub }, today: () => '2026-12-16',
    records: { state: { loaded: true, params: [], activities: [], conversion: [], records: [], report: {}, ...records } },
    settings: { controller, get state() { return store.get(); } },
    ui: { state: uiState, quiet: (patch) => Object.assign(uiState, patch), set: (patch) => Object.assign(uiState, patch) },
    app: { repair: (preset) => repaired.push(preset) }, navigate() {},
  };
  const dom = fakeDom();
  const find = (match) => dom.all(settingsView(ctx)).find(match);
  const byId = (id) => find((node) => node.attrs.id === id);
  const formOf = (key) => find((node) => node.tag === 'form' && dom.all(node.children).some((n) => n.attrs.id === `p-${key}`));
  const type = (key, text, date) => formOf(key).on.input({ currentTarget: { elements: { value: { value: text }, date: { value: date } } } });
  const submit = (key, text, date) => {
    type(key, text, date);
    formOf(key).on.submit({ preventDefault() {}, target: { elements: { value: { value: text }, date: { value: date } } } });
  };
  return { byId, find, type, submit, written, repaired, fail, store, restore: dom.restore };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('o valor e a data digitados num parâmetro continuam depois de um erro', async () => {
  const ui = screen('parametros');
  ui.submit('valorHora', 'abc', '2026-12-15');
  await settle();
  assert.equal(ui.byId('p-valorHora').attrs.value, 'abc');
  assert.equal(ui.byId('pd-valorHora').attrs.value, '2026-12-15');
  ui.restore();
});

test('"Tentar de novo" grava o que está no campo agora, e depois o campo volta à planilha', async () => {
  const ui = screen('parametros');
  ui.fail.next = new Error('sem rede');
  ui.submit('valorHora', '31', '2026-12-15');
  await settle();
  ui.type('valorHora', '32', '2026-12-10');
  ui.byId('set-retry').on.click();
  await settle();
  assert.deepEqual(ui.written, [[[46366, 'valorHora', 32]]]);
  assert.equal(ui.byId('pd-valorHora').attrs.value, '2026-12-01');
  ui.restore();
});

test('reparar não escolhe o modelo pela tela: quem decide lê a planilha', () => {
  const ui = screen('planilha', { records: { activities: [{ name: 'Aula', type: 'Sala' }] } });
  ui.byId('sh-repair').on.click();
  assert.deepEqual(ui.repaired, [undefined]);
  ui.restore();
});

test('ponto depois de zero não é separador de milhar', () => {
  assert.ok(error('money', '0.125'));
  assert.ok(error('fraction', '0.1667'));
  assert.equal(value('money', '0.5'), 0.5);
  assert.equal(value('fraction', '0,125'), 0.125);
  assert.equal(value('money', '1.234'), 1234);
});

test('todo link que abre outra aba avisa isso', () => {
  const sheet = { id: 'b', url: 'link' };
  for (const [sub, extra] of [['planilha', { others: { active: [sheet], archived: [sheet] } }], ['conta', {}]]) {
    const dom = fakeDom();
    const ctx = {
      state: { sheet: { id: 'a', url: 'link' }, ...extra }, route: { sub },
      records: { state: { loaded: true, records: [] }, controller: { hasUnsaved: () => false } },
      ui: { state: {}, set() {}, quiet() {} }, app: {}, navigate() {},
    };
    const links = dom.all(settingsView(ctx)).filter((node) => node.attrs.target === '_blank');
    dom.restore();
    assert.ok(links.length > 0, sub);
    for (const link of links) assert.match(link.children.join(''), /\(abre em nova aba\)$/);
  }
});

test('nome de atividade recusado: o campo aponta para a lista de erros', async () => {
  const ui = screen('atividades');
  assert.equal(ui.byId('a-name').attrs['aria-describedby'], undefined);
  ui.store.set({ errors: ['Informe o nome da atividade.'] });
  assert.equal(ui.byId('a-name').attrs['aria-describedby'], 'f-errors');
  // validationNotice põe o id pela propriedade, que o DOM falso guarda no próprio nó.
  assert.ok(ui.find((node) => node.id === 'f-errors'));
  ui.restore();
});

test('linha repetida (dois aparelhos acrescentaram a mesma): a correção vale para todas', () => {
  const rows = [[46357, 'valorHora', 50], [46357, 'valorHora', 55]];
  assert.deepEqual(setParam(rows, { date: '2026-12-01', key: 'valorHora', value: 60 }), [[46357, 'valorHora', 60], [46357, 'valorHora', 60]]);
  assert.deepEqual(setReportKeys([['empresa', 'A'], ['nome', 'N'], ['empresa', 'B']], { empresa: 'C' }), [['empresa', 'C'], ['nome', 'N'], ['empresa', 'C']]);
  assert.deepEqual(setReportKeys([['empresa', 'A'], ['nome', 'N'], ['empresa', 'B']], { empresa: '' }), [['nome', 'N']]);
});

test('turma gêmea (mesmo curso, unidade e ID) é recusada, mesmo que a outra tenha nome digitado à mão', async () => {
  const { saveClass, validateClass } = await import('../src/settings.js');
  const rows = [['Turma da noite', 'Redes', 'Cabos', ''], ['Redes · Cabos · 2', 'Redes', 'Cabos', 2]];
  assert.match(validateClass({ course: 'redes', unit: ' CABOS ', code: '' }, rows)[0], /Já existe a turma "Turma da noite"/);
  assert.match(validateClass({ course: 'Redes', unit: 'Cabos', code: '2' }, rows)[0], /Já existe/);
  assert.deepEqual(validateClass({ course: 'Redes', unit: 'Cabos', code: '3' }, rows), []);
  // Editar a própria turma continua valendo.
  assert.equal(saveClass(rows, { course: 'Redes', unit: 'Cabos', code: '' }, 'Turma da noite')[0][0], 'Redes · Cabos');
});
