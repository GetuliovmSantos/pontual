import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../.github/workflows/', import.meta.url);
const workflows = readdirSync(dir).filter((name) => /\.ya?ml$/.test(name)).map((name) => [name, readFileSync(new URL(name, dir), 'utf8')]);

test('toda action do GitHub está fixada por SHA (o Dependabot atualiza)', () => {
  for (const [name, text] of workflows) {
    for (const [, ref] of text.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm)) {
      assert.match(ref, /@[0-9a-f]{40}$/, `${name}: ${ref} precisa de SHA completo`);
    }
  }
});

test('os workflows têm permissão mínima e não guardam credencial no checkout', () => {
  for (const [name, text] of workflows) {
    assert.match(text, /^permissions:\s*\n\s+contents: read/m, `${name}: falta "permissions: contents: read"`);
    const checkouts = [...text.matchAll(/actions\/checkout@[0-9a-f]{40}[^\n]*\n((?:\s{8,}.*\n)*)/g)];
    assert.ok(checkouts.length > 0, `${name}: sem checkout`);
    for (const [, block] of checkouts) assert.match(block, /persist-credentials: false/, `${name}: checkout sem persist-credentials: false`);
  }
});

test('o CI não usa segredo nenhum', () => {
  for (const [name, text] of workflows) assert.ok(!/\$\{\{\s*secrets\./.test(text), `${name} usa secrets`);
});

test('todo workflow tem limite de tempo e controle de execuções simultâneas', () => {
  for (const [name, text] of workflows) {
    assert.match(text, /^concurrency:\s*\n\s+group: \S/m, `${name}: falta "concurrency"`);
    const jobs = [...text.matchAll(/^\s+runs-on:/gm)].length;
    assert.equal([...text.matchAll(/^\s+timeout-minutes: \d+/gm)].length, jobs, `${name}: cada job precisa de "timeout-minutes"`);
  }
});

test('o deploy confere a versão publicada', () => {
  const deploy = workflows.find(([name]) => name === 'deploy.yml')[1];
  assert.match(deploy, /APP_VERSION/);
  assert.match(deploy, /page_url/);
});
