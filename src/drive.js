// Criar e localizar a planilha do usuário (appProperties).
import {
  APP_ID, SCHEMA_VERSION, SHEET_LOCALE, SPREADSHEET_TITLE, STORAGE_KEY_SPREADSHEET, TIME_ZONE,
} from './config.js';
import { SHEETS } from './schema.js';
import { presetRows } from './presets.js';

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
const SPREADSHEET_MIME = 'application/vnd.google-apps.spreadsheet';
const FIELDS = 'id,mimeType,trashed,appProperties,webViewLink';

export class NewerSchemaError extends Error {
  constructor() {
    super('Sua planilha foi criada por uma versão mais nova do Pontual. Recarregue a página.');
    this.name = 'NewerSchemaError';
  }
}

const isOurs = (file) => file.mimeType === SPREADSHEET_MIME
  && !file.trashed && file.appProperties?.app === APP_ID;

function structureRequests(sheets) {
  const existing = new Map(sheets.map((s) => [s.properties.title, s.properties.sheetId]));
  const usedIds = new Set(existing.values());
  // Num arquivo recém-criado, a única aba padrão é reaproveitada.
  let reusable = sheets.length === 1 && !SHEETS.some((s) => existing.has(s.title))
    ? sheets[0].properties.sheetId : null;
  let nextId = 1;
  const requests = [{
    updateSpreadsheetProperties: {
      properties: { locale: SHEET_LOCALE, timeZone: TIME_ZONE },
      fields: 'locale,timeZone',
    },
  }];

  for (const sheet of SHEETS) {
    let sheetId = existing.get(sheet.title);
    if (sheetId === undefined) {
      const properties = { title: sheet.title, gridProperties: { frozenRowCount: 1 } };
      if (reusable !== null) {
        sheetId = reusable;
        reusable = null;
        requests.push({
          updateSheetProperties: {
            properties: { ...properties, sheetId },
            fields: 'title,gridProperties.frozenRowCount',
          },
        });
      } else {
        while (usedIds.has(nextId)) nextId += 1;
        sheetId = nextId;
        requests.push({ addSheet: { properties: { ...properties, sheetId } } });
      }
      usedIds.add(sheetId);
    }
    requests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true } } },
        fields: 'userEnteredFormat.textFormat.bold',
      },
    });
    for (const [column, numberFormat] of Object.entries(sheet.formats)) {
      const start = Number(column);
      requests.push({
        repeatCell: {
          range: { sheetId, startRowIndex: 1, startColumnIndex: start, endColumnIndex: start + 1 },
          cell: { userEnteredFormat: { numberFormat } },
          fields: 'userEnteredFormat.numberFormat',
        },
      });
    }
  }
  return requests;
}

export function createDrive({ request, storage }) {
  // O armazenamento local é só um atalho: falhas dele não impedem o uso.
  const remember = (id) => { try { storage.setItem(STORAGE_KEY_SPREADSHEET, id); } catch { /* atalho */ } };
  const recall = () => { try { return storage.getItem(STORAGE_KEY_SPREADSHEET); } catch { return null; } };

  async function findByShortcut() {
    const id = recall();
    if (!id) return null;
    try {
      const file = await request(`${DRIVE}/${encodeURIComponent(id)}?fields=${FIELDS}`);
      return isOurs(file) ? file : null;
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }

  async function search() {
    const query = new URLSearchParams({
      q: `appProperties has { key='app' and value='${APP_ID}' } and mimeType='${SPREADSHEET_MIME}' and trashed=false`,
      orderBy: 'createdTime',
      fields: `files(${FIELDS})`,
    });
    const { files } = await request(`${DRIVE}?${query}`);
    // Havendo mais de uma, a mais antiga já completa: todos os aparelhos escolhem a mesma.
    return files.find((f) => f.appProperties?.schemaVersion) ?? files[0] ?? null;
  }

  // Pode ser repetida com segurança se uma criação anterior parou no meio.
  async function initialize(id, presetId) {
    const base = `${SHEETS_API}/${encodeURIComponent(id)}`;
    const meta = await request(`${base}?fields=sheets.properties(sheetId,title)`);
    await request(`${base}:batchUpdate`, {
      method: 'POST',
      body: { requests: structureRequests(meta.sheets) },
    });

    const rows = presetRows(presetId);
    // Só as abas de configuração são limpas; lançamentos nunca são apagados.
    await request(`${base}/values:batchClear`, {
      method: 'POST',
      body: { ranges: SHEETS.filter((s) => s.key !== 'records').map((s) => `'${s.title}'`) },
    });
    await request(`${base}/values:batchUpdate`, {
      method: 'POST',
      body: {
        valueInputOption: 'RAW',
        data: SHEETS.map((s) => ({ range: `'${s.title}'!A1`, values: [s.headers, ...rows[s.key]] })),
      },
    });

    // schemaVersion é gravada por último: sua presença indica planilha completa.
    return request(`${DRIVE}/${encodeURIComponent(id)}?fields=${FIELDS}`, {
      method: 'PATCH',
      body: { appProperties: { schemaVersion: String(SCHEMA_VERSION) } },
    });
  }

  const describe = (file) => {
    const complete = Boolean(file.appProperties.schemaVersion);
    if (Number(file.appProperties.schemaVersion) > SCHEMA_VERSION) throw new NewerSchemaError();
    if (complete) remember(file.id);
    return { id: file.id, url: file.webViewLink, ready: complete };
  };

  return {
    // Devolve null se não há planilha; ready: false se a criação ficou incompleta.
    async locate() {
      const file = (await findByShortcut()) ?? (await search());
      return file ? describe(file) : null;
    },

    async create(presetId) {
      presetRows(presetId); // valida o perfil antes de criar qualquer arquivo
      // Procura de novo para não duplicar (outro aparelho ou tentativa anterior).
      let file = await search();
      if (file?.appProperties.schemaVersion) return describe(file);
      file ??= await request(`${DRIVE}?fields=${FIELDS}`, {
        method: 'POST',
        body: { name: SPREADSHEET_TITLE, mimeType: SPREADSHEET_MIME, appProperties: { app: APP_ID } },
      });
      return describe(await initialize(file.id, presetId));
    },
  };
}
