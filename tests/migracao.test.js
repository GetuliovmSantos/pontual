import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, NewerSchemaError, TabConflictError } from '../src/drive.js';
import { createSheets } from '../src/sheets.js';
import { SCHEMA_VERSION } from '../src/config.js';

const OLD_TABS = ['Lançamentos', 'Atividades', 'Parâmetros', 'Conversão de aula'];
const NEW_TABS = ['Relatórios', 'Folha', 'Turmas'];

// Planilha falsa com estado: guarda abas, cabeçalhos e a versão, como o Google guardaria.
function fakeGoogle({ version = '1', extraTabs = {}, failOnce } = {}) {
  const tabs = new Map(OLD_TABS.map((title) => [title, [`cabeçalho de ${title}`]]));
  Object.entries(extraTabs).forEach(([title, header]) => tabs.set(title, header));
  const file = {
    id: 'a', mimeType: 'application/vnd.google-apps.spreadsheet', webViewLink: 'link',
    appProperties: { app: 'pontual', schemaVersion: version },
  };
  const writes = [];
  let failing = failOnce;
  const request = async (url, { method = 'GET', body } = {}) => {
    const address = decodeURIComponent(url);
    if (method !== 'GET') {
      if (failing && address.includes(failing)) {
        failing = null;
        throw new Error('falha de rede');
      }
      writes.push({ url: address, method, body });
    }
    if (url.includes('/drive/v3/files?q=')) return { files: [structuredClone(file)] };
    if (method === 'PATCH') {
      Object.assign(file.appProperties, body.appProperties);
      return structuredClone(file);
    }
    if (address.includes('fields=sheets.properties')) {
      return { sheets: [...tabs.keys()].map((title, sheetId) => ({ properties: { sheetId, title } })) };
    }
    if (address.endsWith(':batchUpdate') && !address.includes('values:')) {
      body.requests.filter((r) => r.addSheet).forEach(({ addSheet }) => {
        const { title } = addSheet.properties;
        if (tabs.has(title)) throw new Error('aba duplicada');
        tabs.set(title, []);
      });
      return {};
    }
    if (address.endsWith('values:batchUpdate')) {
      body.data.forEach(({ range, values }) => tabs.set(/'(.+)'!/.exec(range)[1], values[0]));
      return {};
    }
    const header = /\/values\/'(.+)'!1:1$/.exec(address);
    if (header) return tabs.get(header[1]).length ? { values: [tabs.get(header[1])] } : {};
    return {};
  };
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  return { drive: createDrive({ request, storage }), tabs, file, writes };
}

test('planilha da versão 1 ganha as três abas novas sem tocar nas antigas', async () => {
  const google = fakeGoogle();
  assert.equal((await google.drive.locate()).ready, true);
  assert.deepEqual([...google.tabs.keys()], [...OLD_TABS, ...NEW_TABS]);
  OLD_TABS.forEach((title) => assert.deepEqual(google.tabs.get(title), [`cabeçalho de ${title}`]));
  assert.deepEqual(google.tabs.get('Turmas'), ['Atividade', 'Curso', 'Unidade curricular']);
  assert.equal(google.file.appProperties.schemaVersion, String(SCHEMA_VERSION));
  assert.equal(google.writes.at(-1).method, 'PATCH');
  assert.ok(!google.writes.some((w) => w.url.includes('batchClear') || w.method === 'DELETE'));
});

test('planilha já atualizada não é gravada de novo', async () => {
  const google = fakeGoogle();
  await google.drive.locate();
  const done = google.writes.length;
  await google.drive.locate();
  assert.equal(google.writes.length, done);
});

for (const step of ['/spreadsheets/a:batchUpdate', 'values:batchUpdate', '/drive/v3/files/a']) {
  test(`migração interrompida em ${step} é concluída na tentativa seguinte`, async () => {
    const google = fakeGoogle({ failOnce: step });
    await assert.rejects(google.drive.locate(), /falha de rede/);
    assert.equal(google.file.appProperties.schemaVersion, '1');
    await google.drive.locate();
    assert.deepEqual([...google.tabs.keys()], [...OLD_TABS, ...NEW_TABS]);
    assert.equal(google.file.appProperties.schemaVersion, String(SCHEMA_VERSION));
  });
}

test('aba da pessoa com o mesmo nome e outro conteúdo não é sobrescrita', async () => {
  const google = fakeGoogle({ extraTabs: { Folha: ['Minhas anotações'] } });
  await assert.rejects(google.drive.locate(), TabConflictError);
  assert.deepEqual(google.tabs.get('Folha'), ['Minhas anotações']);
  assert.equal(google.writes.length, 0);
});

test('app antigo diante de planilha mais nova pede para recarregar, sem gravar', async () => {
  const google = fakeGoogle({ version: String(SCHEMA_VERSION + 1) });
  await assert.rejects(google.drive.locate(), NewerSchemaError);
  assert.equal(google.writes.length, 0);
});

test('abas novas: leitura e gravação usam a largura de cada uma', async () => {
  const calls = [];
  const request = async (url, { method = 'GET', body } = {}) => {
    calls.push({ url: decodeURIComponent(url), method, body });
    if (url.includes('values:batchGet')) {
      return { valueRanges: [{}, {}, {}, {}, { values: [['empresa', 'Escola X'], ['']] }, { values: [['2026-11-03', '08:00', '12:00']] }, { values: [['Aula', 'Curso A', 'Unidade 1']] }] };
    }
    return {};
  };
  const sheets = createSheets({ request });
  const data = await sheets.load('x');
  assert.deepEqual(data.report, { empresa: 'Escola X' });
  assert.deepEqual(data.timesheet, [['2026-11-03', '08:00', '12:00', '', '']]);
  assert.deepEqual(data.classes, [{ activity: 'Aula', course: 'Curso A', unit: 'Unidade 1' }]);
  await sheets.updateConfig('x', 'timesheet', () => [['k', '1', '2', '3', '4']]);
  assert.match(calls.at(-1).url, /'Folha'!A2:E2\?/);
  assert.deepEqual(calls.at(-1).body.values, [['k', '1', '2', '3', '4']]);
  await sheets.updateConfig('x', 'report', () => [['empresa', 'Y']]);
  assert.match(calls.at(-1).url, /'Relatórios'!A2:B2\?/);
});
