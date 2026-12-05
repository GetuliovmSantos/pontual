// Escolha da planilha, "Começar de novo" e reparo.
import { SCHEMA_VERSION } from '../src/config.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDrive } from '../src/drive.js';

const MIME = 'application/vnd.google-apps.spreadsheet';
const file = (id, props = {}, complete = true) => ({
  id, mimeType: MIME, webViewLink: `link-${id}`,
  appProperties: { app: 'pontual', ...(complete && { schemaVersion: String(SCHEMA_VERSION) }), ...props },
});

function setup({ files = [], hidden = [], stored, sheets, headers = {} } = {}) {
  const calls = [];
  const memory = new Map(stored ? [['pontual.spreadsheetId', stored]] : []);
  const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) };
  const request = async (url, { method = 'GET', body } = {}) => {
    calls.push({ url: decodeURIComponent(url), method, body });
    if (url.includes('/drive/v3/files?q=')) return { files: [...files] };
    if (method === 'GET' && url.includes('/drive/v3/files/')) {
      const found = [...files, ...hidden].find((f) => url.includes(`/files/${f.id}?`));
      if (!found) throw Object.assign(new Error('não achado'), { status: 404 });
      return found;
    }
    if (method === 'POST' && url.includes('/drive/v3/files?')) return file('nova', {}, false);
    if (method === 'PATCH') return file('nova', body.appProperties);
    if (url.includes('?fields=sheets.properties')) return { sheets: sheets ?? [{ properties: { sheetId: 0, title: 'Página1' } }] };
    const header = /values\/'(.+?)'!1%3A1|values\/'(.+?)'!1:1/.exec(decodeURIComponent(url));
    if (header) { const row = headers[header[1] ?? header[2]]; return row ? { values: [row] } : {}; }
    return {};
  };
  const drive = createDrive({ request, storage, now: () => new Date('2026-12-03T12:00:00Z') });
  return { drive, calls, memory };
}

test('a planilha escolhida em outro aparelho vence o atalho deste navegador', async () => {
  const { drive, memory } = setup({ files: [file('a'), file('b', { preferred: '10' })], stored: 'a' });
  assert.equal((await drive.locate()).id, 'b');
  assert.equal(memory.get('pontual.spreadsheetId'), 'b');
});

test('sem escolha, continua valendo o atalho deste navegador', async () => {
  assert.equal((await setup({ files: [file('a'), file('b')], stored: 'b' }).drive.locate()).id, 'b');
});

test('arquivo recém-criado que a busca ainda não mostra é achado pelo atalho', async () => {
  assert.equal((await setup({ hidden: [file('novo')], stored: 'novo' }).drive.locate()).id, 'novo');
});

test('começar de novo cria outra mesmo havendo planilha completa, e a nova fica como escolhida', async () => {
  const { drive, calls } = setup({ files: [file('antiga-ativa')] });
  assert.equal((await drive.create('generic', { forceNew: true })).id, 'nova');
  assert.ok(calls.some((c) => c.method === 'POST' && c.url.includes('/drive/v3/files?')));
  assert.equal(calls.find((c) => c.method === 'PATCH').body.appProperties.preferred, String(Date.parse('2026-12-03T12:00:00Z')));
});

test('repetir o começar de novo que parou no meio retoma o mesmo arquivo, sem criar outro', async () => {
  const { drive, calls } = setup({ files: [file('completa'), file('meio', {}, false)] });
  await drive.create('generic', { forceNew: true });
  assert.ok(!calls.some((c) => c.method === 'POST' && c.url.includes('/drive/v3/files?')));
  assert.ok(calls.some((c) => c.method === 'PATCH' && c.url.includes('/files/meio?')));
});

test('reparo não sobrescreve cabeçalho existente nem renomeia a única aba da pessoa', async () => {
  const { drive, calls } = setup({
    sheets: [{ properties: { sheetId: 5, title: 'Lançamentos' } }], headers: { 'Lançamentos': ['Meu cabeçalho'] },
  });
  const { added } = await drive.repair('x');
  assert.deepEqual(added, ['Atividades', 'Parâmetros', 'Conversão de aula', 'Relatórios', 'Folha', 'Turmas']);
  const requests = calls.find((c) => c.url.endsWith(':batchUpdate') && c.body.requests).body.requests;
  assert.ok(!requests.some((r) => r.updateSheetProperties));
  const written = calls.find((c) => c.url.endsWith('values:batchUpdate')).body.data.map((d) => d.range);
  assert.ok(!written.some((range) => range.startsWith("'Lançamentos'")));
});

test('reparo devolve o cabeçalho apagado de uma aba que existe', async () => {
  const titles = ['Lançamentos', 'Atividades', 'Parâmetros', 'Conversão de aula', 'Relatórios', 'Folha', 'Turmas'];
  const { drive, calls } = setup({
    sheets: titles.map((title, sheetId) => ({ properties: { sheetId, title } })),
    headers: { 'Lançamentos': ['ID'], Atividades: ['Nome'], 'Parâmetros': ['Vigência'], 'Relatórios': ['Chave'], Folha: ['Chave'], Turmas: ['Atividade'] },
  });
  await drive.repair('x');
  const data = calls.find((c) => c.url.endsWith('values:batchUpdate')).body.data;
  assert.deepEqual(data.map((d) => d.range), ["'Conversão de aula'!A1"]);
});
