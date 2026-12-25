// Regras puras dos Ajustes: validar e montar as linhas das abas Atividades, Parâmetros e Conversão.
// Parâmetros e conversão têm data de vigência: alterar cria linhas novas, nunca apaga o histórico.
import { dateToSerial, serialToDate } from './sheets.js';
import { formatTime, isValidDate, parseTime } from './validate.js';

// Erro de validação (esperado), diferente de uma falha de rede.
export class SettingsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SettingsError';
  }
}

export const ACTIVITY_TYPES = Object.freeze(['Sala', 'Extra']);
export const MAX_ACTIVITY_NAME = 60;

// "kind" define como o valor é digitado e mostrado (ver parseParam e formatParam).
export const PARAM_FIELDS = Object.freeze([
  { key: 'valorHora', label: 'Valor da hora', kind: 'money', help: 'Quanto vale cada hora, em reais. Ex.: 30,00' },
  { key: 'planejamentoPercentual', label: 'Planejamento (sobre as horas de aula)', kind: 'percent', help: 'Percentual das horas de aula. Ex.: 10% (0 = sem planejamento)' },
  { key: 'dsrFator', label: 'DSR (descanso semanal remunerado)', kind: 'fraction', help: 'Fração do valor das horas. Ex.: 1/6 (0 = sem DSR)' },
  { key: 'valeValorDia', label: 'Valor do vale por dia', kind: 'money', help: 'Em reais. Ex.: 30,00 (0 = sem vale)' },
  { key: 'valeMinimoMinutos', label: 'Horas mínimas no dia para ter vale', kind: 'duration', help: 'Ex.: 6:00 (0 = sem vale)' },
  { key: 'noiteMinutosHoraAula', label: 'Minutos da hora-aula noturna', kind: 'integer', help: 'Ex.: 45 (0 = desligado)' },
  { key: 'noiteArredonda', label: 'Arredondar horas da aula noturna', kind: 'boolean', help: '"Sim" arredonda para hora inteira' },
]);

const fail = (error) => ({ ok: false, error });
const done = (value) => ({ ok: true, value });
const clean = (text) => String(text ?? '').trim();

// Aceita "30", "30,5", "R$ 1.234,56" e "30.5".
function parseNumber(text) {
  const raw = clean(text).replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (!/^\d[\d.,]*$/.test(raw)) return null;
  // "1,234.56" (formato americano) viraria 1,23456: melhor recusar do que gravar um valor errado.
  const comma = raw.indexOf(',');
  if (comma >= 0 && (raw.lastIndexOf(',') !== comma || raw.lastIndexOf('.') > comma)) return null;
  let normalized;
  if (raw.includes(',')) normalized = raw.replace(/\./g, '').replace(',', '.');
  else if (/^0\.\d{3,}$/.test(raw)) return null; // "0.125" viraria 125
  else normalized = /^\d+\.\d{1,2}$/.test(raw) ? raw : raw.replace(/\./g, '');
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

// 16,67 vira 0,1667 sem o resto de ponto flutuante (0,16670000000000001).
const fromPercent = (number) => (number === null ? NaN : Math.round(number * 1e8) / 1e10);

export function parseParam(kind, text) {
  const raw = clean(text);
  if (raw === '') return fail('Informe um valor.');

  if (kind === 'money') {
    const value = parseNumber(raw);
    return value === null || value > 100000 ? fail('Informe um valor em reais. Ex.: 30,00') : done(value);
  }
  if (kind === 'percent' || kind === 'fraction') {
    const fraction = /^(\d+)\s*\/\s*(\d+)$/.exec(raw);
    let value = null;
    if (fraction && kind === 'fraction' && Number(fraction[2]) > 0) value = Number(fraction[1]) / Number(fraction[2]);
    else if (raw.endsWith('%')) value = fromPercent(parseNumber(raw.slice(0, -1)));
    else if (kind === 'percent') value = fromPercent(parseNumber(raw));
    else value = parseNumber(raw);
    const example = kind === 'percent' ? 'Ex.: 10%' : 'Ex.: 1/6 ou 0,1667';
    return Number.isFinite(value) && value >= 0 && value <= 1 ? done(value) : fail(`Informe um valor entre 0 e 100%. ${example}`);
  }
  if (kind === 'duration') {
    const minutes = raw.includes(':') ? parseTime(raw) : (() => { const h = parseNumber(raw.replace(/h$/i, '')); return h === null ? null : Math.round(h * 60); })();
    return minutes !== null && minutes <= 1440 ? done(minutes) : fail('Informe as horas no formato H:MM. Ex.: 6:00');
  }
  if (kind === 'integer') {
    const value = /^\d+$/.test(raw) ? Number(raw) : null;
    return value !== null && value <= 240 ? done(value) : fail('Informe um número inteiro de minutos. Ex.: 45');
  }
  if (kind === 'boolean') {
    const value = { sim: 1, nao: 0, não: 0 }[raw.toLowerCase()];
    return value === undefined ? fail('Escolha Sim ou Não.') : done(value);
  }
  return fail('Tipo de parâmetro desconhecido.');
}

const comma = (n, digits) => n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function formatParam(kind, value) {
  const number = Number(value);
  if (kind === 'money') return comma(number, 2);
  if (kind === 'percent') {
    const percent = Math.round(number * 10000) / 100;
    return `${comma(percent, Number.isInteger(percent) ? 0 : 2)}%`;
  }
  if (kind === 'fraction') return Math.abs(number - 1 / 6) < 1e-9 ? '1/6' : comma(number, 4);
  if (kind === 'duration') return formatTime(number);
  if (kind === 'boolean') return number ? 'Sim' : 'Não';
  return String(number);
}

// Histórico de um parâmetro: vigências em ordem decrescente de data.
export function paramHistory(rows, key) {
  return rows.filter((r) => r[1] === key && typeof r[0] === 'number' && Number.isFinite(Number(r[2])))
    .map(([since, , value]) => ({ date: serialToDate(since), value: Number(value) }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

// Linhas da aba Parâmetros com o novo valor vigente a partir de "date". Mesma data e parâmetro: corrige a linha
// (todas, se estiver repetida: a leitura usa a última).
export function setParam(rows, { date, key, value }) {
  if (!isValidDate(date)) throw new SettingsError('Informe a data em que o valor passa a valer.');
  if (!PARAM_FIELDS.some((f) => f.key === key)) throw new SettingsError('Parâmetro desconhecido.');
  const since = dateToSerial(date);
  const next = rows.map((row) => [...row]);
  const existing = next.filter((r) => r[0] === since && r[1] === key);
  existing.forEach((row) => { row[2] = value; });
  if (existing.length === 0) next.push([since, key, value]);
  return next;
}

// Atividades: linhas [nome, tipo, "Sim" | "Não"].
export function validateActivity({ name, type }, rows) {
  const errors = [];
  const trimmed = clean(name);
  if (!trimmed) errors.push('Informe o nome da atividade.');
  if (trimmed.length > MAX_ACTIVITY_NAME) errors.push(`O nome passa de ${MAX_ACTIVITY_NAME} caracteres.`);
  if (!ACTIVITY_TYPES.includes(type)) errors.push('Escolha o tipo: Sala ou Extra.');
  if (trimmed && rows.some((r) => clean(r[0]).toLowerCase() === trimmed.toLowerCase())) {
    errors.push('Já existe uma atividade com esse nome.');
  }
  return errors;
}

export function addActivity(rows, { name, type }) {
  const errors = validateActivity({ name, type }, rows);
  if (errors.length) throw new SettingsError(errors[0]);
  return [...rows.map((row) => [...row]), [clean(name), type, 'Sim']];
}

export function setActivityActive(rows, name, active) {
  // Nome digitado na planilha pode vir como número.
  const same = (row) => String(row[0]) === name;
  if (!rows.some(same)) throw new SettingsError('A atividade não está mais na planilha.');
  return rows.map((row) => (same(row) ? [row[0], row[1], active ? 'Sim' : 'Não'] : [...row]));
}

// Turmas: linhas [nome, curso, unidade curricular, ID da turma]. O nome é o que fica em cada turno. A pessoa não o
// digita: ele sai do curso, da unidade e do ID. Turmas antigas mantêm o nome que têm.
export const MAX_CLASS_TEXT = 80;
const sameName = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();

export const classNameFor = ({ course, unit, code }) => [course, unit, code].map(clean).filter(Boolean).join(' · ');

// Turma já cadastrada com o mesmo curso, unidade e ID, qualquer que seja o nome dela.
export const findClass = (classes, { course, unit, code }) => classes.find((c) => sameName(c.course, course)
  && sameName(c.unit, unit) && sameName(c.code, code));

export function validateClass(input, rows, original = null) {
  const { course, unit, code } = input;
  const name = clean(input.name) || classNameFor(input);
  const errors = [];
  const fields = [['curso', course], ['unidade curricular', unit]];
  fields.forEach(([label, value]) => {
    if (!clean(value)) errors.push(`Informe o ${label}.`);
    else if (clean(value).length > MAX_CLASS_TEXT) errors.push(`O ${label} passa de ${MAX_CLASS_TEXT} caracteres.`);
  });
  if (clean(code).length > MAX_CLASS_TEXT) errors.push(`O ID da turma passa de ${MAX_CLASS_TEXT} caracteres.`);
  // Gêmea: mesmo nome, ou mesmo curso, unidade e ID (uma turma antiga tem nome digitado à mão).
  const twin = errors.length === 0 && rows.find((r) => !(original !== null && sameName(r[0], original))
    && (sameName(r[0], name) || (sameName(r[1], course) && sameName(r[2], unit) && sameName(r[3], code))));
  if (twin) errors.push(`Já existe a turma "${clean(twin[0])}" com esse curso, unidade curricular e ID. Use o ID para diferenciar.`);
  return errors;
}

// Sem "original": turma nova. Com "original": troca os dados daquela turma (inclusive o nome).
export function saveClass(rows, input, original = null) {
  // Repetir uma gravação que já deu certo (a troca nos turnos falhou depois dela) não é erro.
  const saved = [clean(input.name) || classNameFor(input), clean(input.course), clean(input.unit), clean(input.code)];
  if (original !== null && !rows.some((r) => sameName(r[0], original))
    && rows.some((r) => saved.every((value, i) => clean(r[i]) === value))) return rows.map((row) => [...row]);
  const errors = validateClass(input, rows, original);
  if (errors.length) throw new SettingsError(errors[0]);
  if (original === null) return [...rows.map((row) => [...row]), saved];
  if (!rows.some((r) => sameName(r[0], original))) throw new SettingsError('A turma não está mais na planilha.');
  return rows.map((row) => (sameName(row[0], original) ? saved : [...row]));
}

export const removeClass = (rows, name) => rows.filter((row) => !sameName(row[0], name)).map((row) => [...row]);

// Turmas de aulas em sala já lançadas que não estão no cadastro, com quantos turnos cada uma tem.
export function unregisteredNotes(records, classes) {
  const found = new Map();
  records.forEach((record) => {
    const name = clean(record.note);
    if (record.type !== 'Sala' || !name || /^Período \d/.test(name) || classes.some((c) => sameName(c.name, name))) return;
    const item = found.get(name.toLowerCase()) ?? { name, count: 0 };
    item.count += 1;
    found.set(name.toLowerCase(), item);
  });
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

// Quantos registros usam esse nome em "Turma ou local".
export const countNote = (records, name) => records.filter((r) => sameName(r.note, name)).length;

// Conversão de aula: linhas [vigência, minutos reais, minutos pagos].
export function parseConversionPairs(pairs) {
  const errors = [];
  const parsed = [];
  pairs.forEach(({ real, paid }, index) => {
    if (clean(real) === '' && clean(paid) === '') return;
    const [r, p] = [parseTime(clean(real)), parseTime(clean(paid))];
    if (!r || !p) errors.push(`Linha ${index + 1}: informe as duas durações no formato H:MM. Ex.: 5:20 e 6:00`);
    else parsed.push([r, p]);
  });
  if (parsed.length === 0 && errors.length === 0) errors.push('Informe pelo menos uma linha de conversão.');
  const reals = parsed.map(([r]) => r);
  if (new Set(reals).size !== reals.length) errors.push('Há duas linhas com a mesma duração real.');
  return { errors, pairs: parsed };
}

// Vigência existente na mesma data é substituída; as demais ficam como estão.
export function setConversion(rows, { date, pairs }) {
  if (!isValidDate(date)) throw new SettingsError('Informe a data em que a tabela passa a valer.');
  const since = dateToSerial(date);
  return [...rows.filter((r) => r[0] !== since).map((row) => [...row]), ...pairs.map(([real, paid]) => [since, real, paid])];
}
