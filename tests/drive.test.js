import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, NewerSchemaError } from '../src/drive.js';

const file = (id, schemaVersion) => ({
  id,
  mimeType: 'application/vnd.google-apps.spreadsheet',
  webViewLink: `link-${id}`,
  appProperties: { app: 'pontual', ...(schemaVersion && { schemaVersion }) },
});

// Imita as respostas do Drive e do Sheets.
function setup({ files = [], stored, failAt } = {}) {
  const calls = [];
  const memory = new Map(stored ? [['pontual.spreadsheetId', stored]] : []);
  const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  const request = async (url, { method = 'GET', body } = {}) => {
    calls.push({ url, method, body });
    if (failAt && url.includes(failAt)) throw Object.assign(new Error('falha'), { status: 500 });
    if (url.includes('/drive/v3/files?q=')) return { files };
    if (method === 'GET' && url.includes('/drive/v3/files/')) {
      const found = files.find((f) => url.includes(`/files/${f.id}?`));
      if (!found) throw Object.assign(new Error('não achado'), { status: 404 });
      return found;
    }
    if (method === 'POST' && url.includes('/drive/v3/files?')) return file('novo');
    if (method === 'PATCH') return file('novo', '1');
    if (url.includes('?fields=sheets.properties')) {
      return { sheets: [{ properties: { sheetId: 0, title: 'Página1' } }] };
    }
    return {};
  };
  return { drive: createDrive({ request, storage }), calls, memory };
}

test('sem planilha, locate devolve null', async () => {
  assert.equal(await setup().drive.locate(), null);
});

test('acha a planilha pela busca e guarda o atalho', async () => {
  const { drive, memory } = setup({ files: [file('a', '1')] });
  assert.deepEqual(await drive.locate(), { id: 'a', url: 'link-a', ready: true });
  assert.equal(memory.get('pontual.spreadsheetId'), 'a');
});

test('atalho inválido cai na busca', async () => {
  const { drive } = setup({ files: [file('a', '1')], stored: 'apagada' });
  assert.equal((await drive.locate()).id, 'a');
});

test('create não duplica planilha existente', async () => {
  const { drive, calls } = setup({ files: [file('a', '1')] });
  assert.equal((await drive.create('senai')).id, 'a');
  assert.ok(calls.every((c) => c.method === 'GET'));
});

test('create marca o arquivo, monta as abas e grava schemaVersion por último', async () => {
  const { drive, calls } = setup();
  assert.equal((await drive.create('senai')).ready, true);
  const created = calls.find((c) => c.method === 'POST');
  assert.deepEqual(created.body.appProperties, { app: 'pontual' });
  const values = calls.find((c) => c.url.endsWith('values:batchUpdate')).body;
  assert.equal(values.data.length, 4);
  assert.deepEqual(calls.at(-1).body, { appProperties: { schemaVersion: '1' } });
});

test('criação incompleta é retomada no mesmo arquivo', async () => {
  const { drive, calls } = setup({ files: [file('meio')] });
  assert.equal((await drive.locate()).ready, false);
  await drive.create('generic');
  const created = calls.filter((c) => c.method === 'POST' && c.url.includes('/drive/v3/files?'));
  assert.equal(created.length, 0);
});

test('falha na montagem não marca a planilha como completa', async () => {
  const { drive, calls, memory } = setup({ failAt: 'values:batchUpdate' });
  await assert.rejects(drive.create('senai'));
  assert.ok(!calls.some((c) => c.method === 'PATCH'));
  assert.equal(memory.size, 0);
});

test('planilha de versão mais nova é recusada', async () => {
  await assert.rejects(setup({ files: [file('a', '2')] }).drive.locate(), NewerSchemaError);
});

test('perfil desconhecido não cria arquivo', async () => {
  const { drive, calls } = setup();
  await assert.rejects(drive.create('toString'));
  assert.equal(calls.length, 0);
});
