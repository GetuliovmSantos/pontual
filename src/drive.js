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
// Cabeçalho da aba Turmas no schema 2 (v0.2.1).
const OLD_CLASSES_HEADER = 'Atividade|Curso|Unidade curricular';

export class NewerSchemaError extends Error {
  constructor() {
    super('Sua planilha foi criada por uma versão mais nova do Pontual. Recarregue a página.');
    this.name = 'NewerSchemaError';
  }
}

export class TabConflictError extends Error {
  constructor(title) {
    super(`A sua planilha já tem uma aba "${title}" com outro conteúdo. Renomeie essa aba no Google Planilhas e tente de novo.`);
    this.name = 'TabConflictError';
  }
}

const isOurs = (file) => file.mimeType === SPREADSHEET_MIME
  && !file.trashed && file.appProperties?.app === APP_ID;

// reuseBlank: num arquivo recém-criado, a única aba padrão é renomeada. No reparo, nunca se renomeia aba da pessoa.
function structureRequests(sheets, { reuseBlank = true } = {}) {
  const existing = new Map(sheets.map((s) => [s.properties.title, s.properties.sheetId]));
  const usedIds = new Set(existing.values());
  // Num arquivo recém-criado, a única aba padrão é reaproveitada.
  let reusable = reuseBlank && sheets.length === 1 && !SHEETS.some((s) => existing.has(s.title))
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

  const preference = (file) => Number(file.appProperties?.preferred ?? 0);
  // A escolha nova vence as anteriores, mesmo as gravadas por um aparelho com o relógio adiantado.
  const nextPreference = (files) => String(Math.max(now().getTime(), ...files.map((f) => preference(f) + 1)));

  // Qual usar entre as planilhas do Pontual: a escolhida por último ("preferred", vale em todos os aparelhos);
  // sem escolha, a do atalho deste navegador; senão, a mais antiga já completa.
  function pick(files, shortcutId) {
    const complete = files.filter((f) => f.appProperties?.schemaVersion);
    const chosen = complete.filter((f) => preference(f) > 0).sort((a, b) => preference(b) - preference(a))[0];
    return chosen ?? complete.find((f) => f.id === shortcutId) ?? complete[0] ?? files[0] ?? null;
  }

  async function search() {
    return pick(await list(APP_ID), recall());
  }

  // Cria o que falta (abas, formatos, idioma); nunca apaga nada. Devolve os títulos que já existiam.
  async function ensureStructure(id, options) {
    const meta = await request(`${sheetsBase(id)}?fields=sheets.properties(sheetId,title)`);
    await request(`${sheetsBase(id)}:batchUpdate`, {
      method: 'POST',
      body: { requests: structureRequests(meta.sheets, options) },
    });
    return new Set(meta.sheets.map((s) => s.properties.title));
  }

  const writeValues = (id, data) => request(`${sheetsBase(id)}/values:batchUpdate`, {
    method: 'POST',
    body: { valueInputOption: 'RAW', data },
  });

  // Pode ser repetida com segurança se uma criação anterior parou no meio.
  async function initialize(id, presetId, extraProperties = {}) {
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
      body: { appProperties: { schemaVersion: String(SCHEMA_VERSION), ...extraProperties } },
    });
  }

  const rowsOf = async (id, range) => ((await request(`${sheetsBase(id)}/values/${encodeURIComponent(range)}`)).values ?? [])
    .map((row) => row.map(String));
  const headerOf = async (id, title) => (await rowsOf(id, `'${title}'!1:1`))[0] ?? [];
  const filled = (row) => row.some((cell) => cell !== '');

  // Planilha de versão anterior: só acrescenta as abas novas e o cabeçalho delas; nada do que existe é alterado.
  // schemaVersion vem por último, então uma migração interrompida é refeita sem duplicar nada.
  async function migrate(id, from) {
    const news = SHEETS.filter((s) => (s.since ?? 1) > from);
    const meta = await request(`${sheetsBase(id)}?fields=sheets.properties(sheetId,title)`);
    const titles = new Set(meta.sheets.map((s) => s.properties.title));
    // Uma aba da pessoa com o mesmo nome não é aproveitada nem sobrescrita.
    for (const sheet of news.filter((s) => titles.has(s.title))) {
      // A aba inteira: a da pessoa pode ter a 1ª linha vazia e dados abaixo.
      const rows = await rowsOf(id, `'${sheet.title}'`);
      const header = (rows[0] ?? []).join('|');
      // O cabeçalho antigo de Turmas é nosso (migração interrompida na v0.2.1): o A1 é regravado abaixo.
      const ours = header === sheet.headers.join('|') || (sheet.key === 'classes' && header === OLD_CLASSES_HEADER);
      if (rows.some(filled) && !ours) throw new TabConflictError(sheet.title);
    }
    const used = new Set(meta.sheets.map((s) => s.properties.sheetId));
    let nextId = 1;
    const requests = news.filter((s) => !titles.has(s.title)).flatMap((sheet) => {
      while (used.has(nextId)) nextId += 1;
      used.add(nextId);
      return [
        { addSheet: { properties: { sheetId: nextId, title: sheet.title, gridProperties: { frozenRowCount: 1 } } } },
        {
          repeatCell: {
            range: { sheetId: nextId, startRowIndex: 0, endRowIndex: 1 },
            cell: { userEnteredFormat: { textFormat: { bold: true } } },
            fields: 'userEnteredFormat.textFormat.bold',
          },
        },
      ];
    });
    if (requests.length > 0) await request(`${sheetsBase(id)}:batchUpdate`, { method: 'POST', body: { requests } });
    const data = news.map((s) => ({ range: `'${s.title}'!A1`, values: [s.headers] }));
    // Schema 3: a aba Turmas (já existente) ganhou a coluna "ID da turma". Só o cabeçalho muda; as linhas ficam como estão.
    const classes = SHEETS.find((s) => s.key === 'classes');
    if (from >= 2 && from < 3 && titles.has(classes.title)) {
      const header = await headerOf(id, classes.title);
      if (header.join('|') === OLD_CLASSES_HEADER) data.push({ range: `'${classes.title}'!A1`, values: [classes.headers] });
      else if (filled(header) && !header[3]) data.push({ range: `'${classes.title}'!D1`, values: [[classes.headers[3]]] });
    }
    if (data.length > 0) await writeValues(id, data);
    await request(fileUrl(id), { method: 'PATCH', body: { appProperties: { schemaVersion: String(SCHEMA_VERSION) } } });
  }

  // Abre a planilha achada, atualizando antes a estrutura se ela for de uma versão anterior.
  async function openFile(file) {
    const version = Number(file.appProperties?.schemaVersion ?? 0);
    if (version === 0 || version >= SCHEMA_VERSION) return describe(file);
    await migrate(file.id, version);
    return describe({ ...file, appProperties: { ...file.appProperties, schemaVersion: String(SCHEMA_VERSION) } });
  }

  const describe = (file) => {
    const complete = Boolean(file.appProperties.schemaVersion);
    if (Number(file.appProperties.schemaVersion) > SCHEMA_VERSION) throw new NewerSchemaError();
    if (complete) remember(file.id);
    return { id: file.id, url: file.webViewLink, ready: complete };
  };

  return {
    // Há atalho neste navegador? Usado para receber quem volta.
    hasShortcut: () => Boolean(recall()),
    forgetShortcut() {
      try { storage.removeItem(STORAGE_KEY_SPREADSHEET); } catch { /* atalho */ }
    },

    // Devolve { missing: true, lost } se não há planilha ("lost": havia atalho, ou seja, ela sumiu);
    // ready: false se a criação ficou incompleta.
    async locate() {
      const shortcutId = recall();
      const files = await list(APP_ID);
      // A busca do Drive pode demorar a mostrar um arquivo recém-criado: o atalho é consultado à parte.
      if (shortcutId && !files.some((f) => f.id === shortcutId)) {
        const direct = await findByShortcut();
        if (direct) files.push(direct);
      }
      const file = pick(files, shortcutId);
      return file ? openFile(file) : { missing: true, lost: Boolean(shortcutId) };
    },

    // forceNew ("Começar de novo"): nunca reaproveita uma planilha completa; a nova passa a ser a escolhida.
    async create(presetId, { forceNew = false } = {}) {
      presetRows(presetId); // valida o perfil antes de criar qualquer arquivo
      // Procura antes para não duplicar (outro aparelho ou tentativa anterior que parou no meio).
      const existing = forceNew ? await list(APP_ID) : [];
      let file = forceNew
        ? existing.find((f) => !f.appProperties?.schemaVersion) ?? null
        : await search();
      if (!forceNew && file?.appProperties.schemaVersion) return openFile(file);
      file ??= await request(`${DRIVE}?fields=${FIELDS}`, {
        method: 'POST',
        body: { name: SPREADSHEET_TITLE, mimeType: SPREADSHEET_MIME, appProperties: { app: APP_ID } },
      });
      return describe(await initialize(file.id, presetId, forceNew ? { preferred: nextPreference(existing) } : {}));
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
      const preferred = nextPreference(await list(APP_ID));
      await request(fileUrl(id), { method: 'PATCH', body: { appProperties: { preferred } } });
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

    // Recria só o que faltar: abas ausentes ou sem nada (cabeçalho e, nas de configuração, os valores iniciais) e
    // cabeçalhos apagados. Não sobrescreve o que existe nem renomeia abas da pessoa.
    async repair(id) {
      const existing = await ensureStructure(id, { reuseBlank: false });
      const contents = new Map();
      for (const sheet of SHEETS.filter((s) => existing.has(s.title))) contents.set(sheet.key, await rowsOf(id, `'${sheet.title}'`));
      // Modelo de docente só se a própria planilha mostrar isso; na dúvida vale o simples, que nunca acrescenta horas.
      const stored = (key) => (contents.get(key) ?? []).slice(1);
      const teaching = stored('conversion').some(filled) || stored('params').some(([, key, value]) =>
        ['planejamentopercentual', 'noiteminutoshoraaula'].includes(String(key ?? '').trim().toLowerCase()) && Number(value) > 0);
      const rows = presetRows(teaching ? 'senai' : 'generic');
      const added = SHEETS.filter((s) => !existing.has(s.title));
      const whole = (s) => ({ range: `'${s.title}'!A1`, values: [s.headers, ...(s.key === 'records' ? [] : rows[s.key])] });
      const data = added.map(whole);
      for (const sheet of SHEETS.filter((s) => existing.has(s.title))) {
        const content = contents.get(sheet.key);
        // Sem nada: sobrou de um reparo que parou entre criar a aba e gravar.
        if (!content.some(filled)) data.push(whole(sheet));
        else if (!filled(content[0])) data.push({ range: `'${sheet.title}'!A1`, values: [sheet.headers] });
      }
      if (data.length > 0) await writeValues(id, data);
      return { added: added.map((s) => s.title) };
    },
  };
}
