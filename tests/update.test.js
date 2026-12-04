import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION } from '../src/config.js';
import { createUpdateWatch, isNewer, latestVersion, ownFiles, parseVersion, refreshFiles } from '../src/update.js';

const reply = (text, ok = true) => ({ ok, text: async () => text, arrayBuffer: async () => new ArrayBuffer(0) });
const config = (version) => `export const APP_VERSION = '${version}';`;

test('lê a versão do config.js de verdade', () => {
  assert.equal(parseVersion(readFileSync(new URL('../src/config.js', import.meta.url), 'utf8')), APP_VERSION);
});

test('pergunta a versão publicada sem usar o cache', async () => {
  const calls = [];
  const latest = await latestVersion(async (...args) => { calls.push(args); return reply(config('9.9.9')); });
  assert.equal(latest, '9.9.9');
  assert.deepEqual(calls, [['src/config.js', { cache: 'no-store' }]]);
});

test('sem rede, erro do servidor ou arquivo estranho: não sabe a versão', async () => {
  assert.equal(await latestVersion(async () => { throw new TypeError('offline'); }), null);
  assert.equal(await latestVersion(async () => reply(config('9.9.9'), false)), null);
  assert.equal(await latestVersion(async () => reply('<html></html>')), null);
});

test('qualquer versão publicada diferente é nova, inclusive sair do beta', () => {
  assert.equal(isNewer('0.1.0-beta.8', '0.1.0-beta.8'), false);
  assert.equal(isNewer('0.1.0-beta.8', null), false);
  assert.equal(isNewer('0.1.0-beta.8', '0.1.0-beta.9'), true);
  assert.equal(isNewer('0.1.0-beta.9', '0.1.0'), true);
});

test('avisa uma vez só e para de perguntar', async () => {
  let published = '1.0.0';
  let asked = 0;
  const found = [];
  const watch = createUpdateWatch({ running: '1.0.0', onUpdate: (v) => found.push(v), fetchFn: async () => { asked += 1; return reply(config(published)); } });
  await watch.check();
  published = '1.0.1';
  await Promise.all([watch.check(), watch.check()]);
  await watch.check();
  assert.deepEqual(found, ['1.0.1']);
  assert.equal(asked, 3);
});

test('só baixa de novo os arquivos do próprio app', () => {
  const base = 'https://exemplo.test/pontual/';
  const files = ownFiles([
    `${base}src/ui/main.js`, `${base}assets/css/app.css`, `${base}src/ui/main.js`,
    'https://accounts.google.com/gsi/client', 'https://sheets.googleapis.com/v4/spreadsheets/x', 'https://exemplo.test/outro/src/a.js',
  ], base);
  assert.deepEqual(files, [`${base}src/ui/main.js`, `${base}assets/css/app.css`, `${base}src/config.js`]);
});

test('baixa ignorando o cache e falha se algum arquivo não vier', async () => {
  const calls = [];
  await refreshFiles(['a', 'b'], async (...args) => { calls.push(args); return reply(''); });
  assert.deepEqual(calls, [['a', { cache: 'reload' }], ['b', { cache: 'reload' }]]);
  await assert.rejects(refreshFiles(['a'], async () => reply('', false)));
});
