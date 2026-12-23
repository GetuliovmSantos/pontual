import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classGroups, classPicker } from '../src/ui/classpicker.js';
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
