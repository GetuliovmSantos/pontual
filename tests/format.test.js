import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayLabels, formatHours, paidText, shiftLabel, typeLabel } from '../src/ui/format.js';

test('horas aparecem como horas e minutos, sem decimais', () => {
  assert.equal(formatHours(500), '8 h 20 min');
  assert.equal(formatHours(432), '7 h 12 min');
  assert.equal(formatHours(360), '6 h');
  assert.equal(formatHours(359.6), '6 h');
});

test('tipos têm nomes que a pessoa entende', () => {
  assert.equal(typeLabel('Sala'), 'Aula em sala');
  assert.equal(typeLabel('Extra'), 'Outra atividade');
  assert.equal(typeLabel(''), 'sem tipo');
});

test('uma só duração quando contam como foram trabalhadas', () => {
  assert.equal(paidText({ start: 480, end: 720, paid: 240, reason: null }), '4 h');
});

test('duas durações e o motivo quando diferem', () => {
  assert.equal(paidText({ start: 430, end: 750, paid: 360, reason: 'conversao' }), '5 h 20 min trabalhadas, contam como 6 h (tabela de conversão de aula)');
  assert.equal(paidText({ start: 1080, end: 1260, paid: 240, reason: 'noite' }), '3 h trabalhadas, contam como 4 h (hora-aula noturna)');
});

test('turno em pouco espaço usa a turma; sem ela, ou com a observação automática do período, a atividade', () => {
  assert.equal(shiftLabel({ activity: 'Aula', note: 'Turma X' }), 'Turma X');
  assert.equal(shiftLabel({ activity: 'Aula', note: '' }), 'Aula');
  assert.equal(shiftLabel({ activity: 'Aula', note: 'Período 04/01 a 15/01/2027' }), 'Aula');
});

test('nomes do dia não se repetem', () => {
  const shifts = [{ activity: 'Evento', note: '' }, { activity: 'Evento', note: '' }, { activity: 'Aula', note: 'Turma X' }];
  assert.equal(dayLabels(shifts), 'Evento | Turma X');
  assert.equal(dayLabels([{ activity: 'Aula', note: 'substituição, ADM' }, { activity: 'Aula', note: 'banco de dados' }]), 'substituição, ADM | banco de dados');
});

