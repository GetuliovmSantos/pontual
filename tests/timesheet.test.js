import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimesheet, dayKey, hoursDecimal, parseSlotInputs, patternKey, removeTimesheetRow, reportConfig, setReportKeys, setTimesheetRow,
} from '../src/timesheet.js';

const SINCE = 36526; // 01/01/2000
const params = [[SINCE, 'noiteMinutosHoraAula', 45], [SINCE, 'noiteArredonda', 1]];
const conversion = [[SINCE, 320, 360]];
const time = (text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3));

let n = 0;
const shift = (date, name, type, start, end) => ({
  id: `r${n += 1}`, date, shift: name, activity: 'Atividade', type, start: time(start), end: time(end), note: '',
});
const sheet = (records, extra = {}) => buildTimesheet({
  records, params, conversion, month: '2026-11', report: {}, rows: [], today: '2026-11-30', ...extra,
});
const day = (result, date) => result.days.find((d) => d.date === date);
const hhmm = (slots) => slots.map((s) => [s.start, s.end]);

test('o mês tem um dia da folha para cada dia do calendário, mesmo sem turnos', () => {
  const result = sheet([]);
  assert.equal(result.days.length, 30);
  assert.equal(day(result, '2026-11-01').weekday, 0);
  assert.deepEqual(day(result, '2026-11-01').slots, []);
  assert.equal(result.totalMinutes, 0);
  assert.equal(sheet([], { month: '2028-02' }).days.length, 29);
});

test('horários reais: a folha repete os turnos lançados', () => {
  const result = sheet([shift('2026-11-03', 'Manhã', 'Extra', '08:00', '12:00'), shift('2026-11-03', 'Tarde', 'Extra', '13:00', '17:00')]);
  const d = day(result, '2026-11-03');
  assert.deepEqual(hhmm(d.slots), [[480, 720], [780, 1020]]);
  assert.deepEqual([d.minutes, d.extraMinutes, d.source, d.warnings], [480, 0, 'sugerido', []]);
});

test('como fui orientado: cada período dura as horas pagas, mantendo a entrada', () => {
  const records = [
    shift('2026-11-04', 'Manhã', 'Sala', '07:10', '12:30'), // 5 h 20 min, paga 6 h pela tabela
    shift('2026-11-05', 'Noite', 'Sala', '18:00', '21:00'), // 3 h reais, 4 horas-aula
  ];
  const result = sheet(records, { report: { modo: 'orientado' } });
  assert.deepEqual(hhmm(day(result, '2026-11-04').slots), [[430, 790]]);
  assert.deepEqual(hhmm(day(result, '2026-11-05').slots), [[1080, 1320]]);
  assert.equal(day(result, '2026-11-04').minutes, 360);
  assert.deepEqual(day(result, '2026-11-04').warnings, []);
});

test('com três turnos, os dois primeiros viram um período e há aviso', () => {
  const records = [
    shift('2026-11-10', 'Manhã', 'Extra', '08:00', '12:00'),
    shift('2026-11-10', 'Tarde', 'Extra', '13:00', '17:00'),
    shift('2026-11-10', 'Noite', 'Sala', '18:00', '21:00'),
  ];
  const d = day(sheet(records, { report: { modo: 'orientado' } }), '2026-11-10');
  assert.deepEqual(hhmm(d.slots), [[480, 960], [1080, 1320]]);
  assert.equal(d.minutes, 720);
  assert.equal(d.extraMinutes, 240); // 12 h na folha
  assert.match(d.warnings[0], /mais de dois turnos/);
});

test('hora extra: a partir de 9 h no dia, o que passa de 8 h', () => {
  const extra = (start, end) => day(sheet([shift('2026-11-03', 'Manhã', 'Extra', start, end)]), '2026-11-03').extraMinutes;
  assert.equal(extra('08:00', '16:00'), 0);
  assert.equal(extra('08:00', '16:30'), 0);
  assert.equal(extra('08:00', '17:00'), 60);
  assert.equal(extra('08:00', '18:00'), 120);
  const custom = sheet([shift('2026-11-03', 'Manhã', 'Extra', '08:00', '17:00')], { report: { jornadaHoras: '7', extraAPartirDeHoras: '8' } });
  assert.equal(day(custom, '2026-11-03').extraMinutes, 120);
});

test('ajuste do dia vale mais que o modelo, e o modelo vale mais que a sugestão', () => {
  const records = [shift('2026-11-04', 'Manhã', 'Sala', '07:10', '12:30'), shift('2026-11-11', 'Manhã', 'Sala', '07:10', '12:30')];
  const key = patternKey(records.slice(0, 1));
  assert.equal(key, '07:10-12:30');
  const rows = [[key, '06:30', '12:30', '', ''], ['2026-11-11', '06:00', '12:00', '', '']];
  const result = sheet(records, { rows, report: { modo: 'orientado' } });
  assert.deepEqual([day(result, '2026-11-04').source, hhmm(day(result, '2026-11-04').slots)], ['modelo', [[390, 750]]]);
  assert.deepEqual([day(result, '2026-11-11').source, hhmm(day(result, '2026-11-11').slots)], ['dia', [[360, 720]]]);
});

test('avisos: soma diferente das horas pagas, períodos que se sobrepõem e horário ilegível', () => {
  const records = [shift('2026-11-04', 'Manhã', 'Sala', '07:10', '12:30')];
  const orientado = { modo: 'orientado' };
  const diff = day(sheet(records, { rows: [['2026-11-04', '07:00', '12:00', '', '']], report: orientado }), '2026-11-04');
  assert.match(diff.warnings[0], /5,00 h e as horas pagas são 6,00 h/);
  const overlap = day(sheet(records, { rows: [['2026-11-04', '07:00', '12:00', '11:00', '13:00']], report: orientado }), '2026-11-04');
  assert.ok(overlap.warnings.some((text) => /se sobrepõem/.test(text)));
  const broken = day(sheet(records, { rows: [['2026-11-04', 'abc', '12:00', '', '']], report: orientado }), '2026-11-04');
  assert.ok(broken.warnings.some((text) => /ilegível/.test(text)));
  assert.equal(broken.minutes, 0);
});

test('horários digitados à mão na planilha como fração do dia também valem', () => {
  const records = [shift('2026-11-04', 'Manhã', 'Extra', '08:00', '12:00')];
  const d = day(sheet(records, { rows: [['2026-11-04', 0.3333333333333333, 0.5, '', '']], report: { modo: 'orientado' } }), '2026-11-04');
  assert.deepEqual(hhmm(d.slots), [[480, 720]]);
});

test('turnos de outros meses não entram, e dias futuros são contados', () => {
  const records = [shift('2026-10-30', 'Manhã', 'Extra', '08:00', '12:00'), shift('2026-11-25', 'Manhã', 'Extra', '08:00', '12:00')];
  const result = sheet(records, { today: '2026-11-20' });
  assert.equal(result.totalMinutes, 240);
  assert.equal(result.futureDays, 1);
  assert.equal(day(result, '2026-11-25').future, true);
});

test('totais e horas em decimal, como na folha', () => {
  const records = [shift('2026-11-03', 'Manhã', 'Extra', '08:00', '17:00'), shift('2026-11-04', 'Manhã', 'Extra', '08:00', '12:30')];
  const result = sheet(records);
  assert.deepEqual([result.totalMinutes, result.extraMinutes], [810, 60]);
  assert.equal(hoursDecimal(810), '13,50');
  assert.equal(hoursDecimal(0), '0,00');
});

test('dados do cabeçalho e opções, com os padrões', () => {
  assert.deepEqual(reportConfig(), {
    empresa: '', cnpj: '', nome: '', matricula: '', orientacao: '', modo: 'real', jornada: 8, extraAPartirDe: 9,
  });
  const config = reportConfig({ empresa: ' Escola X ', matricula: 4984, modo: 'orientado', jornadaHoras: '7,5' });
  assert.deepEqual([config.empresa, config.matricula, config.modo, config.jornada], ['Escola X', '4984', 'orientado', 7.5]);
  assert.equal(reportConfig({ modo: 'qualquer' }).modo, 'real');
});

test('horários digitados: pares completos, saída depois da entrada e segundo período depois do primeiro', () => {
  assert.deepEqual(parseSlotInputs({ start1: '08:00', end1: '12:00', start2: '', end2: '' }).slots, [{ start: 480, end: 720 }]);
  assert.equal(parseSlotInputs({ start1: '08:00', end1: '12:00', start2: '13:00', end2: '17:00' }).slots.length, 2);
  for (const input of [
    { start1: '', end1: '', start2: '', end2: '' },
    { start1: '08:00', end1: '', start2: '', end2: '' },
    { start1: '12:00', end1: '08:00' },
    { start1: '8h', end1: '12:00' },
    { start1: '08:00', end1: '12:00', start2: '11:00', end2: '13:00' },
    { start1: '08:00', end1: '12:00', start2: '13:00', end2: '' },
  ]) assert.ok(parseSlotInputs(input).error, JSON.stringify(input));
});

test('abas Relatórios e Folha: gravar, trocar e apagar linhas', () => {
  let rows = setReportKeys([], { empresa: 'A', nome: 'B' });
  rows = setReportKeys(rows, { empresa: 'C', nome: '', cnpj: '1' });
  assert.deepEqual(rows, [['empresa', 'C'], ['cnpj', '1']]);

  let sheetRows = setTimesheetRow([], '07:10-12:30', [{ start: 390, end: 750 }]);
  sheetRows = setTimesheetRow(sheetRows, '2026-11-04', [{ start: 480, end: 720 }, { start: 780, end: 1020 }]);
  sheetRows = setTimesheetRow(sheetRows, '2026-11-04', [{ start: 481, end: 720 }]);
  assert.deepEqual(sheetRows, [['2026-11-04', '08:01', '12:00', '', ''], ['07:10-12:30', '06:30', '12:30', '', '']]);
  assert.deepEqual(removeTimesheetRow(sheetRows, '2026-11-04'), [['07:10-12:30', '06:30', '12:30', '', '']]);
});

test('horários reais com três turnos: três pares verdadeiros, sem juntar nada', () => {
  const records = [
    shift('2026-11-10', 'Manhã', 'Extra', '07:10', '12:30'),
    shift('2026-11-10', 'Tarde', 'Extra', '13:30', '17:30'),
    shift('2026-11-10', 'Noite', 'Extra', '18:45', '21:45'),
    shift('2026-11-11', 'Manhã', 'Extra', '08:00', '12:00'),
  ];
  const result = sheet(records);
  assert.equal(result.pairs, 3);
  assert.deepEqual(hhmm(day(result, '2026-11-10').slots), [[430, 750], [810, 1050], [1125, 1305]]);
  assert.equal(day(result, '2026-11-10').minutes, 320 + 240 + 180);
  assert.deepEqual(day(result, '2026-11-10').warnings, []);
  assert.equal(sheet(records.slice(3)).pairs, 2, 'sem três turnos, a folha segue o modelo');
  assert.equal(sheet(records, { report: { modo: 'orientado' } }).pairs, 2, 'orientado continua com dois pares');
});

test('ajuste só vale em "como fui orientado"; sem turno no dia, ele não entra e vira aviso', () => {
  const records = [shift('2026-11-04', 'Manhã', 'Extra', '08:00', '12:00')];
  const rows = [['2026-11-04', '07:00', '13:00', '', ''], ['2026-11-05', '08:00', '12:00', '', '']];
  const real = sheet(records, { rows });
  assert.deepEqual([day(real, '2026-11-04').source, real.totalMinutes], ['sugerido', 240]);
  const oriented = sheet(records, { rows, report: { modo: 'orientado' } });
  assert.equal(day(oriented, '2026-11-04').source, 'dia');
  assert.deepEqual([day(oriented, '2026-11-05').source, day(oriented, '2026-11-05').minutes], ['sobra', 0]);
  assert.match(day(oriented, '2026-11-05').warnings[0], /não tem turno lançado/);
  assert.equal(oriented.totalMinutes, 360);
});

test('ajuste do dia guardado com os turnos vale; se os turnos mudam, fica desatualizado e não entra', () => {
  const orientado = { modo: 'orientado' };
  const two = [shift('2026-11-04', 'Manhã', 'Sala', '07:10', '12:30'), shift('2026-11-04', 'Tarde', 'Sala', '13:00', '17:00')];
  const key = `2026-11-04@${patternKey(two)}`;
  const ok = day(sheet(two, { rows: [[key, '07:00', '12:00', '', '']], report: orientado }), '2026-11-04');
  assert.equal(ok.source, 'dia');
  // a tarde foi excluída: o ajuste antigo não vale para o dia que sobrou
  const stale = day(sheet([two[0]], { rows: [[key, '07:00', '12:00', '', '']], report: orientado }), '2026-11-04');
  assert.equal(stale.source, 'desatualizado');
  assert.ok(stale.warnings.some((w) => /turnos mudaram depois do ajuste/.test(w)));
  // sem turno nenhum: sobra
  assert.equal(day(sheet([], { rows: [[key, '07:00', '12:00', '', '']], report: orientado }), '2026-11-04').source, 'sobra');
  // chave antiga (só a data) continua valendo
  assert.equal(day(sheet(two, { rows: [['2026-11-04', '07:00', '12:00', '', '']], report: orientado }), '2026-11-04').source, 'dia');
});

test('gravar ou apagar o ajuste de uma data troca as chaves antigas da mesma data', () => {
  let rows = [['2026-11-04', '07:00', '12:00', '', ''], ['2026-11-04@07:10-12:30', '08:00', '12:00', '', ''], ['2026-11-05', '07:00', '12:00', '', '']];
  rows = setTimesheetRow(rows, '2026-11-04@07:10-12:30+13:00-17:00', [{ start: 420, end: 720 }]);
  assert.deepEqual(rows.map((r) => r[0]).sort(), ['2026-11-04@07:10-12:30+13:00-17:00', '2026-11-05']);
  assert.deepEqual(removeTimesheetRow(rows, '2026-11-04').map((r) => r[0]), ['2026-11-05']);
});

test('período livre cruza o mês: um dia por linha, só os turnos do intervalo, extra dia a dia', () => {
  const records = [
    shift('2026-10-20', 'Manhã', 'Sala', '07:10', '12:30'), // fora
    shift('2026-10-21', 'Manhã', 'Sala', '07:10', '12:30'),
    shift('2026-11-15', 'Tarde', 'Sala', '13:00', '17:00'),
    shift('2026-11-16', 'Manhã', 'Sala', '07:10', '12:30'), // fora
  ];
  const result = sheet(records, { month: undefined, from: '2026-10-21', to: '2026-11-15' });
  assert.equal(result.days.length, 26);
  assert.equal(result.days[0].date, '2026-10-21');
  assert.equal(result.days.at(-1).date, '2026-11-15');
  assert.equal(result.days.filter((d) => d.shifts > 0).length, 2);
  assert.deepEqual(result.period, { from: '2026-10-21', to: '2026-11-15', wholeMonth: false });
});

test('período de um dia e período do mês inteiro marcam wholeMonth', () => {
  assert.equal(sheet([], { month: undefined, from: '2026-11-04', to: '2026-11-04' }).days.length, 1);
  assert.equal(sheet([]).period.wholeMonth, true);
  assert.equal(sheet([], { month: undefined, from: '2026-11-01', to: '2026-11-30' }).period.wholeMonth, true);
  assert.equal(sheet([], { month: undefined, from: '2026-11-01', to: '2026-11-29' }).period.wholeMonth, false);
});

test('período atravessa o ano', () => {
  const result = sheet([shift('2027-01-02', 'Manhã', 'Sala', '07:10', '12:30')], { month: undefined, from: '2026-12-28', to: '2027-01-03' });
  assert.equal(result.days.length, 7);
  assert.equal(result.days.filter((d) => d.shifts > 0).length, 1);
});

test('como fui orientado: a hora extra segue o horário da folha, como no modelo em papel', () => {
  const records = [shift('2026-11-04', 'Manhã', 'Sala', '07:10', '12:30'), shift('2026-11-04', 'Noite', 'Sala', '18:30', '21:50')];
  const result = sheet(records, { report: { modo: 'orientado' } });
  assert.equal(day(result, '2026-11-04').minutes, 600);
  assert.deepEqual([day(result, '2026-11-04').extraMinutes, result.extraMinutes], [120, 120]);
});

test('como fui orientado: o período sugerido não começa antes do fim do anterior', () => {
  const records = [shift('2026-11-04', 'Manhã', 'Sala', '07:10', '12:30'), shift('2026-11-04', 'Tarde', 'Sala', '13:00', '17:00')];
  const d = day(sheet(records, { report: { modo: 'orientado' } }), '2026-11-04');
  assert.deepEqual(hhmm(d.slots), [[430, 790], [790, 1030]]);
  assert.deepEqual(d.warnings, []);
});

test('o ajuste gravado pela tela fica preso aos turnos do dia', () => {
  const orientado = { modo: 'orientado' };
  const two = [shift('2026-11-04', 'Manhã', 'Sala', '07:10', '12:30'), shift('2026-11-04', 'Tarde', 'Sala', '13:00', '17:00')];
  const rows = setTimesheetRow([], dayKey(day(sheet(two, { report: orientado }), '2026-11-04')), [{ start: 430, end: 790 }, { start: 790, end: 1030 }]);
  const d = day(sheet([two[0]], { rows, report: orientado }), '2026-11-04');
  assert.deepEqual([d.source, d.minutes], ['desatualizado', 360]);
  assert.equal(dayKey(day(sheet([]), '2026-11-04')), '2026-11-04');
});

test('hora-aula noturna sem arredondar: o período sugerido fica em minutos inteiros e sem aviso', () => {
  const records = [shift('2026-11-04', 'Noite', 'Sala', '18:30', '21:50')];
  const d = day(sheet(records, { params: [[SINCE, 'noiteMinutosHoraAula', 45], [SINCE, 'noiteArredonda', 0]], report: { modo: 'orientado' } }), '2026-11-04');
  assert.deepEqual(hhmm(d.slots), [[1110, 1377]]);
  assert.deepEqual(d.warnings, []);
});

test('período sugerido nunca passa de 23:59 e a diferença é avisada', () => {
  const base = { activity: 'Aula', type: 'Sala', note: '', updatedAt: '', date: '2026-12-14' };
  const records = [
    { ...base, id: 'a', shift: 'Manhã', start: 510, end: 830 },
    { ...base, id: 'b', shift: 'Tarde', start: 830, end: 1115 },
    { ...base, id: 'c', shift: 'Noite', start: 1115, end: 1355 },
  ];
  const sheet = buildTimesheet({ records, params: [], conversion: [], month: '2026-12', report: { modo: 'orientado' }, rows: [] });
  const day = sheet.days.find((d) => d.date === '2026-12-14');
  assert.ok(day.slots.every((slot) => slot.end <= 1439));
  assert.ok(sheet.warnings.some((w) => w.date === '2026-12-14'));
});

test('hora extra nunca fica negativa, mesmo com o limite abaixo da jornada', () => {
  const result = sheet([shift('2026-11-03', 'Manhã', 'Extra', '08:00', '15:00')], { report: { jornadaHoras: '8', extraAPartirDeHoras: '6' } });
  assert.equal(day(result, '2026-11-03').extraMinutes, 0);
});
