// Leitura e gravação de registros na planilha.
import { SHEET_NAMES } from './config.js';
import { ApiError } from './http.js';
import { PRESETS } from './presets.js';
import { SHEETS } from './schema.js';
import { SHIFTS } from './validate.js';

const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const RECORDS = `'${SHEET_NAMES.records}'`;
const ACTIVITIES = `'${SHEET_NAMES.activities}'`;
const PARAMS = `'${SHEET_NAMES.params}'`;
const CONVERSION = `'${SHEET_NAMES.conversion}'`;
const REPORT = `'${SHEET_NAMES.report}'`;
const TIMESHEET = `'${SHEET_NAMES.timesheet}'`;
const CLASSES = `'${SHEET_NAMES.classes}'`;
// Letra da coluna n (1 = A); as abas do app têm poucas colunas.
const column = (n) => String.fromCharCode(64 + n);
// Dia zero das datas em número de série da planilha.
const EPOCH = Date.UTC(1899, 11, 30);
const DAY_MS = 86400000;

// Uma aba apagada ou renomeada derruba a leitura inteira com um 400 que não diz o que fazer.
export class MissingSheetError extends Error {
  constructor() {
    super('Falta uma aba na planilha, ou ela foi renomeada. Se você renomeou, volte o nome original. '
      + 'Se apagou, use Ajustes › Planilha › Avançado › Reparar planilha.');
    this.name = 'MissingSheetError';
  }
}

export class RecordNotFoundError extends Error {
  constructor() {
    super('O registro não está mais na planilha (pode ter sido removido em outro aparelho).');
    this.name = 'RecordNotFoundError';
  }
}

// Com o ID repetido (linha copiada à mão) não dá para saber qual é a certa: nada é gravado nem apagado.
function rowOf(rows, recordId) {
  const lines = rows.flatMap((row, index) => (String(row[0]) === recordId ? [index + 2] : []));
  if (lines.length > 1) {
    throw new Error(`Há ${lines.length} linhas com o mesmo ID (linhas ${lines.slice(0, -1).join(', ')} e ${lines.at(-1)}). `
      + 'Apague ou mude o ID de uma delas na planilha.');
  }
  return lines[0] ?? null;
}

export const dateToSerial = (text) => (Date.parse(`${text}T00:00:00Z`) - EPOCH) / DAY_MS;
export const serialToDate = (serial) => new Date(EPOCH + Math.floor(serial) * DAY_MS).toISOString().slice(0, 10);

export const recordToRow = (r) => [
  r.id, dateToSerial(r.date), r.shift, r.activity, r.type, r.start / 1440, r.end / 1440, r.note, r.updatedAt,
];

// Texto digitado à mão na planilha: ignora maiúsculas, acentos e espaços.
const plain = (value) => String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const TYPES = { sala: 'Sala', extra: 'Extra' };
const normalizeType = (value) => TYPES[plain(value)] ?? String(value ?? '');
const SHIFT_NAMES = Object.fromEntries(SHIFTS.map((shift) => [plain(shift), shift]));
const PARAM_KEYS = Object.fromEntries(Object.keys(PRESETS.generic.params).map((key) => [plain(key), key]));

// Devolve null para linha que o app não consegue interpretar (editada à mão, por exemplo).
export function rowToRecord([id, date, shift, activity, type, start, end, note, updatedAt]) {
  const isTime = (v) => typeof v === 'number' && v >= 0 && v < 1;
  // Datas de 2000 a 2099: fora disso é número digitado por engano (14 viraria 1900; 1e9 nem é data).
  const isDate = typeof date === 'number' && date >= 36526 && date < 73051;
  if (!id || !isDate || !isTime(start) || !isTime(end) || Math.round(end * 1440) <= Math.round(start * 1440)) return null;
  return {
    id: String(id),
    date: serialToDate(date),
    shift: SHIFT_NAMES[plain(shift)] ?? String(shift ?? ''),
    activity: String(activity ?? ''),
    type: normalizeType(type),
    start: Math.round(start * 1440),
    end: Math.round(end * 1440),
    note: String(note ?? ''),
    updatedAt: String(updatedAt ?? ''),
  };
}

// Coluna inserida, apagada ou trocada de lugar faria o app ler e gravar a célula errada.
function checkHeader(found) {
  SHEETS.find((s) => s.key === 'records').headers.forEach((name, index) => {
    if (plain(found[index]) === plain(name)) return;
    throw new Error(`A aba "${SHEET_NAMES.records}" mudou: a coluna ${column(index + 1)} deveria ser "${name}" e está `
      + `"${String(found[index] ?? '')}". Desfaça a mudança de colunas na planilha.`);
  });
}

export function createSheets({ request }) {
  const base = (spreadsheetId) => `${API}/${encodeURIComponent(spreadsheetId)}`;
  const values = (spreadsheetId, range) => `${base(spreadsheetId)}/values/${encodeURIComponent(range)}`;

  // Linha (a partir de 1) do registro, relida a cada gravação porque a planilha pode ter mudado.
  const readRecords = async (spreadsheetId) => (await request(`${values(spreadsheetId, `${RECORDS}!A2:I`)}?valueRenderOption=UNFORMATTED_VALUE`)).values ?? [];

  async function findRow(spreadsheetId, recordId, rows = null) {
    const all = rows ?? await readRecords(spreadsheetId);
    const row = rowOf(all, recordId);
    return row === null ? null : { row, cells: all[row - 2] };
  }

  // Acrescenta logo depois da última linha ocupada (a API só corta as vazias do fim). Começar dali, e não do
  // cabeçalho, evita escrever por cima do que vem depois de uma linha vazia, sem herdar o formato do cabeçalho.
  const append = (spreadsheetId, used, rows) => request(
    `${values(spreadsheetId, `${RECORDS}!A${used + 2}:I${used + 2}`)}:append?valueInputOption=RAW`,
    { method: 'POST', body: { values: rows } },
  );

  return {
    async load(spreadsheetId) {
      const query = new URLSearchParams([
        ['ranges', `${RECORDS}!A2:I`],
        ['ranges', `${ACTIVITIES}!A2:C`],
        ['ranges', `${PARAMS}!A2:C`],
        ['ranges', `${CONVERSION}!A2:C`],
        ['ranges', `${REPORT}!A2:B`],
        ['ranges', `${TIMESHEET}!A2:E`],
        ['ranges', `${CLASSES}!A2:D`],
        // Por último, para não mudar a posição das outras faixas.
        ['ranges', `${RECORDS}!A1:I1`],
        ['valueRenderOption', 'UNFORMATTED_VALUE'],
        ['dateTimeRenderOption', 'SERIAL_NUMBER'],
      ]);
      const { valueRanges } = await request(`${base(spreadsheetId)}/values:batchGet?${query}`).catch((error) => {
        if (error instanceof ApiError && error.status === 400 && error.detail.includes('Unable to parse range')) throw new MissingSheetError();
        throw error;
      });
      const [recordRows, activityRows, paramRows, conversionRows, reportRows = [], timesheetRows = [], classRows = [], headerRows] = valueRanges
        .map((range) => range.values ?? []);
      // Cabeçalho todo apagado não é coluna movida: abre, e o Reparar regrava.
      if ((headerRows?.[0] ?? []).some((cell) => String(cell ?? '').trim() !== '')) checkHeader(headerRows[0]);
      const records = [];
      const problems = [];
      recordRows.forEach((row, index) => {
        if (row.every((cell) => cell === '')) return;
        const record = rowToRecord(row);
        if (record) records.push(record);
        else problems.push(index + 2);
      });
      const activities = activityRows
        .filter(([name]) => name)
        .map(([name, type, active]) => ({ name: String(name), type: normalizeType(type), active: plain(active) !== 'nao' }));
      const numeric = (cell) => typeof cell === 'number' && Number.isFinite(cell);
      const text = (cell) => String(cell ?? '').trim();
      // Linha de parâmetro ou de conversão ilegível (ou pela metade) é ignorada, com aviso nas Conferências.
      const configProblems = [];
      const readable = (rows, title, reason) => rows.filter((row, index) => {
        if (row.every((cell) => text(cell) === '')) return false;
        const why = reason(row);
        if (why) configProblems.push(`${title}, linha ${index + 2}: ${why}`);
        return !why;
      });
      const noDate = (since) => (numeric(since) ? '' : 'vigência não é data');
      const params = readable(paramRows, SHEET_NAMES.params, ([since, key, value]) => noDate(since)
        || (!text(key) && 'falta o nome do parâmetro') || (!numeric(value) && 'valor não é número'))
        .map(([since, key, value]) => [since, PARAM_KEYS[plain(key)] ?? text(key), value]);
      const conversion = readable(conversionRows, SHEET_NAMES.conversion, ([since, real, paid]) => noDate(since)
        || (!numeric(real) && 'minutos reais não é número') || (!numeric(paid) && 'minutos pagos não é número'));
      const filled = (rows) => rows.filter((row) => text(row[0]) !== '');
      const report = Object.fromEntries(filled(reportRows).map(([key, value]) => [text(key), text(value)]));
      const timesheet = filled(timesheetRows).map((row) => [0, 1, 2, 3, 4]
        .map((i) => (i > 0 && typeof row[i] === 'number' ? row[i] : text(row[i]))));
      const classes = filled(classRows).map(([name, course, unit, code]) => ({ name: text(name), course: text(course), unit: text(unit), code: text(code) }));
      return { records, activities, problems, configProblems, params, conversion, report, timesheet, classes };
    },

    // Grava pelo ID: repetir uma gravação que ficou sem resposta não duplica o registro.
    async save(spreadsheetId, record, { isNew }) {
      const all = await readRecords(spreadsheetId);
      const found = await findRow(spreadsheetId, record.id, all);
      if (found === null && !isNew) throw new RecordNotFoundError();
      const body = { values: [recordToRow(record)] };
      const row = found?.row;
      if (found === null) {
        await append(spreadsheetId, all.length, body.values);
      } else {
        await request(`${values(spreadsheetId, `${RECORDS}!A${row}:I${row}`)}?valueInputOption=RAW`, { method: 'PUT', body });
      }
    },

    // Grava vários registros numa só chamada. Os que já estão na planilha (mesmo ID) são pulados,
    // então repetir depois de uma falha de rede não duplica. Devolve quantos foram gravados.
    async saveMany(spreadsheetId, records) {
      if (records.length === 0) return 0;
      const all = await readRecords(spreadsheetId);
      const existing = new Set(all.map((row) => String(row[0])));
      const fresh = records.filter((record) => !existing.has(record.id));
      if (fresh.length === 0) return 0;
      await append(spreadsheetId, all.length, fresh.map(recordToRow));
      return fresh.length;
    },

    // Apaga vários registros de uma vez, do fim para o começo, para os números das linhas não mudarem
    // no meio da operação. ID que não está mais na planilha é ignorado. Devolve quantos foram apagados.
    async removeMany(spreadsheetId, ids) {
      const meta = await request(`${base(spreadsheetId)}?fields=sheets.properties(sheetId,title)`);
      const sheet = meta.sheets.find((s) => s.properties.title === SHEET_NAMES.records);
      if (!sheet) throw new Error(`A aba "${SHEET_NAMES.records}" não foi encontrada na planilha.`);
      const data = await request(`${values(spreadsheetId, `${RECORDS}!A2:A`)}?valueRenderOption=UNFORMATTED_VALUE`);
      const rows = [...new Set(ids)].map((id) => rowOf(data.values ?? [], id)).filter((row) => row !== null);
      if (rows.length === 0) return 0;
      await request(`${base(spreadsheetId)}:batchUpdate`, {
        method: 'POST',
        body: {
          requests: rows.sort((a, b) => b - a).map((row) => ({
            deleteDimension: { range: { sheetId: sheet.properties.sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row } },
          })),
        },
      });
      return rows.length;
    },

    // Troca o nome da turma ("Turma ou local") em todos os registros que o têm igual (sem diferenciar maiúsculas).
    // Grava só as células que mudam, numa chamada. Devolve quantos registros foram alterados.
    async renameNote(spreadsheetId, from, to) {
      const data = await request(`${values(spreadsheetId, `${RECORDS}!H2:H`)}?valueRenderOption=UNFORMATTED_VALUE`);
      const wanted = String(from).trim().toLowerCase();
      const changes = [];
      (data.values ?? []).forEach((row, index) => {
        if (String(row[0] ?? '').trim().toLowerCase() === wanted) changes.push({ range: `${RECORDS}!H${index + 2}`, values: [[to]] });
      });
      if (changes.length === 0) return 0;
      await request(`${base(spreadsheetId)}/values:batchUpdate`, { method: 'POST', body: { valueInputOption: 'RAW', data: changes } });
      return changes.length;
    },

    // Lê a aba de configuração agora, aplica "transform" (função pura: linhas -> linhas) e grava tudo
    // numa só chamada, para não deixar a aba pela metade. Se "transform" lançar erro, nada é gravado.
    async updateConfig(spreadsheetId, key, transform) {
      const sheet = SHEETS.find((s) => s.key === key);
      if (!sheet || key === 'records') throw new Error('Esta aba não pode ser alterada por aqui.');
      const title = `'${sheet.title}'`;
      const width = sheet.headers.length;
      const last = column(width);
      const data = await request(`${values(spreadsheetId, `${title}!A2:${last}`)}?valueRenderOption=UNFORMATTED_VALUE`);
      const current = data.values ?? [];
      const next = transform(current);
      const total = Math.max(current.length, next.length);
      if (total === 0) return;
      // Linhas que sobraram da leitura antiga são limpas com células vazias.
      const rows = Array.from({ length: total }, (_, i) => {
        const row = next[i] ?? [];
        return Array.from({ length: width }, (unused, j) => row[j] ?? '');
      });
      await request(`${values(spreadsheetId, `${title}!A2:${last}${total + 1}`)}?valueInputOption=RAW`, {
        method: 'PUT',
        body: { values: rows },
      });
    },

    // Remover o que já não existe é considerado sucesso. Devolve o registro apagado como estava na planilha
    // (false se a linha era ilegível) ou null se já não existia.
    async remove(spreadsheetId, recordId) {
      const meta = await request(`${base(spreadsheetId)}?fields=sheets.properties(sheetId,title)`);
      const sheet = meta.sheets.find((s) => s.properties.title === SHEET_NAMES.records);
      if (!sheet) throw new Error(`A aba "${SHEET_NAMES.records}" não foi encontrada na planilha.`);
      const found = await findRow(spreadsheetId, recordId);
      if (found === null) return null;
      const { row } = found;
      await request(`${base(spreadsheetId)}:batchUpdate`, {
        method: 'POST',
        body: {
          requests: [{
            deleteDimension: {
              range: { sheetId: sheet.properties.sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row },
            },
          }],
        },
      });
      return rowToRecord(found.cells) ?? false;
    },
  };
}
