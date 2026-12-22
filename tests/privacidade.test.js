// A política de privacidade precisa citar o que a planilha guarda: aba nova no schema pede texto novo aqui.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { OAUTH_SCOPE } from '../src/config.js';
import { SHEETS } from '../src/schema.js';

const page = readFileSync(new URL('../privacy.html', import.meta.url), 'utf8');
// Uma expressão por aba da planilha (schema.js).
const promised = {
  records: /turnos: data/,
  activities: /atividades/,
  params: /parâmetros/,
  conversion: /conversão de aula/,
  report: /dados do cabeçalho/,
  timesheet: /ajustes da folha/,
  classes: /turmas \(curso/,
};

test('a página de privacidade cita cada aba que o app grava', () => {
  for (const { key, title } of SHEETS) {
    assert.ok(promised[key], `aba nova sem texto de privacidade: ${title}`);
    assert.match(page, promised[key], title);
  }
});

test('a permissão citada na página é a que o app pede', () => {
  const cited = new Set([...page.matchAll(/<code>([^<]+)<\/code>/g)].map((m) => m[1]));
  assert.deepEqual([...cited], [OAUTH_SCOPE.split('/auth/')[1]]);
});

// Uma expressão por chave guardada no navegador.
const stored = {
  'pontual.spreadsheetId': /Identificador da planilha/,
  'pontual.theme': /Tema \(claro, escuro ou automático\)/,
  'pontual.logo': /Logo da folha de frequência/,
};

test('a página de privacidade cita cada coisa guardada no navegador', () => {
  const src = new URL('../src/', import.meta.url);
  const code = readdirSync(src, { recursive: true }).filter((name) => name.endsWith('.js'))
    .map((name) => readFileSync(new URL(name.replaceAll('\\', '/'), src), 'utf8')).join('\n');
  const keys = new Set([...code.matchAll(/['"`](pontual\.[\w.-]+)['"`]/g)].map((m) => m[1]));
  assert.deepEqual([...keys].sort(), Object.keys(stored).sort(), 'chave nova no navegador pede texto na política');
  for (const [key, text] of Object.entries(stored)) assert.match(page, text, key);
});
