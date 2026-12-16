import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, NewerSchemaError } from '../src/drive.js';
import { SCHEMA_VERSION } from '../src/config.js';

const CURRENT = String(SCHEMA_VERSION);

const file = (id, schemaVersion) => ({
  id,
  mimeType: 'application/vnd.google-apps.spreadsheet',
  webViewLink: `link-${id}`,
  appProperties: { app: 'pontual', ...(schemaVersion && { schemaVersion }) },
});

// Imita as respostas do Drive e do Sheets.
function setup({ files = [], stored, failAt, sheets } = {}) {
  const calls = [];
  const memory = new Map(stored ? [['pontual.spreadsheetId', stored]] : []);
  const storage = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k),
  };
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
    if (method === 'PATCH') return file('novo', CURRENT);
    if (url.includes('?fields=sheets.properties')) {
      return { sheets: sheets ?? [{ properties: { sheetId: 0, title: 'Página1' } }] };
    }
    return {};
  };
  const now = () => new Date('2026-12-02T15:00:00Z');
  return { drive: createDrive({ request, storage, now }), calls, memory };
}

test('sem planilha, locate avisa que não há; com atalho antigo, que ela sumiu', async () => {
  assert.deepEqual(await setup().drive.locate(), { missing: true, lost: false });
  assert.deepEqual(await setup({ stored: 'apagada' }).drive.locate(), { missing: true, lost: true });
});

test('acha a planilha pela busca e guarda o atalho', async () => {
  const { drive, memory } = setup({ files: [file('a', CURRENT)] });
  assert.deepEqual(await drive.locate(), { id: 'a', url: 'link-a', ready: true });
  assert.equal(memory.get('pontual.spreadsheetId'), 'a');
});

test('atalho inválido cai na busca', async () => {
  const { drive } = setup({ files: [file('a', CURRENT)], stored: 'apagada' });
  assert.equal((await drive.locate()).id, 'a');
});

test('create não duplica planilha existente', async () => {
  const { drive, calls } = setup({ files: [file('a', CURRENT)] });
  assert.equal((await drive.create('senai')).id, 'a');
  assert.ok(calls.every((c) => c.method === 'GET'));
});

test('create marca o arquivo, monta as abas e grava schemaVersion por último', async () => {
  const { drive, calls } = setup();
  assert.equal((await drive.create('senai')).ready, true);
  const created = calls.find((c) => c.method === 'POST');
  assert.deepEqual(created.body.appProperties, { app: 'pontual' });
  const values = calls.find((c) => c.url.endsWith('values:batchUpdate')).body;
  assert.equal(values.data.length, 7);
  assert.deepEqual(calls.at(-1).body, { appProperties: { schemaVersion: CURRENT } });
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
  await assert.rejects(setup({ files: [file('a', '99')] }).drive.locate(), NewerSchemaError);
});

test('perfil desconhecido não cria arquivo', async () => {
  const { drive, calls } = setup();
  await assert.rejects(drive.create('toString'));
  assert.equal(calls.length, 0);
});

test('arquivar renomeia, remarca, esquece o atalho e não apaga nada', async () => {
  const { drive, calls, memory } = setup({ files: [file('a', CURRENT)], stored: 'a' });
  await drive.archive('a');
  const patch = calls.find((c) => c.method === 'PATCH');
  assert.equal(patch.body.appProperties.app, 'pontual-arquivada');
  assert.match(patch.body.name, /\(arquivada em 02\/12\/2026\)$/);
  assert.equal(patch.body.trashed, undefined);
  assert.equal(memory.size, 0);
  assert.ok(!calls.some((c) => c.method === 'DELETE'));
});

test('arquivar com lixeira pede trashed e depois uma nova criação não reaproveita a arquivada', async () => {
  const { drive, calls } = setup();
  await drive.archive('a', { trash: true });
  assert.equal(calls.find((c) => c.method === 'PATCH').body.trashed, true);
  await drive.create('generic');
  assert.ok(calls.some((c) => c.method === 'POST' && c.url.includes('/drive/v3/files?')));
});

test('lista as planilhas arquivadas', async () => {
  const { drive, calls } = setup({ files: [{ ...file('z', CURRENT), name: 'antiga', createdTime: '2026-01-01T00:00:00Z' }] });
  assert.deepEqual(await drive.listArchived(), [{ id: 'z', url: 'link-z', name: 'antiga', createdTime: '2026-01-01T00:00:00Z' }]);
  assert.match(decodeURIComponent(calls[0].url), /pontual-arquivada/);
});

test('reparar recria só a aba que falta, sem limpar dados', async () => {
  const titles = ['Lançamentos', 'Parâmetros', 'Conversão de aula'];
  const sheets = titles.map((title, sheetId) => ({ properties: { sheetId, title } }));
  const { drive, calls } = setup({ sheets });
  assert.deepEqual(await drive.repair('a'), { added: ['Atividades', 'Relatórios', 'Folha', 'Turmas'] });
  assert.ok(!calls.some((c) => c.url.includes('batchClear')));
  const batch = calls.find((c) => c.url.endsWith('values:batchUpdate')).body.data;
  assert.equal(batch.find((d) => d.range.includes('Atividades')).values.length, 2); // cabeçalho + 1 atividade: nada na planilha indica docente
  assert.equal(batch.find((d) => d.range.includes('Parâmetros')).values.length, 8); // existia sem nada: volta o modelo
  assert.ok(!calls.some((c) => c.method === 'PATCH'));
});

test('com várias planilhas, vale a escolhida por último; sem escolha, a mais antiga completa', async () => {
  const withPref = (id, preferred) => ({ ...file(id, CURRENT), appProperties: { app: 'pontual', schemaVersion: CURRENT, ...(preferred && { preferred }) } });
  assert.equal((await setup({ files: [file('a', CURRENT), file('b', CURRENT)] }).drive.locate()).id, 'a');
  assert.equal((await setup({ files: [withPref('a'), withPref('b', '200'), withPref('c', '100')] }).drive.locate()).id, 'b');
});

test('use marca a planilha como escolhida e guarda o atalho', async () => {
  const { drive, calls, memory } = setup();
  await drive.use('b');
  const patch = calls.find((c) => c.method === 'PATCH');
  assert.equal(patch.body.appProperties.preferred, String(new Date('2026-12-02T15:00:00Z').getTime()));
  assert.equal(memory.get('pontual.spreadsheetId'), 'b');
});

test('listActive devolve só as completas', async () => {
  const { drive } = setup({ files: [{ ...file('a', CURRENT), name: 'A' }, file('meio')] });
  assert.deepEqual((await drive.listActive()).map((f) => f.id), ['a']);
});

test('restore devolve o nome e a marca do Pontual', async () => {
  const { drive, calls } = setup();
  await drive.restore('z');
  const patch = calls.find((c) => c.method === 'PATCH');
  assert.deepEqual([patch.body.appProperties.app, patch.body.name], ['pontual', 'Pontual — Registro de Horas']);
});
