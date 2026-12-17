import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDuration, formatTime, isValidDate, parseTime, suggestShift, validateRecord,
} from '../src/validate.js';

const activities = [
  { name: 'Turma A', type: 'Sala', active: true },
  { name: 'Evento', type: 'Extra', active: true },
  { name: 'Antiga', type: 'Extra', active: false },
];
// Dia com o formato dos lançamentos da planilha de referência (nomes fictícios).
const records = [
  { id: 'm', date: '2026-10-01', shift: 'Manhã', activity: 'Turma A', type: 'Sala', start: 430, end: 750 },
  { id: 't', date: '2026-10-01', shift: 'Tarde', activity: 'Antiga', type: 'Extra', start: 900, end: 1020 },
];
const input = {
  id: 'n', date: '2026-10-01', shift: 'Noite', activity: 'Turma A', start: '18:00', end: '21:00', note: '',
};
const check = (changes) => validateRecord({ ...input, ...changes }, { records, activities });

test('aceita um turno válido e grava o tipo da atividade', () => {
  const { errors, warnings, record } = check({});
  assert.deepEqual([errors, warnings], [[], []]);
  assert.deepEqual([record.start, record.end, record.type], [1080, 1260, 'Sala']);
});

test('recusa saída igual ou anterior à entrada', () => {
  assert.match(check({ end: '18:00' }).errors[0], /depois da entrada/);
  assert.match(check({ end: '08:00' }).errors[0], /depois da entrada/);
});

test('recusa horários e datas inválidos', () => {
  assert.equal(check({ start: '', end: '25:00' }).errors.length, 2);
  assert.equal(check({ date: '2026-02-30' }).errors.length, 1);
});

test('recusa mesmo dia e turno duas vezes', () => {
  assert.match(check({ shift: 'Tarde' }).errors[0], /Já existe/);
});

test('recusa horários sobrepostos', () => {
  assert.match(check({ start: '16:59' }).errors[0], /sobrepõe/);
});

test('horários encostados não se sobrepõem', () => {
  assert.deepEqual(check({ start: '17:00' }).errors, []);
});

test('editar um registro não conflita com ele mesmo e preserva o tipo gravado', () => {
  const result = check({ id: 't', shift: 'Tarde', activity: 'Antiga', start: '15:00', end: '17:30' });
  assert.deepEqual(result.errors, []);
  assert.equal(result.record.type, 'Extra');
});

test('atividade inativa não vale para registro novo', () => {
  assert.match(check({ activity: 'Antiga' }).errors[0], /atividade/);
});

test('turno normal, até 11h59, não gera aviso', () => {
  assert.deepEqual(check({ date: '2026-10-02', start: '10:00', end: '18:20' }).warnings, []);
  assert.deepEqual(check({ date: '2026-10-02', start: '08:00', end: '19:59' }).warnings, []);
});

test('turno acima de 12h gera aviso com a duração, não erro', () => {
  const result = check({ date: '2026-10-02', start: '08:00', end: '22:30' });
  assert.equal(result.errors.length, 0);
  assert.deepEqual(result.warnings, ['Este turno tem 14 h 30 min. Confira os horários.']);
});

test('formatDuration mostra horas e minutos', () => {
  assert.deepEqual([480, 500, 45, 0].map(formatDuration), ['8 h', '8 h 20 min', '45 min', '0 h']);
});

test('conversões de data e hora', () => {
  assert.equal(parseTime('07:10'), 430);
  assert.equal(formatTime(430), '07:10');
  assert.equal(isValidDate('2028-02-29'), true);
  assert.equal(isValidDate('0202-01-01'), false);
  assert.deepEqual([430, 780, 1080].map(suggestShift), ['Manhã', 'Tarde', 'Noite']);
});

test('confirmChecks: data longe, turno que não combina com o horário, turno ou dia de 12 h', async () => {
  const { confirmChecks } = await import('../src/validate.js');
  const base = { id: 'n', date: '2026-10-02', shift: 'Tarde', start: '13:10', end: '18:30' };
  assert.deepEqual(confirmChecks(base, [], '2026-10-01'), []);
  assert.equal(confirmChecks({ ...base, date: '2025-10-02' }, [], '2026-10-01').length, 1);
  assert.equal(confirmChecks({ ...base, date: '2026-12-01' }, [], '2026-10-01').length, 1);
  assert.match(confirmChecks({ ...base, start: '07:10', end: '12:30' }, [], '2026-10-01')[0], /parece turno Manhã.*marcado é Tarde/);
  assert.equal(confirmChecks({ ...base, start: '08:00', end: '19:59', shift: 'Manhã' }, [], '2026-10-01').length, 0);
  assert.match(confirmChecks({ ...base, start: '08:00', end: '20:00', shift: 'Manhã' }, [], '2026-10-01')[0], /12 h/);
  const other = [{ id: 'o', date: '2026-10-02', start: 420, end: 750 }]; // 5 h 30 já lançadas
  assert.match(confirmChecks({ ...base, start: '13:00', end: '19:30' }, other, '2026-10-01')[0], /dia passa a ter 12 h/);
});

test('confirmChecks: intervalo de até 15 min entre turnos do mesmo dia pede conferência', async () => {
  const { confirmChecks } = await import('../src/validate.js');
  const base = { id: 'n', date: '2026-10-02', shift: 'Tarde', start: '13:00', end: '17:00' };
  const manha = (end) => [{ id: 'o', date: '2026-10-02', start: 480, end }];
  assert.match(confirmChecks(base, manha(12 * 60 + 50), '2026-10-01')[0], /Só 10 min de intervalo.*08:00 a 12:50/);
  assert.match(confirmChecks(base, manha(13 * 60), '2026-10-01')[0], /emenda no de 08:00 a 13:00, sem intervalo/);
  assert.equal(confirmChecks(base, manha(12 * 60), '2026-10-01').length, 0); // 60 min: almoço normal
  assert.equal(confirmChecks(base, manha(12 * 60 + 45), '2026-10-01').length, 1); // 15 min ainda avisa
  assert.equal(confirmChecks(base, manha(12 * 60 + 44), '2026-10-01').length, 0); // 16 min: não
  assert.equal(confirmChecks(base, manha(12 * 60 + 30), '2026-10-01').length, 0); // 30 min: jantar normal
  // turno depois deste, no mesmo dia
  assert.match(confirmChecks({ ...base, start: '08:00', end: '12:00', shift: 'Manhã' }, [{ id: 'o', date: '2026-10-02', start: 12 * 60 + 10, end: 17 * 60 }], '2026-10-01')[0], /10 min/);
  // outro dia, o próprio turno em edição e sobreposição (que é erro, não aviso) não entram
  assert.equal(confirmChecks(base, [{ id: 'o', date: '2026-10-03', start: 480, end: 13 * 60 }], '2026-10-01').length, 0);
  assert.equal(confirmChecks(base, [{ id: 'n', date: '2026-10-02', start: 480, end: 13 * 60 }], '2026-10-01').length, 0);
  assert.equal(confirmChecks(base, [{ id: 'o', date: '2026-10-02', start: 480, end: 14 * 60 }], '2026-10-01').length, 0);
});

test('sobreposição diz até onde dá para ir', () => {
  assert.match(check({ date: '2026-10-01', shift: 'Noite', start: '16:59', end: '21:00' }).errors[0], /Comece às 17:00 ou depois, ou termine até 15:00/);
});
