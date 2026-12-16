// Relatório de horas em sala: horas pagas das aulas (tipo Sala) por Curso e Unidade Curricular, num período.
// Funções puras, sem rede e sem DOM. A turma de cada turno é o texto de "Turma ou local"; o curso e a unidade vêm
// do cadastro em Ajustes > Turmas.
import { withPaidMinutes } from './calc.js';

export const UNASSIGNED_COURSE = 'Sem curso cadastrado';

const norm = (text) => String(text ?? '').trim().toLowerCase();

// "72" ou "72,5": horas com até duas casas, sem zeros sobrando.
export const classHoursText = (minutes) => (minutes / 60).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

// classes: [{ name, course, unit, code }]. Devolve as linhas por Curso + Unidade, em ordem alfabética, e o que ficou
// sem curso cadastrado (turno sem turma, ou com turma que não está no cadastro) na última linha.
export function buildClassReport({ records, params, conversion, classes, from, to }) {
  const sala = records.filter((r) => r.type === 'Sala' && r.date >= from && r.date <= to);
  const paid = withPaidMinutes(sala, params, conversion);
  const registry = new Map(classes.filter((c) => norm(c.name) && norm(c.course) && norm(c.unit)).map((c) => [norm(c.name), c]));

  const groups = new Map();
  const loose = { minutes: 0, shifts: 0, names: new Set(), blankDates: new Set() };
  paid.forEach((record) => {
    const found = registry.get(norm(record.note));
    if (!found) {
      loose.minutes += record.paid;
      loose.shifts += 1;
      loose.names.add(String(record.note ?? '').trim() || '(sem turma)');
      if (!String(record.note ?? '').trim()) loose.blankDates.add(record.date);
      return;
    }
    const key = `${found.course.trim()}\u0000${found.unit.trim()}`;
    const group = groups.get(key) ?? { course: found.course.trim(), unit: found.unit.trim(), minutes: 0, shifts: 0, turmas: new Set() };
    group.minutes += record.paid;
    group.shifts += 1;
    group.turmas.add(found.name.trim());
    groups.set(key, group);
  });

  const rows = [...groups.values()]
    .sort((a, b) => a.course.localeCompare(b.course, 'pt-BR') || a.unit.localeCompare(b.unit, 'pt-BR'))
    .map((g) => ({ course: g.course, unit: g.unit, minutes: g.minutes, shifts: g.shifts, turmas: [...g.turmas], unassigned: false }));
  if (loose.minutes > 0) {
    rows.push({ course: UNASSIGNED_COURSE, unit: '', minutes: loose.minutes, shifts: loose.shifts, turmas: [...loose.names], unassigned: true });
  }
  return {
    from, to, rows,
    totalMinutes: rows.reduce((sum, row) => sum + row.minutes, 0),
    unassigned: loose.minutes > 0 ? { minutes: loose.minutes, shifts: loose.shifts, names: [...loose.names], blankDates: [...loose.blankDates].sort() } : null,
  };
}

// Nome do arquivo do Excel: relatorio-horas-sala-2026-10-21-a-2026-11-15.xlsx
export const classReportFileName = (from, to) => `relatorio-horas-sala-${from}-a-${to}.xlsx`;
