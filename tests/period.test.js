import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, eachDay, nationalHolidays, periodBatches, periodTotals, planPeriod, weekdayOf,
} from '../src/period.js';

const activities = [{ name: 'Turma X', type: 'Sala', active: true }, { name: 'Antiga', type: 'Extra', active: false }];
const Y2000 = 36526;
const params = [[Y2000, 'valeMinimoMinutos', 360], [Y2000, 'noiteMinutosHoraAula', 45], [Y2000, 'noiteArredonda', 1]];
const conversion = [[Y2000, 320, 360]];
const SEG_SEX = [1, 2, 3, 4, 5];
const morning = { shift: 'Manhã', start: '07:10', end: '12:30' };
const form = (over = {}) => ({
  activity: 'Turma X', from: '2027-01-01', to: '2027-01-15', weekdays: SEG_SEX, slots: [morning], ...over,
});
const plan = (over = {}, extra = {}) => planPeriod({ form: form(over), records: [], activities, batchId: 'abc12345', ...extra });

test('datas: somar dias, dia da semana e intervalo', () => {
  assert.equal(addDays('2027-01-31', 1), '2027-02-01');
  assert.equal(weekdayOf('2027-01-01'), 5); // sexta-feira
  assert.deepEqual(eachDay('2027-01-30', '2027-02-02'), ['2027-01-30', '2027-01-31', '2027-02-01', '2027-02-02']);
});

test('feriados nacionais, com a Sexta-feira Santa pela Páscoa', () => {
  assert.equal(nationalHolidays(2026).get('2026-04-03'), 'Sexta-feira Santa'); // Páscoa: 5/4/2026
  assert.equal(nationalHolidays(2027).get('2027-03-26'), 'Sexta-feira Santa'); // Páscoa: 28/3/2027
  assert.equal(nationalHolidays(2028).get('2028-04-14'), 'Sexta-feira Santa'); // Páscoa: 16/4/2028
  const names = [...nationalHolidays(2027).values()];
  assert.equal(names.length, 10);
  assert.ok(names.includes('Consciência Negra') && names.includes('Natal'));
});

test('período de 01/01 a 15/01/2027: dias úteis, 1/1 é feriado e vem desmarcado', () => {
  const result = plan();
  assert.deepEqual(result.errors, []);
  // 15 dias, de sexta 1/1 a sexta 15/1: 11 dias úteis (seg a sex)
  assert.equal(result.days.length, 11);
  const holiday = result.days.find((d) => d.date === '2027-01-01');
  assert.deepEqual([holiday.holiday, holiday.selected], ['Confraternização Universal', false]);
  assert.equal(result.records.length, 10);
  assert.ok(result.records.every((r) => r.activity === 'Turma X' && r.type === 'Sala' && r.start === 430 && r.end === 750));
  assert.ok(!result.records.some((r) => r.date === '2027-01-01'));
});

test('o usuário pode marcar o feriado de volta e desmarcar outro dia', () => {
  const result = plan({}, { overrides: { '2027-01-01': true, '2027-01-04': false } });
  assert.equal(result.records.length, 10); // +1 (feriado) -1 (dia 4)
  assert.ok(result.records.some((r) => r.date === '2027-01-01'));
  assert.ok(!result.records.some((r) => r.date === '2027-01-04'));
});

test('vários horários por dia: manhã e noite', () => {
  const result = plan({ from: '2027-01-04', to: '2027-01-05', slots: [morning, { shift: 'Noite', start: '18:00', end: '21:00' }] });
  assert.equal(result.records.length, 4);
  assert.deepEqual(result.records.map((r) => r.shift), ['Manhã', 'Noite', 'Manhã', 'Noite']);
});

test('ids seguem a ordem e não mudam ao marcar ou desmarcar dias', () => {
  const base = plan({ from: '2027-01-04', to: '2027-01-06' });
  assert.deepEqual(base.records.map((r) => r.id), ['per-abc12345-001', 'per-abc12345-002', 'per-abc12345-003']);
  const without = plan({ from: '2027-01-04', to: '2027-01-06' }, { overrides: { '2027-01-05': false } });
  assert.deepEqual(without.records.map((r) => r.id), ['per-abc12345-001', 'per-abc12345-003']);
});

test('dia que já tem turno naquele horário é ignorado e contado como conflito', () => {
  const existing = [{ id: 'x', date: '2027-01-05', shift: 'Manhã', activity: 'Antiga', type: 'Extra', start: 480, end: 600 }];
  const result = planPeriod({ form: form({ from: '2027-01-04', to: '2027-01-06' }), records: existing, activities, batchId: 'b' });
  assert.equal(result.conflicts, 1);
  assert.equal(result.records.length, 2);
  const day = result.days.find((d) => d.date === '2027-01-05');
  assert.equal(day.items[0].status, 'conflito');
  assert.match(day.items[0].reason, /Já existe|sobrepõe/);
});

test('erros do formulário: atividade, datas, dias, horários', () => {
  assert.ok(plan({ activity: 'Antiga' }).errors.length > 0); // inativa
  assert.ok(plan({ activity: '' }).errors.length > 0);
  assert.ok(plan({ from: '2027-02-01', to: '2027-01-01' }).errors.some((e) => /final/.test(e)));
  assert.ok(plan({ from: '', to: '' }).errors.length > 0);
  assert.ok(plan({ weekdays: [] }).errors.some((e) => /dia da semana/.test(e)));
  assert.ok(plan({ slots: [] }).errors.some((e) => /horário/.test(e)));
  assert.ok(plan({ slots: [{ shift: 'Manhã', start: '12:00', end: '08:00' }] }).errors.some((e) => /depois da entrada/.test(e)));
  assert.ok(plan({ slots: [morning, { shift: 'Manhã', start: '13:00', end: '14:00' }] }).errors.some((e) => /mesmo turno/.test(e)));
  assert.ok(plan({ slots: [morning, { shift: 'Tarde', start: '12:00', end: '14:00' }] }).errors.some((e) => /sobrepõem/.test(e)));
});

test('limites: no máximo 366 dias e 500 turnos', () => {
  assert.ok(plan({ from: '2027-01-01', to: '2028-01-02' }).errors.some((e) => /366/.test(e)));
  assert.equal(plan({ from: '2027-01-01', to: '2028-01-01' }).errors.length, 0);
  const many = plan({
    from: '2027-01-01', to: '2028-01-01', weekdays: [0, 1, 2, 3, 4, 5, 6],
    slots: [morning, { shift: 'Tarde', start: '13:00', end: '17:00' }],
  });
  assert.ok(many.errors.some((e) => /500/.test(e)));
});

test('turno longo gera aviso, sem bloquear', () => {
  const result = plan({ from: '2027-01-04', to: '2027-01-04', slots: [{ shift: 'Manhã', start: '06:00', end: '19:00' }] });
  assert.equal(result.records.length, 1);
  assert.equal(result.warnings.length, 1);
});

test('totais do que será acrescentado: turnos, horas pagas e dias de vale', () => {
  const result = plan({ from: '2027-01-04', to: '2027-01-06' });
  const totals = periodTotals(result.records, params, conversion, []);
  assert.deepEqual(totals, { shifts: 3, paidMinutes: 3 * 360, valeDays: 3 }); // 5h20 pagas como 6h
});

test('períodos lançados são reconhecidos pelo prefixo do ID', () => {
  const result = plan({ from: '2027-01-04', to: '2027-01-08' });
  const other = { id: 'manual', date: '2027-01-04', shift: 'Tarde', activity: 'Turma X', type: 'Sala', start: 780, end: 1000 };
  const batches = periodBatches([...result.records, other]);
  assert.equal(batches.length, 1);
  assert.deepEqual([batches[0].id, batches[0].count, batches[0].from, batches[0].to], ['abc12345', 5, '2027-01-04', '2027-01-08']);
});

test('turma ou local informado vira a observação de cada turno; sem ele, vale a referência do período', () => {
  const withLabel = plan({ from: '2027-01-04', to: '2027-01-05', label: ' Turma B ' });
  assert.ok(withLabel.records.every((r) => r.note === 'Turma B'));
  const without = plan({ from: '2027-01-04', to: '2027-01-05' });
  assert.ok(without.records.every((r) => r.note === 'Período 04/01/2027 a 05/01/2027'));
});

test('Consciência Negra só é feriado nacional a partir de 2024', () => {
  assert.equal(nationalHolidays(2023).has('2023-11-20'), false);
  assert.equal(nationalHolidays(2024).get('2024-11-20'), 'Consciência Negra');
});
