import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNASSIGNED_COURSE, buildClassReport, classHoursText, classReportFileName } from '../src/classreport.js';

const SINCE = 36526;
const params = [[SINCE, 'noiteMinutosHoraAula', 45], [SINCE, 'noiteArredonda', 1]];
const conversion = [[SINCE, 320, 360]];
const classes = [
  { name: 'Turma X', course: 'Cibersistemas', unit: 'Manutenção', code: 'T-7' },
  { name: 'Turma Y', course: 'Cibersistemas', unit: 'Manutenção', code: '' },
  { name: 'Turma Z', course: 'Eletrotécnica', unit: 'Comandos', code: '' },
  { name: 'Incompleta', course: 'Algo', unit: '', code: '' },
];
let n = 0;
const rec = (date, note, start, end, type = 'Sala') => ({
  id: `r${n += 1}`, date, shift: 'Manhã', activity: 'Aula', type, start, end, note, updatedAt: '',
});
const report = (records) => buildClassReport({ records, params, conversion, classes, from: '2026-10-21', to: '2026-11-15' });

test('soma horas pagas de Sala por curso e unidade, juntando turmas do mesmo curso', () => {
  const result = report([
    rec('2026-10-21', 'Turma X', 430, 750), // 5 h 20 → 6 h pagas
    rec('2026-10-22', 'turma y ', 430, 750), // mesma UC, outra turma, sem diferenciar maiúsculas
    rec('2026-11-03', 'Turma Z', 780, 1020), // 4 h
  ]);
  assert.deepEqual(result.rows.map((r) => [r.course, r.unit, r.minutes, r.turmas]), [
    ['Cibersistemas', 'Manutenção', 720, ['Turma X', 'Turma Y']],
    ['Eletrotécnica', 'Comandos', 240, ['Turma Z']],
  ]);
  assert.equal(result.totalMinutes, 960);
  assert.equal(result.unassigned, null);
});

test('só entra tipo Sala dentro do período', () => {
  const result = report([
    rec('2026-10-20', 'Turma X', 430, 750), // antes
    rec('2026-11-16', 'Turma X', 430, 750), // depois
    rec('2026-10-25', 'Turma X', 430, 750, 'Extra'),
    rec('2026-11-15', 'Turma X', 430, 750), // último dia entra
  ]);
  assert.equal(result.totalMinutes, 360);
});

test('turno sem turma, com turma fora do cadastro ou com cadastro incompleto vai para "Sem curso cadastrado"', () => {
  const result = report([rec('2026-10-21', '', 430, 750), rec('2026-10-22', 'Desconhecida', 430, 750), rec('2026-10-23', 'Incompleta', 430, 750)]);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].course, UNASSIGNED_COURSE);
  assert.equal(result.rows[0].unassigned, true);
  assert.deepEqual(result.unassigned, { minutes: 1080, shifts: 3, names: ['(sem turma)', 'Desconhecida', 'Incompleta'], blankDates: result.unassigned.blankDates });
  assert.ok(result.unassigned.blankDates.length > 0);
  assert.equal(result.totalMinutes, 1080);
});

test('sem aulas, o relatório vem vazio com total zero', () => {
  const result = report([]);
  assert.deepEqual(result.rows, []);
  assert.equal(result.totalMinutes, 0);
});

test('texto das horas e nome do arquivo', () => {
  assert.deepEqual([4320, 4340, 20, 0].map(classHoursText), ['72', '72,33', '0,33', '0']);
  assert.equal(classReportFileName('2026-10-21', '2026-11-15'), 'relatorio-horas-sala-2026-10-21-a-2026-11-15.xlsx');
});

test('curso e unidade escritos com maiúsculas diferentes viram uma linha só, com o texto do primeiro cadastro', () => {
  const result = buildClassReport({
    records: [rec('2026-10-21', 'B', 780, 1020), rec('2026-10-22', 'A', 780, 1020), rec('2026-10-23', 'solta', 780, 1020), rec('2026-10-24', 'Solta', 780, 1020)],
    params, conversion,
    classes: [{ name: 'A', course: 'Redes', unit: 'Cabos' }, { name: 'B', course: 'redes ', unit: 'CABOS' }],
    from: '2026-10-21', to: '2026-11-15',
  });
  assert.deepEqual(result.rows.map((r) => [r.course, r.unit, r.minutes]), [['Redes', 'Cabos', 480], [UNASSIGNED_COURSE, '', 480]]);
  assert.deepEqual(result.unassigned.names, ['solta']);
});
