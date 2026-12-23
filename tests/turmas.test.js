import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classGroups, classPicker } from '../src/ui/classpicker.js';
import { settingsView } from '../src/ui/settings.js';
import { fakeDom } from './fake-dom.js';

const cls = (unit, course = 'Curso', code = '') => ({ name: [course, unit, code].filter(Boolean).join(' · '), course, unit, code });
const shift = (turma, date) => ({ type: 'Sala', note: turma.name, date });
const names = (entries) => entries.map((e) => e.label);

test('lista de turma: recentes primeiro (no máximo 5), o resto em ordem alfabética', () => {
  const [a, b, c, d, e, f, g] = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((u) => cls(u));
  const records = [a, b, c, d, e, f].map((t, i) => shift(t, `2026-12-0${i + 1}`));
  const { recent, others } = classGroups([a, b, c, d, e, f, g], records, '2026-12-23');
  // G ainda não tem turno: fica entre as recentes, depois das que têm.
  assert.deepEqual(names(recent), ['F · Curso', 'E · Curso', 'D · Curso', 'C · Curso', 'B · Curso']);
  assert.deepEqual(names(others), ['A · Curso', 'G · Curso']);
});

test('lista de turma: corte de 60 dias, aula futura e turma nova', () => {
  const [old, edge, future, fresh] = ['Velha', 'Limite', 'Futura', 'Nova'].map((u) => cls(u));
  const records = [shift(old, '2026-10-23'), shift(edge, '2026-10-24'), shift(future, '2027-02-01')];
  const { recent, others } = classGroups([old, edge, future, fresh], records, '2026-12-23');
  assert.deepEqual(names(recent), ['Futura · Curso', 'Limite · Curso', 'Nova · Curso']);
  assert.deepEqual(names(others), ['Velha · Curso']);
});

test('lista de turma: o ID só aparece quando há duas iguais', () => {
  const twins = [cls('UC', 'Curso', '1'), cls('UC', 'Curso', '2'), cls('Outra', 'Curso', '9')];
  assert.deepEqual(names(classGroups(twins, [], '2026-12-23').recent), ['UC · Curso · 1', 'UC · Curso · 2', 'Outra · Curso']);
});

test('lista de turma: nome antigo do turno aberto continua na lista e grupo vazio não aparece', () => {
  const dom = fakeDom();
  try {
    const view = classPicker({ prefix: 'f', target: { note: 'Antiga' }, nameKey: 'note', classes: [cls('UC')], records: [], today: '2026-12-23', set: () => {} });
    const groups = dom.all(view).filter((n) => n.tag === 'optgroup');
    assert.equal(groups.length, 1);
    const values = dom.all(view).filter((n) => n.tag === 'option').map((n) => n.attrs.value);
    assert.deepEqual(values, ['', 'Curso · UC', 'Antiga']);
  } finally {
    dom.restore();
  }
});

// Ajustes > Turmas, com um controlador falso que anota o que seria gravado.
function ajustes(classes, records = []) {
  const uiState = {};
  const calls = [];
  const settings = { status: 'idle' };
  const controller = {
    saveClass: async (input) => { calls.push(['save', input]); },
    removeClass: async (input) => { calls.push(['remove', input]); },
    retry: async () => { settings.failure = null; },
  };
  const ctx = {
    state: { sheet: { id: 'x', url: 'link' } }, route: { sub: 'turmas' }, today: () => '2026-12-23',
    records: { state: { loaded: true, classes, records } },
    settings: { controller, state: settings },
    ui: { state: uiState, quiet: (patch) => Object.assign(uiState, patch), set: (patch) => Object.assign(uiState, patch) },
    app: {}, navigate() {},
  };
  const draw = () => {
    const dom = fakeDom();
    const nodes = dom.all(settingsView(ctx));
    dom.restore();
    const textOf = (node) => (typeof node === 'string' ? node : (node?.children ?? []).map(textOf).join(''));
    return { nodes, byId: (id) => nodes.find((n) => n.attrs.id === id), text: nodes.map((n) => n.children.filter((c) => typeof c === 'string').join('')).join(' | '), textOf };
  };
  const submit = () => draw().nodes.find((n) => n.tag === 'form').on.submit({ preventDefault() {} });
  return { draw, submit, calls, settings, uiState };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
const two = [cls('A'), cls('B')];

test('ajustes: o formulário fica fechado até tocar em Nova turma', () => {
  const tela = ajustes(two);
  assert.equal(tela.draw().byId('t-course'), undefined);
  tela.draw().byId('cls-new').on.click();
  const aberta = tela.draw();
  assert.equal(aberta.byId('t-course').attrs.value, '');
  assert.equal(aberta.byId('cls-new'), undefined);
  assert.equal(aberta.byId('cls-del'), undefined);
  aberta.byId('t-cancel').on.click();
  assert.equal(tela.draw().byId('t-course'), undefined);
});

test('ajustes: sem nenhuma turma o formulário já está aberto e não tem como fechar', () => {
  const view = ajustes([]).draw();
  assert.equal(view.byId('t-course').attrs.value, '');
  assert.equal(view.byId('t-cancel'), undefined);
});

test('ajustes: Editar preenche o formulário e é lá que se remove, com confirmação', async () => {
  const tela = ajustes(two, [shift(two[0], '2026-12-01')]);
  assert.equal(tela.draw().byId('cls-del'), undefined);
  tela.draw().byId('cls-edit-0').on.click();
  assert.equal(tela.draw().byId('t-unit').attrs.value, 'A');
  tela.draw().byId('cls-del').on.click();
  assert.match(tela.draw().text, /passam para "Sem curso cadastrado"/);
  assert.equal(tela.calls.length, 0);
  // Abrir outra turma desfaz o pedido de remoção.
  tela.draw().byId('cls-edit-1').on.click();
  assert.equal(tela.draw().byId('cls-yes'), undefined);
  tela.draw().byId('cls-del').on.click();
  tela.draw().byId('cls-yes').on.click();
  await settle();
  assert.deepEqual(tela.calls, [['remove', { name: two[1].name }]]);
  assert.equal(tela.draw().byId('t-course'), undefined);
});

test('ajustes: salvar fecha; com erro continua aberto com o que foi digitado', async () => {
  const tela = ajustes(two);
  tela.draw().byId('cls-new').on.click();
  tela.draw().byId('t-course').on.input({ target: { value: 'Curso' } });
  tela.draw().byId('t-unit').on.input({ target: { value: 'C' } });
  tela.settings.errors = ['x'];
  tela.submit();
  await settle();
  assert.equal(tela.draw().byId('t-unit').attrs.value, 'C');
  tela.settings.errors = [];
  tela.submit();
  await settle();
  assert.equal(tela.draw().byId('t-course'), undefined);
});

test('ajustes: tentar de novo fecha, mas não joga fora o que foi digitado depois da falha', async () => {
  for (const [typed, open] of [['C', false], ['D', true]]) {
    const tela = ajustes(two);
    tela.uiState.classDraft = { original: null, name: '', course: 'Curso', unit: typed, code: '' };
    tela.settings.failure = { action: 'saveClass', text: 'x', arg: { original: null, name: 'Curso · C', course: 'Curso', unit: 'C', code: '' } };
    tela.draw().byId('set-retry').on.click();
    await settle();
    assert.equal(tela.draw().byId('t-unit')?.attrs.value, open ? 'D' : undefined);
    if (open) assert.equal(tela.uiState.classDraft.original, 'Curso · C');
  }
});

test('ajustes: lista na mesma ordem do Hoje, com o nome antigo à vista', () => {
  const old = { name: 'Turma da noite', course: 'Curso', unit: 'Z', code: '' };
  const view = ajustes([...two, old], [shift(two[1], '2026-12-10'), shift(two[0], '2026-01-10')]).draw();
  const headings = view.nodes.filter((n) => n.tag === 'h3').map(view.textOf);
  assert.deepEqual(headings, ['Recentes', 'Outras turmas']);
  assert.deepEqual(view.nodes.filter((n) => n.tag === 'strong').map(view.textOf), ['B', 'Z', 'A']);
  assert.match(view.text, /Nos turnos: Turma da noite/);
});
