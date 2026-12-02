// Leitura e gravação de registros na planilha.
import { SHEET_NAMES } from './config.js';
import { SHEETS } from './schema.js';

const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const RECORDS = `'${SHEET_NAMES.records}'`;
const ACTIVITIES = `'${SHEET_NAMES.activities}'`;
const PARAMS = `'${SHEET_NAMES.params}'`;
const CONVERSION = `'${SHEET_NAMES.conversion}'`;
// Dia zero das datas em número de série da planilha.
const EPOCH = Date.UTC(1899, 11, 30);
const DAY_MS = 86400000;

export class RecordNotFoundError extends Error {
  constructor() {
    super('O registro não está mais na planilha (pode ter sido removido em outro aparelho).');
    this.name = 'RecordNotFoundError';
  }
}

export const dateToSerial = (text) => (Date.parse(`${text}T00:00:00Z`) - EPOCH) / DAY_MS;
export const serialToDate = (serial) => new Date(EPOCH + Math.floor(serial) * DAY_MS).toISOString().slice(0, 10);

export const recordToRow = (r) => [
  r.id, dateToSerial(r.date), r.shift, r.activity, r.type, r.start / 1440, r.end / 1440, r.note, r.updatedAt,
];

// Devolve null para linha que o app não consegue interpretar (editada à mão, por exemplo).
export function rowToRecord([id, date, shift, activity, type, start, end, note, updatedAt]) {
  const isTime = (v) => typeof v === 'number' && v >= 0 && v < 1;
  if (!id || typeof date !== 'number' || !isTime(start) || !isTime(end)) return null;
  return {
    id: String(id),
    date: serialToDate(date),
    shift: String(shift ?? ''),
    activity: String(activity ?? ''),
    type: String(type ?? ''),
    start: Math.round(start * 1440),
    end: Math.round(end * 1440),
    note: String(note ?? ''),
    updatedAt: String(updatedAt ?? ''),
  };
}

export function createSheets({ request }) {
  const base = (spreadsheetId) => `${API}/${encodeURIComponent(spreadsheetId)}`;
  const values = (spreadsheetId, range) => `${base(spreadsheetId)}/values/${encodeURIComponent(range)}`;

  // Linha (a partir de 1) do registro, relida a cada gravação porque a planilha pode ter mudado.
  async function findRow(spreadsheetId, recordId) {
    const data = await request(`${values(spreadsheetId, `${RECORDS}!A2:A`)}?valueRenderOption=UNFORMATTED_VALUE`);
    const index = (data.values ?? []).findIndex((row) => String(row[0]) === recordId);
    return index < 0 ? null : index + 2;
  }

  return {
    async load(spreadsheetId) {
      const query = new URLSearchParams([
        ['ranges', `${RECORDS}!A2:I`],
        ['ranges', `${ACTIVITIES}!A2:C`],
        ['ranges', `${PARAMS}!A2:C`],
        ['ranges', `${CONVERSION}!A2:C`],
        ['valueRenderOption', 'UNFORMATTED_VALUE'],
        ['dateTimeRenderOption', 'SERIAL_NUMBER'],
      ]);
      const { valueRanges } = await request(`${base(spreadsheetId)}/values:batchGet?${query}`);
      const [recordRows, activityRows, paramRows, conversionRows] = valueRanges.map((range) => range.values ?? []);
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
        .map(([name, type, active]) => ({ name: String(name), type: String(type ?? ''), active: active !== 'Não' }));
      // Linhas de parâmetros com vigência ou números ilegíveis são ignoradas.
      const numeric = (cell) => typeof cell === 'number' && Number.isFinite(cell);
      const params = paramRows.filter(([since, key, value]) => numeric(since) && key && numeric(value))
        .map(([since, key, value]) => [since, String(key), value]);
      const conversion = conversionRows.filter((row) => row.slice(0, 3).every(numeric));
      return { records, activities, problems, params, conversion };
    },

    // Grava pelo ID: repetir uma gravação que ficou sem resposta não duplica o registro.
    async save(spreadsheetId, record, { isNew }) {
      const row = await findRow(spreadsheetId, record.id);
      if (row === null && !isNew) throw new RecordNotFoundError();
      const body = { values: [recordToRow(record)] };
      if (row === null) {
        await request(`${values(spreadsheetId, `${RECORDS}!A1:I1`)}:append?valueInputOption=RAW`, { method: 'POST', body });
      } else {
        await request(`${values(spreadsheetId, `${RECORDS}!A${row}:I${row}`)}?valueInputOption=RAW`, { method: 'PUT', body });
      }
    },

    // Lê a aba de configuração agora, aplica "transform" (função pura: linhas -> linhas) e grava tudo
    // numa só chamada, para não deixar a aba pela metade. Se "transform" lançar erro, nada é gravado.
    async updateConfig(spreadsheetId, key, transform) {
      const sheet = SHEETS.find((s) => s.key === key);
      if (!sheet || key === 'records') throw new Error('Esta aba não pode ser alterada por aqui.');
      const title = `'${sheet.title}'`;
      const data = await request(`${values(spreadsheetId, `${title}!A2:C`)}?valueRenderOption=UNFORMATTED_VALUE`);
      const current = data.values ?? [];
      const next = transform(current);
      const total = Math.max(current.length, next.length);
      if (total === 0) return;
      // Linhas que sobraram da leitura antiga são limpas com células vazias.
      const rows = Array.from({ length: total }, (_, i) => {
        const row = next[i] ?? [];
        return [row[0] ?? '', row[1] ?? '', row[2] ?? ''];
      });
      await request(`${values(spreadsheetId, `${title}!A2:C${total + 1}`)}?valueInputOption=RAW`, {
        method: 'PUT',
        body: { values: rows },
      });
    },

    // Remover o que já não existe é considerado sucesso.
    async remove(spreadsheetId, recordId) {
      const meta = await request(`${base(spreadsheetId)}?fields=sheets.properties(sheetId,title)`);
      const sheet = meta.sheets.find((s) => s.properties.title === SHEET_NAMES.records);
      if (!sheet) throw new Error(`A aba "${SHEET_NAMES.records}" não foi encontrada na planilha.`);
      const row = await findRow(spreadsheetId, recordId);
      if (row === null) return;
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
    },
  };
}
