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

function setup({ files = [], hidden = [], stored, sheets, headers = {}, rows = {}, failOnce } = {}) {
  let failing = failOnce;
  const calls = [];
  const memory = new Map(stored ? [['pontual.spreadsheetId', stored]] : []);
  const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) };
  const request = async (url, { method = 'GET', body } = {}) => {
    calls.push({ url: decodeURIComponent(url), method, body });
    if (failing && url.includes(failing)) {
      failing = null;
      throw new Error('falha de rede');
    }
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
    const whole = /values\/'([^!']+)'$/.exec(decodeURIComponent(url));
    if (whole) {
      const all = rows[whole[1]] ?? (headers[whole[1]] ? [headers[whole[1]]] : []);
      return all.length ? { values: all } : {};
    }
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

const TITLES = ['Lançamentos', 'Atividades', 'Parâmetros', 'Conversão de aula', 'Relatórios', 'Folha', 'Turmas'];
const allSheets = TITLES.map((title, sheetId) => ({ properties: { sheetId, title } }));
const written = (calls) => calls.filter((c) => c.url.endsWith('values:batchUpdate')).at(-1).body.data;

test('reparo repetido depois de falhar ao gravar preenche as abas que ficaram sem nada', async () => {
  // Na segunda tentativa a aba já existe (a primeira a criou), mas continua vazia.
  const { drive, calls } = setup({ sheets: allSheets, failOnce: 'values:batchUpdate' });
  await assert.rejects(drive.repair('x'), /falha de rede/);
  await drive.repair('x');
  const params = written(calls).find((d) => d.range === "'Parâmetros'!A1");
  assert.equal(params.values.length, 8);
  assert.equal(written(calls).find((d) => d.range === "'Lançamentos'!A1").values.length, 1);
});

test('reparo de aba com dados e sem cabeçalho devolve só o cabeçalho', async () => {
  const { drive, calls } = setup({ sheets: allSheets, rows: { 'Parâmetros': [[], [], [36526, 'valorHora', 30]] } });
  await drive.repair('x', 'senai');
  assert.equal(written(calls).find((d) => d.range === "'Parâmetros'!A1").values.length, 1);
});

test('"Usar esta" vence a escolha gravada por um aparelho com o relógio adiantado', async () => {
  const ahead = Date.parse('2026-12-03T14:00:00Z');
  const { drive, calls } = setup({ files: [file('a', { preferred: String(ahead) }), file('b')] });
  await drive.use('b');
  assert.equal(calls.find((c) => c.method === 'PATCH').body.appProperties.preferred, String(ahead + 1));
});

test('começar de novo também vence a escolha de um relógio adiantado', async () => {
  const ahead = Date.parse('2026-12-03T14:00:00Z');
  const { drive, calls } = setup({ files: [file('a', { preferred: String(ahead) })] });
  await drive.create('generic', { forceNew: true });
  assert.equal(calls.find((c) => c.method === 'PATCH').body.appProperties.preferred, String(ahead + 1));
});

test('reparo decide o modelo pelo que a planilha guarda, não pelo tipo das atividades', async () => {
  const without = (title) => TITLES.filter((name) => name !== title).map((name, sheetId) => ({ properties: { sheetId, title: name } }));
  // Planilha simples com atividade de sala e conversão apagada: não entra a tabela de docente.
  const plain = setup({ sheets: without('Conversão de aula'), rows: { Atividades: [['Nome'], ['Aula', 'Sala', 'Sim']] } });
  await plain.drive.repair('x');
  assert.equal(written(plain.calls).find((d) => d.range === "'Conversão de aula'!A1").values.length, 1);
  // Docente com Parâmetros apagada e conversão intacta: voltam os parâmetros de docente.
  const teacher = setup({ sheets: without('Parâmetros'), rows: { 'Conversão de aula': [['Vigência'], [36526, 320, 360]] } });
  await teacher.drive.repair('x');
  const params = written(teacher.calls).find((d) => d.range === "'Parâmetros'!A1").values;
  assert.equal(params.find((row) => row[1] === 'planejamentoPercentual')[2], 0.1);
});
