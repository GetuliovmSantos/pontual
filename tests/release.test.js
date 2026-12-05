import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION } from '../src/config.js';

// Trava contra esquecer de atualizar a versão: ver "Versões e releases" no CONTRIBUTING.md.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const changelog = read('CHANGELOG.md');
const pkg = JSON.parse(read('package.json'));

test('APP_VERSION e a versão do package.json são iguais', () => {
  assert.equal(pkg.version, APP_VERSION);
});

test('a versão mais recente do CHANGELOG não passa da APP_VERSION e, se já lançada, é igual a ela', () => {
  const released = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map((m) => m[1]);
  assert.ok(changelog.includes('## [Não lançado]'), 'falta a seção [Não lançado]');
  if (released.length === 0) return;
  const [base, beta] = APP_VERSION.split('-');
  if (!beta) assert.equal(released[0], APP_VERSION, 'atualize APP_VERSION e o package.json ao lançar');
  // Entre releases, a beta é sempre de uma versão acima da última lançada.
  else assert.ok(base.localeCompare(released[0], undefined, { numeric: true }) > 0, `${APP_VERSION} não vem depois de ${released[0]}`);
});
