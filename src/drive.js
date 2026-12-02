// Criar e localizar a planilha do usuário (appProperties).
import {
  APP_ID, ARCHIVED_APP_ID, SCHEMA_VERSION, SHEET_LOCALE, SPREADSHEET_TITLE, STORAGE_KEY_SPREADSHEET, TIME_ZONE,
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

export function createDrive({ request, storage, now = () => new Date() }) {
  // O armazenamento local é só um atalho: falhas dele não impedem o uso.
  const remember = (id) => { try { storage.setItem(STORAGE_KEY_SPREADSHEET, id); } catch { /* atalho */ } };
  const recall = () => { try { return storage.getItem(STORAGE_KEY_SPREADSHEET); } catch { return null; } };
  const forget = (id) => { try { if (storage.getItem(STORAGE_KEY_SPREADSHEET) === id) storage.removeItem(STORAGE_KEY_SPREADSHEET); } catch { /* atalho */ } };

  const sheetsBase = (id) => `${SHEETS_API}/${encodeURIComponent(id)}`;
  const fileUrl = (id) => `${DRIVE}/${encodeURIComponent(id)}?fields=${FIELDS}`;

  async function findByShortcut() {
    const id = recall();
    if (!id) return null;
    try {
      const file = await request(fileUrl(id));
      return isOurs(file) ? file : null;
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }

  async function list(appValue) {
    const query = new URLSearchParams({
      q: `appProperties has { key='app' and value='${appValue}' } and mimeType='${SPREADSHEET_MIME}' and trashed=false`,
      orderBy: 'createdTime',
      fields: `files(${FIELDS},name,createdTime)`,
    });
    return (await request(`${DRIVE}?${query}`)).files;
  }

  async function search() {
    const files = await list(APP_ID);
    // Havendo mais de uma: a que o usuário escolheu por último ("preferred") e, sem escolha, a mais
    // antiga já completa. Assim todos os aparelhos escolhem a mesma.
    const complete = files.filter((f) => f.appProperties?.schemaVersion)
      .sort((a, b) => Number(b.appProperties.preferred ?? 0) - Number(a.appProperties.preferred ?? 0));
    return complete[0] ?? files[0] ?? null;
  }

  // Cria o que falta (abas, formatos, idioma); nunca apaga nada. Devolve os títulos que já existiam.
  async function ensureStructure(id) {
    const meta = await request(`${sheetsBase(id)}?fields=sheets.properties(sheetId,title)`);
    await request(`${sheetsBase(id)}:batchUpdate`, {
      method: 'POST',
      body: { requests: structureRequests(meta.sheets) },
    });
    return new Set(meta.sheets.map((s) => s.properties.title));
  }

  const writeValues = (id, data) => request(`${sheetsBase(id)}/values:batchUpdate`, {
    method: 'POST',
    body: { valueInputOption: 'RAW', data },
  });

  // Pode ser repetida com segurança se uma criação anterior parou no meio.
  async function initialize(id, presetId) {
    await ensureStructure(id);
    const rows = presetRows(presetId);
    // Só as abas de configuração são limpas; lançamentos nunca são apagados.
    await request(`${sheetsBase(id)}/values:batchClear`, {
      method: 'POST',
      body: { ranges: SHEETS.filter((s) => s.key !== 'records').map((s) => `'${s.title}'`) },
    });
    await writeValues(id, SHEETS.map((s) => ({ range: `'${s.title}'!A1`, values: [s.headers, ...rows[s.key]] })));

    // schemaVersion é gravada por último: sua presença indica planilha completa.
    return request(fileUrl(id), {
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
    // Devolve { missing: true, lost } se não há planilha ("lost": havia atalho, ou seja, ela sumiu);
    // ready: false se a criação ficou incompleta.
    async locate() {
      const hadShortcut = Boolean(recall());
      const file = (await findByShortcut()) ?? (await search());
      return file ? describe(file) : { missing: true, lost: hadShortcut };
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

    // Tira a planilha de uso sem apagá-la: renomeia, remarca e, se pedido, move para a lixeira.
    // Repetir é seguro.
    async archive(id, { trash = false } = {}) {
      const stamp = now().toLocaleDateString('pt-BR', { timeZone: TIME_ZONE });
      await request(fileUrl(id), {
        method: 'PATCH',
        body: {
          name: `${SPREADSHEET_TITLE} (arquivada em ${stamp})`,
          appProperties: { app: ARCHIVED_APP_ID },
          ...(trash && { trashed: true }),
        },
      });
      forget(id);
    },

    // Todas as planilhas completas do Pontual, para o usuário escolher qual usar.
    async listActive() {
      return (await list(APP_ID)).filter((f) => f.appProperties?.schemaVersion).map((f) => ({
        id: f.id, url: f.webViewLink, name: f.name, createdTime: f.createdTime,
      }));
    },

    // Passa a usar esta planilha neste e nos outros aparelhos (a escolha fica na própria planilha).
    async use(id) {
      await request(fileUrl(id), {
        method: 'PATCH',
        body: { appProperties: { preferred: String(now().getTime()) } },
      });
      remember(id);
    },

    // Desfaz o arquivamento: devolve o nome e a marca do Pontual à planilha.
    async restore(id) {
      await request(fileUrl(id), {
        method: 'PATCH',
        body: { name: SPREADSHEET_TITLE, appProperties: { app: APP_ID } },
      });
    },

    async listArchived() {
      return (await list(ARCHIVED_APP_ID)).map((f) => ({
        id: f.id, url: f.webViewLink, name: f.name, createdTime: f.createdTime,
      }));
    },

    // Recria só o que faltar (abas e cabeçalhos). Não limpa parâmetros nem lançamentos.
    async repair(id, presetId = 'generic') {
      const existing = await ensureStructure(id);
      const rows = presetRows(presetId);
      const added = SHEETS.filter((s) => !existing.has(s.title));
      const data = SHEETS.map((s) => ({ range: `'${s.title}'!A1`, values: [s.headers] }));
      for (const sheet of added.filter((s) => s.key !== 'records')) {
        data.find((d) => d.range === `'${sheet.title}'!A1`).values.push(...rows[sheet.key]);
      }
      await writeValues(id, data);
      return { added: added.map((s) => s.title) };
    },
  };
}
