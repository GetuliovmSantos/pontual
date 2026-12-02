import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedAppFiles, checkVersion } from '../scripts/check-version.mjs';

const config = (version) => `export const APP_NAME = 'x';\nexport const APP_VERSION = '${version}';\n`;

test('só arquivos que o usuário recebe exigem versão nova', () => {
  const app = ['src/ui/month.js', 'assets/css/app.css', 'index.html', 'privacy.html'];
  assert.deepEqual(changedAppFiles(app), app);
  const other = ['tests/a.test.js', 'README.md', 'CHANGELOG.md', '.github/workflows/ci.yml', 'scripts/check-version.mjs'];
  assert.deepEqual(changedAppFiles(other), []);
});

test('mudança só em docs, testes ou CI não pede versão nova', () => {
  const r = checkVersion({ changedFiles: ['README.md', 'tests/x.test.js'], baseConfig: config('0.1.0-beta.1'), currentConfig: config('0.1.0-beta.1') });
  assert.equal(r.ok, true);
});

test('mudança no app sem subir a versão falha e diz o que fazer', () => {
  const r = checkVersion({ changedFiles: ['src/ui/month.js'], baseConfig: config('0.1.0-beta.1'), currentConfig: config('0.1.0-beta.1') });
  assert.equal(r.ok, false);
  assert.match(r.message, /continua 0\.1\.0-beta\.1/);
  assert.match(r.message, /APP_UPDATED/);
});

test('mudança no app com a versão nova passa', () => {
  const r = checkVersion({ changedFiles: ['src/ui/month.js'], baseConfig: config('0.1.0-beta.1'), currentConfig: config('0.1.0-beta.2') });
  assert.deepEqual([r.ok, r.message], [true, 'Versão atualizada: 0.1.0-beta.1 para 0.1.0-beta.2.']);
});

test('sem APP_VERSION no arquivo atual falha', () => {
  assert.equal(checkVersion({ changedFiles: ['src/a.js'], baseConfig: config('1.0.0'), currentConfig: 'nada' }).ok, false);
});
